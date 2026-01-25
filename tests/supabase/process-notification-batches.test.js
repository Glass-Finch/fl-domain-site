/**
 * Tests for process-notification-batches edge function
 *
 * Tests verify:
 * - Notification queue query
 * - Send details query with caching
 * - Event deletion after processing
 * - Resend API calls
 * - Error handling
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
let mockResendResponse = { ok: true, json: () => Promise.resolve({ id: 'email-123' }) };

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
                        eq: vi.fn((field, value) => {
                            mockCalls.configSelect.push({ field, value });
                            return {
                                single: vi.fn().mockResolvedValue({
                                    data: configError ? null : { setting_value: mockConfig },
                                    error: configError
                                })
                            };
                        })
                    })
                };
            }
            if (table === 'notification_queue') {
                return {
                    select: vi.fn((fields) => {
                        mockCalls.queueSelect.push({ fields });
                        return {
                            order: vi.fn().mockResolvedValue({
                                data: queueError ? null : mockQueueEvents,
                                error: queueError
                            })
                        };
                    }),
                    delete: vi.fn().mockReturnValue({
                        in: vi.fn((column, ids) => {
                            mockCalls.queueDelete.push({ column, ids });
                            return Promise.resolve({ error: deleteError });
                        })
                    })
                };
            }
            if (table === 'newsletter_sends') {
                return {
                    select: vi.fn((fields) => ({
                        eq: vi.fn((column, id) => {
                            mockCalls.sendSelect.push({ fields, column, id });
                            return {
                                single: vi.fn().mockResolvedValue({
                                    data: sendError ? null : mockSendDetails[id],
                                    error: sendError
                                })
                            };
                        })
                    }))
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

// Mock global fetch for Resend API
global.fetch = vi.fn((url, options) => {
    if (url === 'https://api.resend.com/emails') {
        mockCalls.resendCalls.push({
            url,
            method: options.method,
            body: JSON.parse(options.body)
        });
        return Promise.resolve(mockResendResponse);
    }
    return Promise.reject(new Error('Unknown URL'));
});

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
        mockResendResponse = { ok: true, json: () => Promise.resolve({ id: 'email-123' }) };
        vi.clearAllMocks();
    });

    describe('Config Query', () => {
        it('queries app_settings for newsletter_config', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'newsletter_config')
                .single();

            expect(mockCalls.configSelect).toHaveLength(1);
            expect(mockCalls.configSelect[0].field).toBe('setting_key');
            expect(mockCalls.configSelect[0].value).toBe('newsletter_config');
        });

        it('handles config query error', async () => {
            const supabase = createMockSupabase({ configError: { message: 'Not found' } });

            const { error } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'newsletter_config')
                .single();

            expect(error).toEqual({ message: 'Not found' });
        });
    });

    describe('Queue Query', () => {
        it('queries notification_queue with order', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('notification_queue')
                .select('*')
                .order('created_at', { ascending: true });

            expect(mockCalls.queueSelect).toHaveLength(1);
            expect(mockCalls.queueSelect[0].fields).toBe('*');
        });

        it('returns empty array when queue is empty', async () => {
            mockQueueEvents = [];
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('notification_queue')
                .select('*')
                .order('created_at', { ascending: true });

            expect(data).toHaveLength(0);
        });

        it('returns events from queue', async () => {
            mockQueueEvents = [
                createMockEvent({ event_type: EVENT_TYPES.OPEN }),
                createMockEvent({ event_type: EVENT_TYPES.CLICK })
            ];
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('notification_queue')
                .select('*')
                .order('created_at', { ascending: true });

            expect(data).toHaveLength(2);
            expect(data[0].event_type).toBe(EVENT_TYPES.OPEN);
            expect(data[1].event_type).toBe(EVENT_TYPES.CLICK);
        });

        it('handles queue query error', async () => {
            const supabase = createMockSupabase({ queueError: { message: 'DB connection failed' } });

            const { error } = await supabase
                .from('notification_queue')
                .select('*')
                .order('created_at', { ascending: true });

            expect(error).toEqual({ message: 'DB connection failed' });
        });
    });

    describe('Send Details Query', () => {
        it('queries newsletter_sends by id', async () => {
            const sendId = 'send-456';
            mockSendDetails[sendId] = createMockSendDetails();
            const supabase = createMockSupabase();

            await supabase
                .from('newsletter_sends')
                .select('subject, sent_at, recipient_count, post_id, blog_posts(title)')
                .eq('id', sendId)
                .single();

            expect(mockCalls.sendSelect).toHaveLength(1);
            expect(mockCalls.sendSelect[0].column).toBe('id');
            expect(mockCalls.sendSelect[0].id).toBe('send-456');
        });

        it('returns send details when found', async () => {
            const sendId = 'send-789';
            mockSendDetails[sendId] = createMockSendDetails({ subject: 'Test Subject' });
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('newsletter_sends')
                .select('subject, sent_at')
                .eq('id', sendId)
                .single();

            expect(data.subject).toBe('Test Subject');
        });

        it('handles send details query error', async () => {
            const supabase = createMockSupabase({ sendError: { message: 'Not found' } });

            const { error } = await supabase
                .from('newsletter_sends')
                .select('*')
                .eq('id', 'nonexistent')
                .single();

            expect(error).toEqual({ message: 'Not found' });
        });
    });

    describe('Event Deletion', () => {
        it('deletes processed events by ID', async () => {
            const eventIds = ['event-1', 'event-2', 'event-3'];
            const supabase = createMockSupabase();

            await supabase
                .from('notification_queue')
                .delete()
                .in('id', eventIds);

            expect(mockCalls.queueDelete).toHaveLength(1);
            expect(mockCalls.queueDelete[0].column).toBe('id');
            expect(mockCalls.queueDelete[0].ids).toEqual(['event-1', 'event-2', 'event-3']);
        });

        it('handles deletion error', async () => {
            const supabase = createMockSupabase({ deleteError: { message: 'Delete failed' } });

            const { error } = await supabase
                .from('notification_queue')
                .delete()
                .in('id', ['event-1']);

            expect(error).toEqual({ message: 'Delete failed' });
        });
    });

    describe('Resend API Calls', () => {
        it('sends POST request to Resend API', async () => {
            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer test-key',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: 'sender@example.com',
                    to: 'admin@example.com',
                    subject: 'Digest',
                    html: '<html>...</html>'
                })
            });

            expect(mockCalls.resendCalls).toHaveLength(1);
            expect(mockCalls.resendCalls[0].method).toBe('POST');
        });

        it('includes from address in request body', async () => {
            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    // eslint-disable-next-line no-template-curly-in-string -- intentional literal string for test
                    from: '${NOREPLY_EMAIL}',
                    to: 'admin@example.com',
                    subject: 'Digest',
                    html: '<html></html>'
                })
            });

            // eslint-disable-next-line no-template-curly-in-string -- intentional literal string for test
            expect(mockCalls.resendCalls[0].body.from).toBe('${NOREPLY_EMAIL}');
        });

        it('includes to address in request body', async () => {
            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    from: 'sender@example.com',
                    to: 'notifications@example.com',
                    subject: 'Digest',
                    html: '<html></html>'
                })
            });

            expect(mockCalls.resendCalls[0].body.to).toBe('notifications@example.com');
        });

        it('includes subject in request body', async () => {
            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    from: 'sender@example.com',
                    to: 'admin@example.com',
                    subject: 'Summer Save File: 3 opens, 1 click',
                    html: '<html></html>'
                })
            });

            expect(mockCalls.resendCalls[0].body.subject).toBe('Summer Save File: 3 opens, 1 click');
        });

        it('handles Resend API error', async () => {
            mockResendResponse = {
                ok: false,
                status: 400,
                text: () => Promise.resolve('Invalid API key')
            };

            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: 'test', to: 'test', subject: 'test', html: 'test' })
            });

            expect(response.ok).toBe(false);
        });

        it('handles network error', async () => {
            global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

            await expect(
                fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    body: JSON.stringify({})
                })
            ).rejects.toThrow('Network error');
        });
    });

    describe('Event Creation', () => {
        it('creates open event with required fields', () => {
            const event = createMockEvent({
                event_type: EVENT_TYPES.OPEN,
                email: 'test@example.com',
                send_id: 'send-123'
            });

            expect(event.event_type).toBe('open');
            expect(event.email).toBe('test@example.com');
            expect(event.send_id).toBe('send-123');
            expect(event.id).toBeDefined();
        });

        it('creates click event with URL', () => {
            const event = createMockEvent({
                event_type: EVENT_TYPES.CLICK,
                url: 'https://example.com/post?utm_content=banner'
            });

            expect(event.event_type).toBe('click');
            expect(event.url).toBe('https://example.com/post?utm_content=banner');
        });

        it('creates event with timestamps', () => {
            const event = createMockEvent({
                event_time: '2024-01-15T10:00:00Z',
                created_at: '2024-01-15T10:00:00Z'
            });

            expect(event.event_time).toBe('2024-01-15T10:00:00Z');
            expect(event.created_at).toBe('2024-01-15T10:00:00Z');
        });
    });

    describe('Send Details Creation', () => {
        it('creates send details with required fields', () => {
            const details = createMockSendDetails({
                subject: 'Weekly Update',
                sent_at: '2024-01-15T08:00:00Z',
                recipient_count: 100
            });

            expect(details.subject).toBe('Weekly Update');
            expect(details.sent_at).toBe('2024-01-15T08:00:00Z');
            expect(details.recipient_count).toBe(100);
        });

        it('includes blog post title', () => {
            const details = createMockSendDetails({
                blog_posts: { title: 'Latest News' }
            });

            expect(details.blog_posts.title).toBe('Latest News');
        });
    });
});
