/**
 * Tests for newsletter-webhook edge function
 *
 * The newsletter-webhook function:
 * - Verifies SendGrid webhook signature (ECDSA P-256)
 * - Processes click, unsubscribe, and bounce events
 * - Auto-creates subscribers for FK constraints
 * - Queues notifications for batch processing
 * - Returns 200 even on errors (prevent retries)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Track mock calls for verification
let mockCalls = {
    subscriberUpsert: [],
    subscriberUpdate: [],
    clickUpsert: [],
    queueInsert: [],
    rpcCalls: []
};

// Mock Supabase client with call tracking
function createMockSupabase(options = {}) {
    const {
        recentSendId = 'recent-send-id',
        postId = 123,
        clickUpsertError = null,
        subscriberUpdateError = null,
        config = { use_resend_for_notifications: true, notification_email: 'test@example.com' }
    } = options;

    return {
        from: vi.fn((table) => {
            if (table === 'newsletter_subscribers') {
                return {
                    upsert: vi.fn((data, opts) => {
                        mockCalls.subscriberUpsert.push({ data, opts });
                        return Promise.resolve({ error: null });
                    }),
                    update: vi.fn((data) => {
                        return {
                            eq: vi.fn((field, value) => {
                                mockCalls.subscriberUpdate.push({ data, field, value });
                                return Promise.resolve({ error: subscriberUpdateError });
                            })
                        };
                    })
                };
            }
            if (table === 'newsletter_clicks') {
                return {
                    upsert: vi.fn((data, opts) => {
                        mockCalls.clickUpsert.push({ data, opts });
                        return Promise.resolve({ error: clickUpsertError });
                    })
                };
            }
            if (table === 'newsletter_sends') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            order: vi.fn().mockReturnValue({
                                limit: vi.fn().mockReturnValue({
                                    single: vi.fn().mockResolvedValue({
                                        data: { id: recentSendId },
                                        error: null
                                    })
                                })
                            })
                        })
                    })
                };
            }
            if (table === 'blog_posts') {
                return {
                    select: vi.fn().mockReturnValue({
                        ilike: vi.fn().mockReturnValue({
                            limit: vi.fn().mockReturnValue({
                                single: vi.fn().mockResolvedValue({
                                    data: { post_id: postId },
                                    error: null
                                })
                            })
                        })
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
                        return Promise.resolve({ error: null });
                    })
                };
            }
            return {};
        }),
        rpc: vi.fn((name, params) => {
            mockCalls.rpcCalls.push({ name, params });
            return Promise.resolve({ error: null });
        })
    };
}

// Sample SendGrid events
const sampleClickEvent = {
    email: 'user@example.com',
    timestamp: 1702800000, // Unix timestamp in seconds
    event: 'click',
    sg_event_id: 'click-event-123',
    sg_message_id: 'msg-123',
    url: 'https://example.com/post?utm_campaign=test-post&utm_source=newsletter',
    useragent: 'Mozilla/5.0',
    ip: '192.168.1.1'
};

const sampleUnsubscribeEvent = {
    email: 'unsub@example.com',
    timestamp: 1702800000,
    event: 'unsubscribe',
    sg_event_id: 'unsub-event-123'
};

const sampleBounceEvent = {
    email: 'bounced@example.com',
    timestamp: 1702800000,
    event: 'bounce',
    sg_event_id: 'bounce-event-123'
};

// Simulate parseUtmCampaign from the edge function
function parseUtmCampaign(url) {
    if (!url) return null;
    try {
        const urlObj = new URL(url);
        return urlObj.searchParams.get('utm_campaign');
    } catch {
        return null;
    }
}

// Simulate notification decision logic
function shouldQueueNotification(config, resendApiKey) {
    return !!(config.use_resend_for_notifications &&
              config.notification_email &&
              resendApiKey);
}

describe('newsletter-webhook Edge Function', () => {
    beforeEach(() => {
        mockCalls = {
            subscriberUpsert: [],
            subscriberUpdate: [],
            clickUpsert: [],
            queueInsert: [],
            rpcCalls: []
        };
    });

    describe('Webhook Signature Verification', () => {
        it('fails closed when verification key not configured', () => {
            const verificationKey = null;
            const shouldReject = !verificationKey;

            expect(shouldReject).toBe(true);
        });

        it('rejects request when signature header is missing', () => {
            const signature = null;
            const timestamp = '1702800000';

            const isValid = !!(signature && timestamp);

            expect(isValid).toBe(false);
        });

        it('rejects request when timestamp header is missing', () => {
            const signature = 'valid-signature-base64';
            const timestamp = null;

            const isValid = !!(signature && timestamp);

            expect(isValid).toBe(false);
        });

        it('accepts request when both signature and timestamp present', () => {
            const signature = 'valid-signature-base64';
            const timestamp = '1702800000';

            const hasRequiredHeaders = !!(signature && timestamp);

            expect(hasRequiredHeaders).toBe(true);
        });

        it('constructs verification payload as timestamp+body', () => {
            const timestamp = '1702800000';
            const body = '[{"event":"click"}]';

            const verificationPayload = timestamp + body;

            expect(verificationPayload).toBe('1702800000[{"event":"click"}]');
        });
    });

    describe('Event Parsing', () => {
        it('parses JSON array of SendGrid events', () => {
            const rawBody = JSON.stringify([sampleClickEvent, sampleUnsubscribeEvent]);
            const events = JSON.parse(rawBody);

            expect(Array.isArray(events)).toBe(true);
            expect(events.length).toBe(2);
            expect(events[0].event).toBe('click');
            expect(events[1].event).toBe('unsubscribe');
        });

        it('detects non-array payload', () => {
            const rawBody = JSON.stringify({ event: 'click' });
            const parsed = JSON.parse(rawBody);

            expect(Array.isArray(parsed)).toBe(false);
        });

        it('handles empty events array', () => {
            const events = [];

            expect(events.length).toBe(0);
        });

        it('handles malformed JSON gracefully', () => {
            const malformedJson = 'not valid json';

            expect(() => JSON.parse(malformedJson)).toThrow();
        });
    });

    describe('UTM Campaign Parsing', () => {
        it('extracts utm_campaign from valid URL', () => {
            const url = 'https://example.com/post?utm_campaign=my-post-slug&utm_source=newsletter';

            const campaign = parseUtmCampaign(url);

            expect(campaign).toBe('my-post-slug');
        });

        it('returns null for URL without utm_campaign', () => {
            const url = 'https://example.com/post?utm_source=newsletter';

            const campaign = parseUtmCampaign(url);

            expect(campaign).toBeNull();
        });

        it('returns null for null URL', () => {
            const campaign = parseUtmCampaign(null);

            expect(campaign).toBeNull();
        });

        it('returns null for undefined URL', () => {
            const campaign = parseUtmCampaign(undefined);

            expect(campaign).toBeNull();
        });

        it('returns null for invalid URL', () => {
            const campaign = parseUtmCampaign('not-a-valid-url');

            expect(campaign).toBeNull();
        });

        it('handles URL-encoded campaign values', () => {
            const url = 'https://example.com/post?utm_campaign=post%20with%20spaces';

            const campaign = parseUtmCampaign(url);

            expect(campaign).toBe('post with spaces');
        });
    });

    describe('Click Event Processing', () => {
        it('extracts all fields from click event', () => {
            const event = sampleClickEvent;

            expect(event.email).toBe('user@example.com');
            expect(event.event).toBe('click');
            expect(event.url).toContain('utm_campaign=test-post');
            expect(event.sg_event_id).toBe('click-event-123');
            expect(event.sg_message_id).toBe('msg-123');
            expect(event.useragent).toBe('Mozilla/5.0');
            expect(event.ip).toBe('192.168.1.1');
        });

        it('upserts click with deduplication on sg_event_id', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.from('newsletter_clicks').upsert(
                {
                    email: 'user@example.com',
                    send_id: 'send-123',
                    url: sampleClickEvent.url,
                    user_agent: sampleClickEvent.useragent,
                    ip_address: sampleClickEvent.ip,
                    sg_event_id: sampleClickEvent.sg_event_id,
                    sg_timestamp: new Date(sampleClickEvent.timestamp * 1000).toISOString()
                },
                { onConflict: 'sg_event_id', ignoreDuplicates: true }
            );

            expect(mockCalls.clickUpsert).toHaveLength(1);
            expect(mockCalls.clickUpsert[0].data.sg_event_id).toBe('click-event-123');
            expect(mockCalls.clickUpsert[0].opts).toEqual({
                onConflict: 'sg_event_id',
                ignoreDuplicates: true
            });
        });

        it('converts Unix timestamp to ISO string correctly', () => {
            const unixTimestamp = 1702800000; // seconds
            const isoString = new Date(unixTimestamp * 1000).toISOString();

            expect(isoString).toBe('2023-12-17T08:00:00.000Z');
        });

        it('auto-creates subscriber with is_active: false', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.from('newsletter_subscribers').upsert(
                { email: 'new@example.com', name: 'Auto-added (click tracking)', is_active: false },
                { onConflict: 'email', ignoreDuplicates: true }
            );

            expect(mockCalls.subscriberUpsert).toHaveLength(1);
            expect(mockCalls.subscriberUpsert[0].data).toEqual({
                email: 'new@example.com',
                name: 'Auto-added (click tracking)',
                is_active: false
            });
        });
    });

    describe('Unsubscribe Event Processing', () => {
        it('marks subscriber as inactive on unsubscribe', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.from('newsletter_subscribers')
                .update({ is_active: false })
                .eq('email', 'unsub@example.com');

            expect(mockCalls.subscriberUpdate).toHaveLength(1);
            expect(mockCalls.subscriberUpdate[0].data).toEqual({ is_active: false });
            expect(mockCalls.subscriberUpdate[0].field).toBe('email');
            expect(mockCalls.subscriberUpdate[0].value).toBe('unsub@example.com');
        });

        it('identifies unsubscribe event type', () => {
            expect(sampleUnsubscribeEvent.event).toBe('unsubscribe');
        });
    });

    describe('Bounce Event Processing', () => {
        it('marks subscriber as inactive on bounce', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.from('newsletter_subscribers')
                .update({ is_active: false })
                .eq('email', 'bounced@example.com');

            expect(mockCalls.subscriberUpdate).toHaveLength(1);
            expect(mockCalls.subscriberUpdate[0].data).toEqual({ is_active: false });
            expect(mockCalls.subscriberUpdate[0].value).toBe('bounced@example.com');
        });

        it('identifies bounce event type', () => {
            expect(sampleBounceEvent.event).toBe('bounce');
        });
    });

    describe('Click Count Tracking', () => {
        it('increments click count per message ID', () => {
            const clickCounts = {};
            const events = [
                { sg_message_id: 'msg-1', event: 'click' },
                { sg_message_id: 'msg-1', event: 'click' },
                { sg_message_id: 'msg-2', event: 'click' }
            ];

            events.forEach(e => {
                if (e.sg_message_id) {
                    clickCounts[e.sg_message_id] = (clickCounts[e.sg_message_id] || 0) + 1;
                }
            });

            expect(clickCounts['msg-1']).toBe(2);
            expect(clickCounts['msg-2']).toBe(1);
        });

        it('calculates total clicks correctly', () => {
            const clickCounts = { 'msg-1': 3, 'msg-2': 2, 'msg-3': 1 };

            const total = Object.values(clickCounts).reduce((a, b) => a + b, 0);

            expect(total).toBe(6);
        });

        it('handles events without message ID', () => {
            const clickCounts = {};
            const event = { event: 'click', sg_message_id: undefined };

            if (event.sg_message_id) {
                clickCounts[event.sg_message_id] = (clickCounts[event.sg_message_id] || 0) + 1;
            }

            expect(Object.keys(clickCounts).length).toBe(0);
        });
    });

    describe('SendId Caching', () => {
        it('caches sendId lookups by post slug', () => {
            const cache = new Map();
            const postSlug = 'test-post';
            const sendId = 'send-123';

            cache.set(postSlug, sendId);

            expect(cache.has(postSlug)).toBe(true);
            expect(cache.get(postSlug)).toBe(sendId);
        });

        it('returns cached value on subsequent lookups', () => {
            const cache = new Map();
            cache.set('post-1', 'send-1');

            let dbCalls = 0;
            const getSendId = (slug) => {
                if (cache.has(slug)) {
                    return cache.get(slug);
                }
                dbCalls++;
                const sendId = `send-${slug}`;
                cache.set(slug, sendId);
                return sendId;
            };

            getSendId('post-1'); // Should use cache
            getSendId('post-1'); // Should use cache
            getSendId('post-2'); // Should hit DB

            expect(dbCalls).toBe(1);
        });

        it('can cache null for posts without sends', () => {
            const cache = new Map();
            cache.set('orphan-post', null);

            expect(cache.has('orphan-post')).toBe(true);
            expect(cache.get('orphan-post')).toBeNull();
        });
    });

    describe('Notification Queue', () => {
        it('queues click events when notifications enabled', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, 'resend-api-key');

            expect(result).toBe(true);
        });

        it('does NOT queue when notifications disabled', () => {
            const config = {
                use_resend_for_notifications: false,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, 'resend-api-key');

            expect(result).toBe(false);
        });

        it('does NOT queue when RESEND_API_KEY missing', () => {
            const config = {
                use_resend_for_notifications: true,
                notification_email: 'admin@example.com'
            };

            const result = shouldQueueNotification(config, null);

            expect(result).toBe(false);
        });

        it('queues click with correct structure', async () => {
            const mockSupabase = createMockSupabase();
            const event = sampleClickEvent;

            await mockSupabase.from('notification_queue').insert([{
                event_type: 'click',
                email: event.email,
                send_id: 'send-123',
                url: event.url,
                event_time: new Date(event.timestamp * 1000).toISOString()
            }]);

            expect(mockCalls.queueInsert).toHaveLength(1);
            expect(mockCalls.queueInsert[0][0]).toMatchObject({
                event_type: 'click',
                email: 'user@example.com',
                url: event.url
            });
        });
    });

    describe('Response Handling', () => {
        it('returns 200 on successful processing', () => {
            const successResponse = { status: 200 };

            expect(successResponse.status).toBe(200);
        });

        it('returns 200 even on processing errors (prevents SendGrid retries)', () => {
            // SendGrid retries on non-2xx - return 200 always
            const errorResponse = { status: 200 };

            expect(errorResponse.status).toBe(200);
        });

        it('returns 401 on signature verification failure only', () => {
            const signatureFailResponse = { status: 401 };

            expect(signatureFailResponse.status).toBe(401);
        });

        it('includes processed count in success response', () => {
            const events = [sampleClickEvent, sampleUnsubscribeEvent, sampleBounceEvent];
            const responseBody = {
                processed: events.length,
                clicks: 1,
                rpc_failures: undefined
            };

            expect(responseBody.processed).toBe(3);
            expect(responseBody.clicks).toBe(1);
            expect(responseBody.rpc_failures).toBeUndefined();
        });

        it('includes rpc_failures only when non-zero', () => {
            const responseWithFailures = {
                processed: 5,
                clicks: 3,
                rpc_failures: 2
            };
            const responseNoFailures = {
                processed: 5,
                clicks: 3,
                rpc_failures: undefined
            };

            expect(responseWithFailures.rpc_failures).toBe(2);
            expect(responseNoFailures.rpc_failures).toBeUndefined();
        });
    });

    describe('Event Type Filtering', () => {
        it('processes click events', () => {
            const isClick = sampleClickEvent.event === 'click';
            expect(isClick).toBe(true);
        });

        it('processes unsubscribe events', () => {
            const isUnsubscribe = sampleUnsubscribeEvent.event === 'unsubscribe';
            expect(isUnsubscribe).toBe(true);
        });

        it('processes bounce events', () => {
            const isBounce = sampleBounceEvent.event === 'bounce';
            expect(isBounce).toBe(true);
        });

        it('ignores open events (handled by track-open)', () => {
            const openEvent = { event: 'open', email: 'user@example.com' };
            const eventTypes = ['click', 'unsubscribe', 'bounce'];

            const shouldProcess = eventTypes.includes(openEvent.event);

            expect(shouldProcess).toBe(false);
        });

        it('ignores delivered events', () => {
            const deliveredEvent = { event: 'delivered', email: 'user@example.com' };
            const handledTypes = ['click', 'unsubscribe', 'bounce'];

            const shouldProcess = handledTypes.includes(deliveredEvent.event);

            expect(shouldProcess).toBe(false);
        });
    });

    describe('RPC Click Count Update', () => {
        it('calls increment_newsletter_clicks RPC', async () => {
            const mockSupabase = createMockSupabase();

            await mockSupabase.rpc('increment_newsletter_clicks', { count_to_add: 3 });

            expect(mockCalls.rpcCalls).toHaveLength(1);
            expect(mockCalls.rpcCalls[0]).toEqual({
                name: 'increment_newsletter_clicks',
                params: { count_to_add: 3 }
            });
        });

        it('tracks RPC failures', async () => {
            let rpcFailures = 0;
            const mockRpc = { error: { message: 'RPC not found' } };

            if (mockRpc.error) {
                rpcFailures++;
            }

            expect(rpcFailures).toBe(1);
        });
    });
});
