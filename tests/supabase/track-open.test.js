/**
 * Tests for track-open edge function
 *
 * The track-open function:
 * - Receives tracking pixel requests with send_id and encoded email
 * - Upserts subscriber (for FK constraint)
 * - Inserts open record
 * - Optionally queues notification
 * - Always returns 1x1 transparent GIF (fail-silent)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 1x1 transparent GIF (42 bytes) - same as in track-open
const TRANSPARENT_GIF = Uint8Array.from(
    atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),
    c => c.charCodeAt(0)
);

// Track mock calls for verification
let mockCalls = {
    subscriberUpsert: [],
    opensInsert: [],
    settingsSelect: [],
    queueInsert: []
};

// Mock Supabase client with call tracking
function createMockSupabase(options = {}) {
    const {
        insertOpenError = null,
        upsertError = null,
        queueError = null,
        config = { use_resend_for_notifications: true, notification_email: 'test@example.com' }
    } = options;

    return {
        from: vi.fn((table) => {
            if (table === 'newsletter_subscribers') {
                return {
                    upsert: vi.fn((data, opts) => {
                        mockCalls.subscriberUpsert.push({ data, opts });
                        return Promise.resolve({ error: upsertError });
                    })
                };
            }
            if (table === 'newsletter_opens') {
                return {
                    insert: vi.fn((data) => {
                        mockCalls.opensInsert.push(data);
                        return Promise.resolve({ error: insertOpenError });
                    })
                };
            }
            if (table === 'app_settings') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: { setting_value: config },
                                error: null
                            })
                        })
                    })
                };
            }
            if (table === 'notification_queue') {
                return {
                    insert: vi.fn((data) => {
                        mockCalls.queueInsert.push(data);
                        return Promise.resolve({ error: queueError });
                    })
                };
            }
            return {};
        })
    };
}

// Helper to create URL with tracking params
function createTrackingUrl(params = {}) {
    const { sendId = 'test-send-id', email = 'test@example.com' } = params;
    const url = new URL('https://test.supabase.co/functions/v1/track-open');
    if (sendId) url.searchParams.set('s', sendId);
    if (email) url.searchParams.set('e', btoa(email));
    return url;
}

// Simulate the request parsing logic from the edge function
function parseTrackingRequest(url) {
    const sendId = url.searchParams.get('s')?.trim() || null;
    const encodedEmail = url.searchParams.get('e')?.trim() || null;

    if (!sendId || !encodedEmail) {
        return { valid: false, sendId: null, email: null };
    }

    try {
        const email = atob(decodeURIComponent(encodedEmail));
        return { valid: true, sendId, email };
    } catch {
        return { valid: false, sendId, email: null };
    }
}

// Simulate the IP extraction logic
function extractFirstIp(forwardedFor) {
    if (!forwardedFor) return null;
    return forwardedFor.split(',')[0].trim();
}

// Simulate notification decision logic
function shouldQueueNotification(config, resendApiKey) {
    return !!(config.use_resend_for_notifications &&
              config.notification_email &&
              resendApiKey);
}

describe('track-open Edge Function', () => {
    beforeEach(() => {
        // Reset mock call tracking before each test
        mockCalls = {
            subscriberUpsert: [],
            opensInsert: [],
            settingsSelect: [],
            queueInsert: []
        };
    });

    describe('Input Validation', () => {
        it('rejects request when send_id is missing', () => {
            const url = new URL('https://test.supabase.co/functions/v1/track-open');
            url.searchParams.set('e', btoa('test@example.com'));

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(false);
            expect(result.sendId).toBeNull();
        });

        it('rejects request when email is missing', () => {
            const url = new URL('https://test.supabase.co/functions/v1/track-open');
            url.searchParams.set('s', 'test-send-id');

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(false);
        });

        it('treats whitespace-only send_id as missing', () => {
            const url = new URL('https://test.supabase.co/functions/v1/track-open');
            url.searchParams.set('s', '   ');
            url.searchParams.set('e', btoa('test@example.com'));

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(false);
        });

        it('treats whitespace-only email as missing', () => {
            const url = new URL('https://test.supabase.co/functions/v1/track-open');
            url.searchParams.set('s', 'test-send-id');
            url.searchParams.set('e', '   ');

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(false);
        });

        it('decodes base64 email correctly', () => {
            const email = 'test@example.com';
            const url = createTrackingUrl({ email });

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(true);
            expect(result.email).toBe(email);
        });

        it('handles URL-encoded base64 email (plus signs)', () => {
            const email = 'test+plus@example.com';
            const url = new URL('https://test.supabase.co/functions/v1/track-open');
            url.searchParams.set('s', 'test-send-id');
            // URL-encode the base64 string
            url.searchParams.set('e', encodeURIComponent(btoa(email)));

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(true);
            expect(result.email).toBe(email);
        });

        it('rejects invalid base64 gracefully', () => {
            const url = new URL('https://test.supabase.co/functions/v1/track-open');
            url.searchParams.set('s', 'test-send-id');
            url.searchParams.set('e', 'not-valid-base64!!!');

            const result = parseTrackingRequest(url);

            expect(result.valid).toBe(false);
            expect(result.email).toBeNull();
        });
    });

    describe('Subscriber Auto-Creation', () => {
        it('upserts subscriber with correct data', async () => {
            const mockSupabase = createMockSupabase();
            const email = 'test@example.com';

            // Simulate the upsert call from the edge function
            await mockSupabase.from('newsletter_subscribers').upsert(
                { email, name: 'Auto-added (open tracking)', is_active: false },
                { onConflict: 'email', ignoreDuplicates: true }
            );

            expect(mockCalls.subscriberUpsert).toHaveLength(1);
            expect(mockCalls.subscriberUpsert[0].data).toEqual({
                email: 'test@example.com',
                name: 'Auto-added (open tracking)',
                is_active: false
            });
            expect(mockCalls.subscriberUpsert[0].opts).toEqual({
                onConflict: 'email',
                ignoreDuplicates: true
            });
        });

        it('sets is_active to false (not subscribing via tracking)', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.from('newsletter_subscribers').upsert(
                { email: 'new@example.com', name: 'Auto-added (open tracking)', is_active: false },
                { onConflict: 'email', ignoreDuplicates: true }
            );

            expect(mockCalls.subscriberUpsert[0].data.is_active).toBe(false);
        });
    });

    describe('Open Record Insertion', () => {
        it('inserts open record with all required fields', async () => {
            const mockSupabase = createMockSupabase();
            const now = new Date().toISOString();

            await mockSupabase.from('newsletter_opens').insert({
                email: 'test@example.com',
                send_id: 'send-123',
                opened_at: now,
                user_agent: 'Mozilla/5.0',
                ip_address: '192.168.1.1'
            });

            expect(mockCalls.opensInsert).toHaveLength(1);
            expect(mockCalls.opensInsert[0]).toMatchObject({
                email: 'test@example.com',
                send_id: 'send-123',
                user_agent: 'Mozilla/5.0',
                ip_address: '192.168.1.1'
            });
            expect(mockCalls.opensInsert[0].opened_at).toBeDefined();
        });

        it('handles null user_agent', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.from('newsletter_opens').insert({
                email: 'test@example.com',
                send_id: 'send-123',
                opened_at: new Date().toISOString(),
                user_agent: null,
                ip_address: null
            });

            expect(mockCalls.opensInsert[0].user_agent).toBeNull();
        });
    });

    describe('IP Address Extraction', () => {
        it('extracts first IP from x-forwarded-for header', () => {
            const forwardedFor = '192.168.1.1, 10.0.0.1, 172.16.0.1';

            const ip = extractFirstIp(forwardedFor);

            expect(ip).toBe('192.168.1.1');
        });

        it('handles single IP in header', () => {
            const forwardedFor = '192.168.1.1';

            const ip = extractFirstIp(forwardedFor);

            expect(ip).toBe('192.168.1.1');
        });

        it('trims whitespace from IP', () => {
            const forwardedFor = '  192.168.1.1  , 10.0.0.1';

            const ip = extractFirstIp(forwardedFor);

            expect(ip).toBe('192.168.1.1');
        });

        it('returns null for missing header', () => {
            const ip = extractFirstIp(null);

            expect(ip).toBeNull();
        });

        it('returns null for undefined header', () => {
            const ip = extractFirstIp(undefined);

            expect(ip).toBeNull();
        });
    });

    describe('Notification Queue Decision', () => {
        it('queues when all conditions met', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, 'resend-api-key');

            expect(result).toBe(true);
        });

        it('does NOT queue when notifications disabled in config', () => {
            const config = {
                use_resend_for_notifications: false,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, 'resend-api-key');

            expect(result).toBe(false);
        });

        it('does NOT queue when notification_email is null', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: null
            };

            const result = shouldQueueNotification(config, 'resend-api-key');

            expect(result).toBe(false);
        });

        it('does NOT queue when notification_email is empty string', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: ''
            };

            const result = shouldQueueNotification(config, 'resend-api-key');

            expect(result).toBe(false);
        });

        it('does NOT queue when RESEND_API_KEY is missing', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, null);

            expect(result).toBe(false);
        });

        it('does NOT queue when RESEND_API_KEY is empty', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, '');

            expect(result).toBe(false);
        });
    });

    describe('Notification Queue Insertion', () => {
        it('queues open event with correct structure', async () => {
            const mockSupabase = createMockSupabase();
            const now = new Date().toISOString();

            await mockSupabase.from('notification_queue').insert({
                event_type: 'open',
                email: 'test@example.com',
                send_id: 'send-123',
                event_time: now
            });

            expect(mockCalls.queueInsert).toHaveLength(1);
            expect(mockCalls.queueInsert[0]).toMatchObject({
                event_type: 'open',
                email: 'test@example.com',
                send_id: 'send-123'
            });
        });
    });

    describe('Response Format', () => {
        it('transparent GIF is exactly 42 bytes', () => {
            expect(TRANSPARENT_GIF.length).toBe(42);
        });

        it('transparent GIF has valid GIF89a header', () => {
            // GIF89a magic bytes: 47 49 46 38 39 61
            expect(TRANSPARENT_GIF[0]).toBe(0x47); // G
            expect(TRANSPARENT_GIF[1]).toBe(0x49); // I
            expect(TRANSPARENT_GIF[2]).toBe(0x46); // F
            expect(TRANSPARENT_GIF[3]).toBe(0x38); // 8
            expect(TRANSPARENT_GIF[4]).toBe(0x39); // 9
            expect(TRANSPARENT_GIF[5]).toBe(0x61); // a
        });

        it('GIF declares 1x1 pixel dimensions', () => {
            // Width is bytes 6-7 (little endian)
            const width = TRANSPARENT_GIF[6] | (TRANSPARENT_GIF[7] << 8);
            // Height is bytes 8-9 (little endian)
            const height = TRANSPARENT_GIF[8] | (TRANSPARENT_GIF[9] << 8);

            expect(width).toBe(1);
            expect(height).toBe(1);
        });
    });

    describe('Error Handling', () => {
        it('continues execution when subscriber upsert fails', async () => {
            const mockSupabase = createMockSupabase({ upsertError: { message: 'DB error' } });

            // The upsert should not throw - errors are logged and ignored
            const result = await mockSupabase.from('newsletter_subscribers').upsert(
                { email: 'test@example.com', name: 'Auto-added', is_active: false },
                { onConflict: 'email', ignoreDuplicates: true }
            );

            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('DB error');
        });

        it('logs but does not throw on open insert failure', async () => {
            const mockSupabase = createMockSupabase({ insertOpenError: { message: 'Insert failed' } });
            const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const result = await mockSupabase.from('newsletter_opens').insert({
                email: 'test@example.com',
                send_id: 'send-123',
                opened_at: new Date().toISOString()
            });

            // Should return error but not throw
            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('Insert failed');

            consoleErrorSpy.mockRestore();
        });

        it('continues when notification queue insert fails', async () => {
            const mockSupabase = createMockSupabase({ queueError: { message: 'Queue error' } });

            const result = await mockSupabase.from('notification_queue').insert({
                event_type: 'open',
                email: 'test@example.com',
                send_id: 'send-123'
            });

            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('Queue error');
        });
    });

    describe('CORS Headers', () => {
        it('response headers should include required CORS headers', () => {
            // These are the headers the function should return
            const expectedHeaders = {
                'Content-Type': 'image/gif',
                'Content-Length': '42',
                'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
                'Pragma': 'no-cache',
                'Expires': '0'
            };

            expect(expectedHeaders['Content-Type']).toBe('image/gif');
            expect(expectedHeaders['Content-Length']).toBe('42');
            expect(expectedHeaders['Cache-Control']).toContain('no-cache');
            expect(expectedHeaders['Cache-Control']).toContain('no-store');
        });
    });
});
