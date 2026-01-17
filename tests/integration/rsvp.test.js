/**
 * RSVP Integration Tests
 *
 * Per GH #399 - Integration tests for RSVP feature:
 * - Full flow: submit RSVP → record in database
 * - Verify data integrity
 * - Config fetch from app_settings
 *
 * Runs against real Supabase instance (not mocked)
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase, env } from './setup.js';
import { RSVP_DEFAULTS } from '../../js/supabase-config.js';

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

describe('RSVP Integration', () => {
    beforeAll(() => {
        // Verify we have the required environment variables
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
            throw new Error('Missing required environment variables for integration tests');
        }
        // RSVP tests require Resend - edge function throws before DB insert if not configured
        // Per CLAUDE.md: "No Silent Skips" - tests must fail loudly if dependencies missing
        if (!process.env.RESEND_API_KEY) {
            throw new Error(
                'RESEND_API_KEY required for RSVP integration tests. ' +
                'The notify-rsvp edge function requires Resend to be configured.'
            );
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

            // Submit second response
            const { body: body2 } = await submitRSVP({
                response: 'need_time',
                preferred_date: '2026-02-20',
                device_fingerprint: fingerprint2
            });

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

    describe('rsvp_config in app_settings', () => {
        it('rsvp_config exists in Supabase', async () => {
            const { data, error } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'rsvp_config')
                .single();

            expect(error).toBeNull();
            expect(data).toBeDefined();
            expect(data.setting_value).toBeDefined();
        });

        it('rsvp_config has required fields', async () => {
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'rsvp_config')
                .single();

            const config = data.setting_value;

            // Check top-level required fields
            expect(config.eventDate).toBeDefined();
            expect(config.maxDate).toBeDefined();
            expect(config.minNoticeDays).toBeDefined();
            expect(config.deadline).toBeDefined();
            expect(config.faqHeader).toBeDefined();

            // Check nested objects
            expect(config.strings).toBeDefined();
            expect(config.strings.pageTitle).toBeDefined();
            expect(config.strings.btnYesDefault).toBeDefined();

            expect(config.postit).toBeDefined();
            expect(config.postit.flights).toBeInstanceOf(Array);
            expect(config.postit.flights.length).toBeGreaterThan(0);

            expect(config.messages).toBeDefined();
            expect(config.messages.yesResponse).toBeDefined();
            expect(config.messages.earlierTemplate).toBeDefined();
            expect(config.messages.laterTemplate).toBeDefined();

            expect(config.faq).toBeInstanceOf(Array);
            expect(config.faq.length).toBeGreaterThan(0);
        });

        it('rsvp_config eventDate matches hardcoded RSVP_DEFAULTS', async () => {
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'rsvp_config')
                .single();

            // Critical field - event date should always match
            expect(data.setting_value.eventDate).toBe(RSVP_DEFAULTS.eventDate);
        });

        it('rsvp_config can be fetched with anon key (RLS allows read)', async () => {
            // This simulates what the frontend does - using the anon key
            // SUPABASE_ANON_KEY is now required in setup.js (per "No Silent Skips" policy)
            const response = await fetch(
                `${env.SUPABASE_URL}/rest/v1/app_settings?setting_key=eq.rsvp_config&select=setting_value`,
                {
                    headers: {
                        'apikey': env.SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${env.SUPABASE_ANON_KEY}`
                    }
                }
            );

            expect(response.ok).toBe(true);

            const data = await response.json();
            expect(data).toBeInstanceOf(Array);
            expect(data.length).toBe(1);
            expect(data[0].setting_value).toBeDefined();
        });
    });
});
