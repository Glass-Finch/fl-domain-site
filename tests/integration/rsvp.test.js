/**
 * RSVP Integration Tests
 *
 * Per GH #399 - Integration tests for RSVP feature:
 * - Full flow: submit RSVP → record in database
 * - Verify data integrity
 *
 * Runs against real Supabase instance (not mocked)
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase, env } from './setup.js';

const FUNCTION_URL = `${env.SUPABASE_URL}/functions/v1/notify-rsvp`;

// Track test fingerprints for cleanup
const testFingerprints = [];

/**
 * Create unique test fingerprint
 */
function createTestFingerprint() {
    const fingerprint = `integration_rsvp_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    testFingerprints.push(fingerprint);
    return fingerprint;
}

/**
 * Call the notify-rsvp edge function
 */
async function submitRSVP(payload) {
    const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            ...payload,
            // Use Vitest user agent to route emails to sink address
            user_agent: 'Vitest Integration Test'
        })
    });
    return {
        response,
        body: await response.json()
    };
}

/**
 * Check if email sending should be skipped (Resend not configured)
 */
function shouldSkipEmailTest(body) {
    if (body.error?.includes('RESEND_API_KEY') || body.error?.includes('not configured')) {
        console.log('SKIP: Resend not configured -', body.error);
        return true;
    }
    if (body.error?.includes('rate_limit')) {
        console.log('SKIP: Resend rate limited');
        return true;
    }
    if (body.error?.includes('only send testing emails') || body.error?.includes('verify a domain')) {
        console.log('SKIP: Resend in test mode');
        return true;
    }
    return false;
}

describe('RSVP Integration', () => {
    beforeAll(() => {
        // Verify we have the required environment variables
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
            throw new Error('Missing required environment variables for integration tests');
        }
    });

    afterAll(async () => {
        // Clean up all test records
        if (testFingerprints.length > 0) {
            const { error } = await supabase
                .from('rsvp_responses')
                .delete()
                .like('device_fingerprint', 'integration_rsvp_%');

            if (error) {
                console.warn('Warning: Failed to cleanup test records:', error);
            } else {
                console.log(`Cleaned up ${testFingerprints.length} integration test records`);
            }
        }
    });

    describe('Full RSVP flow', () => {
        it('submits yes response and stores in database', async () => {
            const fingerprint = createTestFingerprint();

            const { response, body } = await submitRSVP({
                response: 'yes',
                device_fingerprint: fingerprint
            });

            if (shouldSkipEmailTest(body)) {
                return;
            }

            expect(response.ok).toBe(true);
            expect(body.success).toBe(true);
            expect(body.response).toBe('yes');

            // Wait for DB commit
            await new Promise(r => setTimeout(r, 300));

            // Verify record in database
            const { data, error } = await supabase
                .from('rsvp_responses')
                .select('*')
                .eq('device_fingerprint', fingerprint)
                .single();

            expect(error).toBeNull();
            expect(data).toBeDefined();
            expect(data.response).toBe('yes');
            expect(data.device_fingerprint).toBe(fingerprint);
            expect(data.user_agent).toBe('Vitest Integration Test');
        });

        it('submits need_time response with preferred date', async () => {
            const fingerprint = createTestFingerprint();
            const preferredDate = '2026-02-15';

            const { response, body } = await submitRSVP({
                response: 'need_time',
                preferred_date: preferredDate,
                device_fingerprint: fingerprint
            });

            if (shouldSkipEmailTest(body)) {
                return;
            }

            expect(response.ok).toBe(true);
            expect(body.success).toBe(true);
            expect(body.response).toBe('need_time');

            // Wait for DB commit
            await new Promise(r => setTimeout(r, 300));

            // Verify record in database
            const { data, error } = await supabase
                .from('rsvp_responses')
                .select('*')
                .eq('device_fingerprint', fingerprint)
                .single();

            expect(error).toBeNull();
            expect(data).toBeDefined();
            expect(data.response).toBe('need_time');
            expect(data.preferred_date).toBe(preferredDate);
        });
    });

    describe('Data integrity', () => {
        it('stores multiple responses with unique fingerprints', async () => {
            const fingerprint1 = createTestFingerprint();
            const fingerprint2 = createTestFingerprint();

            // Submit first response
            const { body: body1 } = await submitRSVP({
                response: 'yes',
                device_fingerprint: fingerprint1
            });

            if (shouldSkipEmailTest(body1)) {
                return;
            }

            // Submit second response
            const { body: body2 } = await submitRSVP({
                response: 'need_time',
                preferred_date: '2026-02-20',
                device_fingerprint: fingerprint2
            });

            if (shouldSkipEmailTest(body2)) {
                return;
            }

            // Wait for DB commits
            await new Promise(r => setTimeout(r, 300));

            // Verify first record exists
            const { data: record1, error: error1 } = await supabase
                .from('rsvp_responses')
                .select('*')
                .eq('device_fingerprint', fingerprint1)
                .single();

            expect(error1).toBeNull();
            expect(record1).toBeDefined();
            expect(record1.response).toBe('yes');

            // Verify second record exists
            const { data: record2, error: error2 } = await supabase
                .from('rsvp_responses')
                .select('*')
                .eq('device_fingerprint', fingerprint2)
                .single();

            expect(error2).toBeNull();
            expect(record2).toBeDefined();
            expect(record2.response).toBe('need_time');
        });

        it('handles missing preferred_date for need_time response', async () => {
            const fingerprint = createTestFingerprint();

            const { response, body } = await submitRSVP({
                response: 'need_time',
                // preferred_date is optional
                device_fingerprint: fingerprint
            });

            if (shouldSkipEmailTest(body)) {
                return;
            }

            expect(response.ok).toBe(true);
            expect(body.success).toBe(true);

            // Wait for DB commit
            await new Promise(r => setTimeout(r, 300));

            // Verify record with null preferred_date
            const { data, error } = await supabase
                .from('rsvp_responses')
                .select('*')
                .eq('device_fingerprint', fingerprint)
                .single();

            expect(error).toBeNull();
            expect(data.preferred_date).toBeNull();
        });
    });

    describe('Error handling', () => {
        it('rejects invalid response type', async () => {
            const { response, body } = await submitRSVP({
                response: 'maybe', // invalid
                device_fingerprint: 'test_invalid'
            });

            expect(response.ok).toBe(false);
            expect(response.status).toBe(500);
            expect(body.error).toBeDefined();
        });

        it('rejects missing response field', async () => {
            const response = await fetch(FUNCTION_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    device_fingerprint: 'test_missing'
                })
            });

            const body = await response.json();

            expect(response.ok).toBe(false);
            expect(body.error).toBeDefined();
        });
    });
});
