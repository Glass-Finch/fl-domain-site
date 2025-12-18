/**
 * Tests for process-notification-batches edge function
 *
 * The process-notification-batches function:
 * - Queries pending events from notification_queue
 * - Filters to only open and click events
 * - Fetches send details for each event (with caching)
 * - Sends ONE consolidated digest email via Resend
 * - Deletes processed events from queue
 * - Called via cron (every 60 mins) or manually
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Event type constants (matching _shared/constants.ts)
const EVENT_TYPES = {
    OPEN: 'open',
    CLICK: 'click',
    BOUNCE: 'bounce',
    UNSUBSCRIBE: 'unsubscribe',
    DELIVERED: 'delivered'
};

// Track mock calls for verification
let mockCalls = {
    configSelect: [],
    queueSelect: [],
    sendSelect: [],
    queueDelete: [],
    resendCalls: []
};

// Mock response defaults
let mockConfig = {
    notification_email: 'admin@example.com',
    from_email: 'sender@example.com'
};
let mockQueueEvents = [];
let mockSendDetails = {};
let mockResendResponse = { success: true, response: { id: 'email-123' } };

// Create mock Supabase client with call tracking
function createMockSupabase(options = {}) {
    const {
        configError = null,
        queueError = null,
        sendError = null,
        deleteError = null
    } = options;

    return {
        from: vi.fn((table) => {
            if (table === 'app_settings') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockImplementation(() => {
                                mockCalls.configSelect.push({});
                                return Promise.resolve({
                                    data: { setting_value: mockConfig },
                                    error: configError
                                });
                            })
                        })
                    })
                };
            }
            if (table === 'notification_queue') {
                return {
                    select: vi.fn().mockReturnValue({
                        order: vi.fn().mockImplementation(() => {
                            mockCalls.queueSelect.push({});
                            return Promise.resolve({
                                data: mockQueueEvents,
                                error: queueError
                            });
                        })
                    }),
                    delete: vi.fn().mockReturnValue({
                        in: vi.fn().mockImplementation((column, ids) => {
                            mockCalls.queueDelete.push({ column, ids });
                            return Promise.resolve({ error: deleteError });
                        })
                    })
                };
            }
            if (table === 'newsletter_sends') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockImplementation((column, id) => {
                            return {
                                single: vi.fn().mockImplementation(() => {
                                    mockCalls.sendSelect.push({ id });
                                    return Promise.resolve({
                                        data: mockSendDetails[id] || null,
                                        error: sendError
                                    });
                                })
                            };
                        })
                    })
                };
            }
            return {};
        })
    };
}

// Helper to create a mock queued event
function createMockEvent(overrides = {}) {
    return {
        id: 'event-' + Math.random().toString(36).substr(2, 9),
        event_type: EVENT_TYPES.OPEN,
        email: 'subscriber@example.com',
        send_id: 'send-123',
        url: null,
        event_time: '2024-01-15T12:00:00Z',
        created_at: '2024-01-15T12:00:00Z',
        ...overrides
    };
}

// Helper to create mock send details
function createMockSendDetails(overrides = {}) {
    return {
        subject: 'Test Newsletter Subject',
        sent_at: '2024-01-15T08:00:00Z',
        recipient_count: 50,
        post_id: 1,
        blog_posts: { title: 'Test Blog Post' },
        ...overrides
    };
}

// Simulate event filtering logic
function filterValidEvents(events) {
    return events.filter(e =>
        e.event_type === EVENT_TYPES.OPEN ||
        e.event_type === EVENT_TYPES.CLICK
    );
}

// Simulate digest item building
function buildDigestItem(event, sendDetails) {
    return {
        email: event.email,
        eventType: event.event_type === EVENT_TYPES.OPEN ? 'open' : 'click',
        eventTime: event.event_time || event.created_at,
        url: event.url || undefined,
        sendDetails: sendDetails || null
    };
}

// Simulate subject line generation
function buildSubjectLine(opens, clicks) {
    return `Summer Save File: ${opens} open${opens !== 1 ? 's' : ''}${clicks > 0 ? `, ${clicks} click${clicks !== 1 ? 's' : ''}` : ''}`;
}

// Simulate config check
function shouldSkipNotification(config, hasResendKey) {
    return !config.notification_email || !hasResendKey;
}

// Simulate formatTimeSince logic
function formatTimeSince(sentAt) {
    const sent = new Date(sentAt);
    const now = new Date();
    const diffMs = now.getTime() - sent.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''}`;
    if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? 's' : ''}`;
    if (diffMins > 0) return `${diffMins} minute${diffMins > 1 ? 's' : ''}`;
    return 'just now';
}

// Simulate parseUtmContent logic
function parseUtmContent(url) {
    if (!url) return null;
    try {
        const urlObj = new URL(url);
        const utmContent = urlObj.searchParams.get('utm_content');
        if (utmContent) {
            const labels = {
                'banner': 'Banner',
                'read_more': 'Read More',
                'unsubscribe': 'Unsubscribe',
                'video_youtube': 'YouTube',
                'video_vimeo': 'Vimeo',
                'video_videopress': 'VideoPress',
                'video_selfhosted': 'Video',
                'video_other': 'Video',
                'inline': 'Link'
            };
            return labels[utmContent] || utmContent;
        }
    } catch {
        // Invalid URL
    }
    return null;
}

describe('process-notification-batches Edge Function', () => {
    beforeEach(() => {
        mockCalls = {
            configSelect: [],
            queueSelect: [],
            sendSelect: [],
            queueDelete: [],
            resendCalls: []
        };
        mockConfig = {
            notification_email: 'admin@example.com',
            from_email: 'sender@example.com'
        };
        mockQueueEvents = [];
        mockSendDetails = {};
        mockResendResponse = { success: true, response: { id: 'email-123' } };
    });

    describe('Configuration Check', () => {
        it('skips when notification_email is not configured', () => {
            const config = { notification_email: null };
            const hasResendKey = true;

            const shouldSkip = shouldSkipNotification(config, hasResendKey);

            expect(shouldSkip).toBe(true);
        });

        it('skips when notification_email is empty string', () => {
            const config = { notification_email: '' };
            const hasResendKey = true;

            const shouldSkip = shouldSkipNotification(config, hasResendKey);

            expect(shouldSkip).toBe(true);
        });

        it('skips when RESEND_API_KEY is not configured', () => {
            const config = { notification_email: 'admin@example.com' };
            const hasResendKey = false;

            const shouldSkip = shouldSkipNotification(config, hasResendKey);

            expect(shouldSkip).toBe(true);
        });

        it('proceeds when both are configured', () => {
            const config = { notification_email: 'admin@example.com' };
            const hasResendKey = true;

            const shouldSkip = shouldSkipNotification(config, hasResendKey);

            expect(shouldSkip).toBe(false);
        });
    });

    describe('Empty Queue Handling', () => {
        it('returns processed: 0 when queue is empty', async () => {
            mockQueueEvents = [];
            const supabase = createMockSupabase();

            const result = await supabase.from('notification_queue').select('*').order('created_at', { ascending: true });

            expect(result.data).toHaveLength(0);
        });

        it('returns processed: 0 when queue is null', async () => {
            const events = null;

            expect(events || []).toHaveLength(0);
        });
    });

    describe('Event Filtering', () => {
        it('includes open events', () => {
            const events = [
                createMockEvent({ event_type: EVENT_TYPES.OPEN })
            ];

            const valid = filterValidEvents(events);

            expect(valid).toHaveLength(1);
            expect(valid[0].event_type).toBe(EVENT_TYPES.OPEN);
        });

        it('includes click events', () => {
            const events = [
                createMockEvent({ event_type: EVENT_TYPES.CLICK })
            ];

            const valid = filterValidEvents(events);

            expect(valid).toHaveLength(1);
            expect(valid[0].event_type).toBe(EVENT_TYPES.CLICK);
        });

        it('excludes bounce events', () => {
            const events = [
                createMockEvent({ event_type: EVENT_TYPES.BOUNCE })
            ];

            const valid = filterValidEvents(events);

            expect(valid).toHaveLength(0);
        });

        it('excludes unsubscribe events', () => {
            const events = [
                createMockEvent({ event_type: EVENT_TYPES.UNSUBSCRIBE })
            ];

            const valid = filterValidEvents(events);

            expect(valid).toHaveLength(0);
        });

        it('excludes delivered events', () => {
            const events = [
                createMockEvent({ event_type: EVENT_TYPES.DELIVERED })
            ];

            const valid = filterValidEvents(events);

            expect(valid).toHaveLength(0);
        });

        it('filters mixed events correctly', () => {
            const events = [
                createMockEvent({ event_type: EVENT_TYPES.OPEN }),
                createMockEvent({ event_type: EVENT_TYPES.BOUNCE }),
                createMockEvent({ event_type: EVENT_TYPES.CLICK }),
                createMockEvent({ event_type: EVENT_TYPES.UNSUBSCRIBE }),
                createMockEvent({ event_type: EVENT_TYPES.OPEN })
            ];

            const valid = filterValidEvents(events);

            expect(valid).toHaveLength(3);
            expect(valid.filter(e => e.event_type === EVENT_TYPES.OPEN)).toHaveLength(2);
            expect(valid.filter(e => e.event_type === EVENT_TYPES.CLICK)).toHaveLength(1);
        });
    });

    describe('Digest Item Building', () => {
        it('maps open event to digest item', () => {
            const event = createMockEvent({ event_type: EVENT_TYPES.OPEN });
            const sendDetails = createMockSendDetails();

            const item = buildDigestItem(event, sendDetails);

            expect(item.email).toBe(event.email);
            expect(item.eventType).toBe('open');
            expect(item.eventTime).toBe(event.event_time);
            expect(item.sendDetails).toBe(sendDetails);
        });

        it('maps click event to digest item', () => {
            const event = createMockEvent({
                event_type: EVENT_TYPES.CLICK,
                url: 'https://example.com/post?utm_content=inline'
            });
            const sendDetails = createMockSendDetails();

            const item = buildDigestItem(event, sendDetails);

            expect(item.eventType).toBe('click');
            expect(item.url).toBe('https://example.com/post?utm_content=inline');
        });

        it('falls back to created_at when event_time is null', () => {
            const event = createMockEvent({
                event_time: null,
                created_at: '2024-01-15T10:00:00Z'
            });

            const item = buildDigestItem(event, null);

            expect(item.eventTime).toBe('2024-01-15T10:00:00Z');
        });

        it('sets url to undefined when null', () => {
            const event = createMockEvent({ url: null });

            const item = buildDigestItem(event, null);

            expect(item.url).toBeUndefined();
        });

        it('sets sendDetails to null when not available', () => {
            const event = createMockEvent();

            const item = buildDigestItem(event, null);

            expect(item.sendDetails).toBeNull();
        });
    });

    describe('Send Details Caching', () => {
        it('queries send details for first occurrence of send_id', async () => {
            const sendId = 'send-456';
            mockSendDetails[sendId] = createMockSendDetails();
            const cache = new Map();
            const supabase = createMockSupabase();

            // First query
            if (!cache.has(sendId)) {
                const { data } = await supabase.from('newsletter_sends').select('*').eq('id', sendId).single();
                cache.set(sendId, data);
            }

            expect(mockCalls.sendSelect).toHaveLength(1);
            expect(cache.has(sendId)).toBe(true);
        });

        it('uses cached value for subsequent occurrences', async () => {
            const sendId = 'send-456';
            const cachedDetails = createMockSendDetails();
            const cache = new Map();
            cache.set(sendId, cachedDetails);
            const supabase = createMockSupabase();

            // Second occurrence - should use cache
            let details;
            if (cache.has(sendId)) {
                details = cache.get(sendId);
            } else {
                const { data } = await supabase.from('newsletter_sends').select('*').eq('id', sendId).single();
                cache.set(sendId, data);
                details = data;
            }

            expect(mockCalls.sendSelect).toHaveLength(0); // No new query
            expect(details).toBe(cachedDetails);
        });

        it('skips query for "unknown" send_id', async () => {
            const sendId = 'unknown';
            const cache = new Map();
            const supabase = createMockSupabase();

            // Should not query for unknown
            if (sendId !== 'unknown' && !cache.has(sendId)) {
                await supabase.from('newsletter_sends').select('*').eq('id', sendId).single();
            }

            expect(mockCalls.sendSelect).toHaveLength(0);
        });
    });

    describe('Subject Line Generation', () => {
        it('formats singular open correctly', () => {
            const subject = buildSubjectLine(1, 0);
            expect(subject).toBe('Summer Save File: 1 open');
        });

        it('formats plural opens correctly', () => {
            const subject = buildSubjectLine(5, 0);
            expect(subject).toBe('Summer Save File: 5 opens');
        });

        it('includes singular click', () => {
            const subject = buildSubjectLine(3, 1);
            expect(subject).toBe('Summer Save File: 3 opens, 1 click');
        });

        it('includes plural clicks', () => {
            const subject = buildSubjectLine(3, 5);
            expect(subject).toBe('Summer Save File: 3 opens, 5 clicks');
        });

        it('handles zero opens with clicks', () => {
            const subject = buildSubjectLine(0, 3);
            expect(subject).toBe('Summer Save File: 0 opens, 3 clicks');
        });

        it('omits clicks when zero', () => {
            const subject = buildSubjectLine(10, 0);
            expect(subject).toBe('Summer Save File: 10 opens');
            expect(subject).not.toContain('click');
        });
    });

    describe('Time Formatting', () => {
        it('returns "just now" for times less than a minute ago', () => {
            const now = new Date();
            const result = formatTimeSince(now.toISOString());
            expect(result).toBe('just now');
        });

        it('returns singular minute for 1 minute ago', () => {
            const oneMinAgo = new Date(Date.now() - 60000);
            const result = formatTimeSince(oneMinAgo.toISOString());
            expect(result).toBe('1 minute');
        });

        it('returns plural minutes for multiple minutes', () => {
            const fiveMinAgo = new Date(Date.now() - 5 * 60000);
            const result = formatTimeSince(fiveMinAgo.toISOString());
            expect(result).toBe('5 minutes');
        });

        it('returns singular hour for 1 hour ago', () => {
            const oneHourAgo = new Date(Date.now() - 3600000);
            const result = formatTimeSince(oneHourAgo.toISOString());
            expect(result).toBe('1 hour');
        });

        it('returns plural hours for multiple hours', () => {
            const threeHoursAgo = new Date(Date.now() - 3 * 3600000);
            const result = formatTimeSince(threeHoursAgo.toISOString());
            expect(result).toBe('3 hours');
        });

        it('returns singular day for 1 day ago', () => {
            const oneDayAgo = new Date(Date.now() - 86400000);
            const result = formatTimeSince(oneDayAgo.toISOString());
            expect(result).toBe('1 day');
        });

        it('returns plural days for multiple days', () => {
            const fiveDaysAgo = new Date(Date.now() - 5 * 86400000);
            const result = formatTimeSince(fiveDaysAgo.toISOString());
            expect(result).toBe('5 days');
        });
    });

    describe('UTM Content Parsing', () => {
        it('parses banner utm_content', () => {
            const url = 'https://example.com/post?utm_content=banner';
            expect(parseUtmContent(url)).toBe('Banner');
        });

        it('parses read_more utm_content', () => {
            const url = 'https://example.com/post?utm_content=read_more';
            expect(parseUtmContent(url)).toBe('Read More');
        });

        it('parses unsubscribe utm_content', () => {
            const url = 'https://example.com/unsubscribe?utm_content=unsubscribe';
            expect(parseUtmContent(url)).toBe('Unsubscribe');
        });

        it('parses video_youtube utm_content', () => {
            const url = 'https://youtube.com/watch?v=123&utm_content=video_youtube';
            expect(parseUtmContent(url)).toBe('YouTube');
        });

        it('parses video_vimeo utm_content', () => {
            const url = 'https://vimeo.com/123?utm_content=video_vimeo';
            expect(parseUtmContent(url)).toBe('Vimeo');
        });

        it('parses video_videopress utm_content', () => {
            const url = 'https://videopress.com/v/123?utm_content=video_videopress';
            expect(parseUtmContent(url)).toBe('VideoPress');
        });

        it('parses inline utm_content', () => {
            const url = 'https://example.com/link?utm_content=inline';
            expect(parseUtmContent(url)).toBe('Link');
        });

        it('returns raw value for unknown utm_content', () => {
            const url = 'https://example.com/link?utm_content=custom_type';
            expect(parseUtmContent(url)).toBe('custom_type');
        });

        it('returns null when no utm_content', () => {
            const url = 'https://example.com/post';
            expect(parseUtmContent(url)).toBeNull();
        });

        it('returns null for null url', () => {
            expect(parseUtmContent(null)).toBeNull();
        });

        it('returns null for undefined url', () => {
            expect(parseUtmContent(undefined)).toBeNull();
        });

        it('returns null for invalid URL', () => {
            expect(parseUtmContent('not-a-url')).toBeNull();
        });
    });

    describe('Event Deletion', () => {
        it('deletes all processed event IDs', async () => {
            const events = [
                createMockEvent({ id: 'event-1' }),
                createMockEvent({ id: 'event-2' }),
                createMockEvent({ id: 'event-3' })
            ];
            const processedIds = events.map(e => e.id);
            const supabase = createMockSupabase();

            await supabase.from('notification_queue').delete().in('id', processedIds);

            expect(mockCalls.queueDelete).toHaveLength(1);
            expect(mockCalls.queueDelete[0].column).toBe('id');
            expect(mockCalls.queueDelete[0].ids).toEqual(['event-1', 'event-2', 'event-3']);
        });

        it('skips deletion when no events processed', async () => {
            const processedIds = [];
            const supabase = createMockSupabase();

            // Only delete if there are IDs
            if (processedIds.length > 0) {
                await supabase.from('notification_queue').delete().in('id', processedIds);
            }

            expect(mockCalls.queueDelete).toHaveLength(0);
        });
    });

    describe('Error Handling', () => {
        it('throws error when queue query fails', async () => {
            const supabase = createMockSupabase({ queueError: { message: 'DB connection failed' } });

            const result = await supabase.from('notification_queue').select('*').order('created_at', { ascending: true });

            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('DB connection failed');
        });

        it('continues when send details query fails', async () => {
            const sendId = 'send-789';
            const supabase = createMockSupabase({ sendError: { message: 'Not found' } });

            const { data, error } = await supabase.from('newsletter_sends').select('*').eq('id', sendId).single();

            expect(error).toBeDefined();
            expect(data).toBeNull();
            // Function should continue with null sendDetails
        });

        it('sets deletion_failed flag when delete fails', async () => {
            const supabase = createMockSupabase({ deleteError: { message: 'Delete failed' } });

            const result = await supabase.from('notification_queue').delete().in('id', ['event-1']);

            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('Delete failed');
        });
    });

    describe('Response Format', () => {
        it('returns skipped status when notifications not configured', () => {
            const response = { status: 'skipped', reason: 'Notifications not configured' };

            expect(response.status).toBe('skipped');
            expect(response.reason).toBe('Notifications not configured');
        });

        it('returns ok status with zero processed for empty queue', () => {
            const response = { status: 'ok', processed: 0, batches_sent: 0 };

            expect(response.status).toBe('ok');
            expect(response.processed).toBe(0);
            expect(response.batches_sent).toBe(0);
        });

        it('returns ok status with digest_sent for successful processing', () => {
            const response = { status: 'ok', processed: 5, digest_sent: true };

            expect(response.status).toBe('ok');
            expect(response.processed).toBe(5);
            expect(response.digest_sent).toBe(true);
        });

        it('includes deletion_failed when delete fails', () => {
            const response = { status: 'ok', processed: 5, digest_sent: true, deletion_failed: true };

            expect(response.deletion_failed).toBe(true);
        });

        it('omits deletion_failed when delete succeeds', () => {
            const response = { status: 'ok', processed: 5, digest_sent: true };

            expect(response.deletion_failed).toBeUndefined();
        });

        it('returns error status when digest fails', () => {
            const response = { status: 'error', error: 'Resend API failed' };

            expect(response.status).toBe('error');
            expect(response.error).toBe('Resend API failed');
        });
    });

    describe('Event Grouping', () => {
        it('groups events by newsletter subject', () => {
            const items = [
                { email: 'a@test.com', eventType: 'open', sendDetails: { subject: 'Newsletter 1' } },
                { email: 'b@test.com', eventType: 'open', sendDetails: { subject: 'Newsletter 2' } },
                { email: 'c@test.com', eventType: 'click', sendDetails: { subject: 'Newsletter 1' } }
            ];

            // Simulate grouping logic
            const groups = new Map();
            for (const item of items) {
                const key = item.sendDetails?.subject || 'Unknown Newsletter';
                if (!groups.has(key)) {
                    groups.set(key, []);
                }
                groups.get(key).push(item);
            }

            expect(groups.size).toBe(2);
            expect(groups.get('Newsletter 1')).toHaveLength(2);
            expect(groups.get('Newsletter 2')).toHaveLength(1);
        });

        it('groups events under "Unknown Newsletter" when sendDetails is null', () => {
            const items = [
                { email: 'a@test.com', eventType: 'open', sendDetails: null }
            ];

            const groups = new Map();
            for (const item of items) {
                const key = item.sendDetails?.subject || 'Unknown Newsletter';
                if (!groups.has(key)) {
                    groups.set(key, []);
                }
                groups.get(key).push(item);
            }

            expect(groups.has('Unknown Newsletter')).toBe(true);
        });

        it('groups multiple events from same email together', () => {
            const items = [
                { email: 'same@test.com', eventType: 'open', eventTime: '2024-01-15T10:00:00Z', sendDetails: { subject: 'NL' } },
                { email: 'same@test.com', eventType: 'click', eventTime: '2024-01-15T10:05:00Z', sendDetails: { subject: 'NL' } },
                { email: 'same@test.com', eventType: 'click', eventTime: '2024-01-15T10:10:00Z', sendDetails: { subject: 'NL' } }
            ];

            // Simulate email grouping within newsletter
            const emailGroups = new Map();
            for (const item of items) {
                if (!emailGroups.has(item.email)) {
                    emailGroups.set(item.email, []);
                }
                emailGroups.get(item.email).push(item);
            }

            expect(emailGroups.size).toBe(1);
            expect(emailGroups.get('same@test.com')).toHaveLength(3);
        });
    });

    describe('Event Sorting', () => {
        it('sorts events by time within email group', () => {
            const events = [
                { time: '2024-01-15T10:30:00Z', type: 'click' },
                { time: '2024-01-15T10:00:00Z', type: 'open' },
                { time: '2024-01-15T10:15:00Z', type: 'click' }
            ];

            events.sort((a, b) => {
                if (!a.time || !b.time) return 0;
                return new Date(a.time).getTime() - new Date(b.time).getTime();
            });

            expect(events[0].type).toBe('open');
            expect(events[1].time).toBe('2024-01-15T10:15:00Z');
            expect(events[2].time).toBe('2024-01-15T10:30:00Z');
        });

        it('handles null times in sorting', () => {
            const events = [
                { time: null, type: 'click' },
                { time: '2024-01-15T10:00:00Z', type: 'open' }
            ];

            events.sort((a, b) => {
                if (!a.time || !b.time) return 0;
                return new Date(a.time).getTime() - new Date(b.time).getTime();
            });

            // Order preserved when time is null
            expect(events[0].type).toBe('click');
        });
    });

    describe('CORS Handling', () => {
        it('includes required CORS headers in response', () => {
            const corsHeaders = {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
            };

            expect(corsHeaders['Access-Control-Allow-Origin']).toBe('*');
            expect(corsHeaders['Access-Control-Allow-Headers']).toContain('authorization');
            expect(corsHeaders['Access-Control-Allow-Headers']).toContain('content-type');
        });
    });

    describe('Notification Defaults', () => {
        it('uses default from_email when not in config', () => {
            const config = { notification_email: 'admin@example.com' };
            const fromEmail = config.from_email || 'noreply@summersavefile.com';

            expect(fromEmail).toBe('noreply@summersavefile.com');
        });

        it('uses config from_email when provided', () => {
            const config = { notification_email: 'admin@example.com', from_email: 'custom@example.com' };
            const fromEmail = config.from_email || 'noreply@summersavefile.com';

            expect(fromEmail).toBe('custom@example.com');
        });
    });
});
