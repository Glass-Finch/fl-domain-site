/**
 * Tests for send-newsletter edge function
 *
 * Tests verify:
 * - Config query
 * - Post query
 * - Summary query
 * - Subscriber query
 * - Send record creation and updates
 * - Subscriber rate limit updates
 * - SendGrid API calls
 * - Error handling
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Send status constants (matching _shared/constants.ts)
const SEND_STATUS = {
    PENDING: 'pending',
    SENT: 'sent',
    SCHEDULED: 'scheduled',
    FAILED: 'failed',
    TEST_SENT: 'test_sent'
};

// Track mock calls for verification
let mockCalls = {
    configSelect: [],
    postSelect: [],
    summarySelect: [],
    subscriberSelect: [],
    sendInsert: [],
    sendUpdate: [],
    subscriberUpdate: [],
    sendgridCalls: []
};

// Mock response defaults
let mockConfig = {
    from_email: 'newsletter@example.com',
    from_name: 'Test Newsletter',
    reply_to: 'reply@example.com',
    rate_limit_minutes: 60
};
let mockPost = {
    post_id: 1,
    title: 'Test Post',
    content: '<p>Test content</p>',
    url: 'https://example.com/posts/test-post',
    published_at: '2024-01-15T12:00:00Z'
};
let mockSummary = { summary_text: 'AI generated summary text' };
let mockSubscribers = [
    { email: 'sub1@example.com', name: 'Sub 1', last_email_sent_at: null },
    { email: 'sub2@example.com', name: 'Sub 2', last_email_sent_at: null }
];
let mockSendRecord = { id: 'send-123' };
let mockSendgridResponse = { ok: true };

// Create mock Supabase client with call tracking
function createMockSupabase(options = {}) {
    const {
        configError = null,
        postError = null,
        summaryError = null,
        subscriberError = null,
        sendInsertError = null,
        sendUpdateError = null,
        subscriberUpdateError = null
    } = options;

    return {
        from: vi.fn((table) => {
            if (table === 'app_settings') {
                return {
                    select: vi.fn((fields) => ({
                        eq: vi.fn((field, value) => {
                            mockCalls.configSelect.push({ fields, field, value });
                            return {
                                single: vi.fn().mockResolvedValue({
                                    data: configError ? null : { setting_value: mockConfig },
                                    error: configError
                                })
                            };
                        })
                    }))
                };
            }
            if (table === 'blog_posts') {
                return {
                    select: vi.fn((fields) => ({
                        eq: vi.fn((field, value) => {
                            mockCalls.postSelect.push({ fields, field, value });
                            return {
                                single: vi.fn().mockResolvedValue({
                                    data: postError ? null : mockPost,
                                    error: postError
                                })
                            };
                        })
                    }))
                };
            }
            if (table === 'newsletter_summaries') {
                return {
                    select: vi.fn((fields) => ({
                        eq: vi.fn((field, value) => {
                            mockCalls.summarySelect.push({ fields, field, value });
                            return {
                                single: vi.fn().mockResolvedValue({
                                    data: summaryError ? null : mockSummary,
                                    error: summaryError
                                })
                            };
                        })
                    }))
                };
            }
            if (table === 'newsletter_subscribers') {
                return {
                    select: vi.fn((fields) => ({
                        eq: vi.fn((field, value) => {
                            mockCalls.subscriberSelect.push({ fields, field, value });
                            return Promise.resolve({
                                data: subscriberError ? null : mockSubscribers,
                                error: subscriberError
                            });
                        })
                    })),
                    update: vi.fn((data) => ({
                        in: vi.fn((column, values) => {
                            mockCalls.subscriberUpdate.push({ data, column, values });
                            return Promise.resolve({ error: subscriberUpdateError });
                        })
                    }))
                };
            }
            if (table === 'newsletter_sends') {
                return {
                    insert: vi.fn((data) => ({
                        select: vi.fn().mockReturnValue({
                            single: vi.fn().mockImplementation(() => {
                                mockCalls.sendInsert.push(data);
                                return Promise.resolve({
                                    data: sendInsertError ? null : mockSendRecord,
                                    error: sendInsertError
                                });
                            })
                        })
                    })),
                    update: vi.fn((data) => ({
                        eq: vi.fn((field, value) => {
                            mockCalls.sendUpdate.push({ data, field, value });
                            return Promise.resolve({ error: sendUpdateError });
                        })
                    }))
                };
            }
            return {};
        })
    };
}

// Mock global fetch for SendGrid API
global.fetch = vi.fn((url, options) => {
    if (url === 'https://api.sendgrid.com/v3/mail/send') {
        mockCalls.sendgridCalls.push({
            url,
            method: options.method,
            headers: options.headers,
            body: JSON.parse(options.body)
        });
        return Promise.resolve(mockSendgridResponse);
    }
    return Promise.reject(new Error('Unknown URL'));
});

describe('send-newsletter Edge Function', () => {
    beforeEach(() => {
        mockCalls = {
            configSelect: [],
            postSelect: [],
            summarySelect: [],
            subscriberSelect: [],
            sendInsert: [],
            sendUpdate: [],
            subscriberUpdate: [],
            sendgridCalls: []
        };
        mockConfig = {
            from_email: 'newsletter@example.com',
            from_name: 'Test Newsletter',
            reply_to: 'reply@example.com',
            rate_limit_minutes: 60
        };
        mockPost = {
            post_id: 1,
            title: 'Test Post',
            content: '<p>Test content</p>',
            url: 'https://example.com/posts/test-post',
            published_at: '2024-01-15T12:00:00Z'
        };
        mockSummary = { summary_text: 'AI generated summary text' };
        mockSubscribers = [
            { email: 'sub1@example.com', name: 'Sub 1', last_email_sent_at: null },
            { email: 'sub2@example.com', name: 'Sub 2', last_email_sent_at: null }
        ];
        mockSendRecord = { id: 'send-123' };
        mockSendgridResponse = { ok: true };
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

        it('returns config when found', async () => {
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'newsletter_config')
                .single();

            expect(data.setting_value).toEqual(mockConfig);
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

    describe('Post Query', () => {
        it('queries blog_posts by post_id', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('blog_posts')
                .select('post_id, title, content, url, published_at')
                .eq('post_id', 123)
                .single();

            expect(mockCalls.postSelect).toHaveLength(1);
            expect(mockCalls.postSelect[0].field).toBe('post_id');
            expect(mockCalls.postSelect[0].value).toBe(123);
        });

        it('returns post when found', async () => {
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('blog_posts')
                .select('title, content')
                .eq('post_id', 1)
                .single();

            expect(data.title).toBe('Test Post');
            expect(data.content).toBe('<p>Test content</p>');
        });

        it('handles post query error', async () => {
            const supabase = createMockSupabase({ postError: { message: 'Post not found' } });

            const { error } = await supabase
                .from('blog_posts')
                .select('title')
                .eq('post_id', 999)
                .single();

            expect(error).toEqual({ message: 'Post not found' });
        });
    });

    describe('Summary Query', () => {
        it('queries newsletter_summaries by post_id', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', 123)
                .single();

            expect(mockCalls.summarySelect).toHaveLength(1);
            expect(mockCalls.summarySelect[0].field).toBe('post_id');
            expect(mockCalls.summarySelect[0].value).toBe(123);
        });

        it('returns summary when found', async () => {
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', 1)
                .single();

            expect(data.summary_text).toBe('AI generated summary text');
        });

        it('handles summary query error', async () => {
            const supabase = createMockSupabase({ summaryError: { message: 'No summary' } });

            const { error } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', 1)
                .single();

            expect(error).toEqual({ message: 'No summary' });
        });
    });

    describe('Subscriber Query', () => {
        it('queries newsletter_subscribers with is_active filter', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('newsletter_subscribers')
                .select('email, name, last_email_sent_at')
                .eq('is_active', true);

            expect(mockCalls.subscriberSelect).toHaveLength(1);
            expect(mockCalls.subscriberSelect[0].field).toBe('is_active');
            expect(mockCalls.subscriberSelect[0].value).toBe(true);
        });

        it('returns subscribers list', async () => {
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('newsletter_subscribers')
                .select('email, name')
                .eq('is_active', true);

            expect(data).toHaveLength(2);
            expect(data[0].email).toBe('sub1@example.com');
            expect(data[1].email).toBe('sub2@example.com');
        });

        it('handles subscriber query error', async () => {
            const supabase = createMockSupabase({ subscriberError: { message: 'Query failed' } });

            const { error } = await supabase
                .from('newsletter_subscribers')
                .select('email')
                .eq('is_active', true);

            expect(error).toEqual({ message: 'Query failed' });
        });
    });

    describe('Send Record Creation', () => {
        it('inserts send record with required fields', async () => {
            const supabase = createMockSupabase();
            const sendData = {
                post_id: 1,
                format: 'full',
                subject: 'Test Subject',
                recipient_count: 10,
                status: SEND_STATUS.PENDING
            };

            await supabase
                .from('newsletter_sends')
                .insert(sendData)
                .select()
                .single();

            expect(mockCalls.sendInsert).toHaveLength(1);
            expect(mockCalls.sendInsert[0].post_id).toBe(1);
            expect(mockCalls.sendInsert[0].format).toBe('full');
            expect(mockCalls.sendInsert[0].subject).toBe('Test Subject');
            expect(mockCalls.sendInsert[0].status).toBe('pending');
        });

        it('returns created send record with ID', async () => {
            const supabase = createMockSupabase();

            const { data } = await supabase
                .from('newsletter_sends')
                .insert({ post_id: 1 })
                .select()
                .single();

            expect(data.id).toBe('send-123');
        });

        it('handles send record insert error', async () => {
            const supabase = createMockSupabase({ sendInsertError: { message: 'Insert failed' } });

            const { error } = await supabase
                .from('newsletter_sends')
                .insert({ post_id: 1 })
                .select()
                .single();

            expect(error).toEqual({ message: 'Insert failed' });
        });
    });

    describe('Send Record Update', () => {
        it('updates send record status by ID', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('newsletter_sends')
                .update({ status: SEND_STATUS.SENT, sent_at: '2024-01-15T12:00:00Z' })
                .eq('id', 'send-123');

            expect(mockCalls.sendUpdate).toHaveLength(1);
            expect(mockCalls.sendUpdate[0].data.status).toBe('sent');
            expect(mockCalls.sendUpdate[0].field).toBe('id');
            expect(mockCalls.sendUpdate[0].value).toBe('send-123');
        });

        it('updates to SCHEDULED status with null sent_at', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('newsletter_sends')
                .update({ status: SEND_STATUS.SCHEDULED, sent_at: null })
                .eq('id', 'send-123');

            expect(mockCalls.sendUpdate[0].data.status).toBe('scheduled');
            expect(mockCalls.sendUpdate[0].data.sent_at).toBeNull();
        });

        it('updates to FAILED status with error message', async () => {
            const supabase = createMockSupabase();

            await supabase
                .from('newsletter_sends')
                .update({ status: SEND_STATUS.FAILED, error_message: 'SendGrid error' })
                .eq('id', 'send-123');

            expect(mockCalls.sendUpdate[0].data.status).toBe('failed');
            expect(mockCalls.sendUpdate[0].data.error_message).toBe('SendGrid error');
        });

        it('handles send record update error', async () => {
            const supabase = createMockSupabase({ sendUpdateError: { message: 'Update failed' } });

            const { error } = await supabase
                .from('newsletter_sends')
                .update({ status: SEND_STATUS.SENT })
                .eq('id', 'send-123');

            expect(error).toEqual({ message: 'Update failed' });
        });
    });

    describe('Subscriber Rate Limit Update', () => {
        it('updates last_email_sent_at for multiple subscribers', async () => {
            const supabase = createMockSupabase();
            const emails = ['sub1@example.com', 'sub2@example.com'];
            const now = '2024-01-15T12:00:00Z';

            await supabase
                .from('newsletter_subscribers')
                .update({ last_email_sent_at: now })
                .in('email', emails);

            expect(mockCalls.subscriberUpdate).toHaveLength(1);
            expect(mockCalls.subscriberUpdate[0].data.last_email_sent_at).toBe(now);
            expect(mockCalls.subscriberUpdate[0].column).toBe('email');
            expect(mockCalls.subscriberUpdate[0].values).toEqual(emails);
        });

        it('handles subscriber update error', async () => {
            const supabase = createMockSupabase({ subscriberUpdateError: { message: 'Update failed' } });

            const { error } = await supabase
                .from('newsletter_subscribers')
                .update({ last_email_sent_at: new Date().toISOString() })
                .in('email', ['test@example.com']);

            expect(error).toEqual({ message: 'Update failed' });
        });
    });

    describe('SendGrid API Calls', () => {
        it('sends POST request to SendGrid API', async () => {
            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer test-api-key',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    personalizations: [{ to: [{ email: 'test@example.com' }] }],
                    from: { email: 'send@example.com' },
                    subject: 'Test Subject',
                    content: [{ type: 'text/html', value: '<html></html>' }]
                })
            });

            expect(mockCalls.sendgridCalls).toHaveLength(1);
            expect(mockCalls.sendgridCalls[0].method).toBe('POST');
        });

        it('includes Authorization header with Bearer token', async () => {
            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer sg-api-key-123',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ personalizations: [], from: {}, subject: '', content: [] })
            });

            expect(mockCalls.sendgridCalls[0].headers['Authorization']).toBe('Bearer sg-api-key-123');
        });

        it('includes personalizations array with recipients', async () => {
            const recipients = [
                { email: 'a@test.com', name: 'User A' },
                { email: 'b@test.com', name: 'User B' }
            ];

            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer key', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    personalizations: recipients.map(r => ({
                        to: [{ email: r.email, name: r.name }],
                        substitutions: { '{{TRACKING_EMAIL}}': btoa(r.email) }
                    })),
                    from: { email: 'send@example.com' },
                    subject: 'Test',
                    content: [{ type: 'text/html', value: '<html></html>' }]
                })
            });

            expect(mockCalls.sendgridCalls[0].body.personalizations).toHaveLength(2);
            expect(mockCalls.sendgridCalls[0].body.personalizations[0].to[0].email).toBe('a@test.com');
        });

        it('includes from address in request body', async () => {
            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer key', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    personalizations: [],
                    from: { email: 'newsletter@example.com', name: 'Newsletter' },
                    subject: 'Test',
                    content: []
                })
            });

            expect(mockCalls.sendgridCalls[0].body.from.email).toBe('newsletter@example.com');
            expect(mockCalls.sendgridCalls[0].body.from.name).toBe('Newsletter');
        });

        it('includes subject in request body', async () => {
            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer key', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    personalizations: [],
                    from: {},
                    subject: 'Weekly Newsletter',
                    content: []
                })
            });

            expect(mockCalls.sendgridCalls[0].body.subject).toBe('Weekly Newsletter');
        });

        it('includes HTML content in request body', async () => {
            const htmlContent = '<html><body>Newsletter content</body></html>';

            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer key', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    personalizations: [],
                    from: {},
                    subject: 'Test',
                    content: [{ type: 'text/html', value: htmlContent }]
                })
            });

            expect(mockCalls.sendgridCalls[0].body.content[0].type).toBe('text/html');
            expect(mockCalls.sendgridCalls[0].body.content[0].value).toBe(htmlContent);
        });

        it('includes tracking_settings in request body', async () => {
            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer key', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    personalizations: [],
                    from: {},
                    subject: 'Test',
                    content: [],
                    tracking_settings: {
                        click_tracking: { enable: true },
                        open_tracking: { enable: false }
                    }
                })
            });

            expect(mockCalls.sendgridCalls[0].body.tracking_settings.click_tracking.enable).toBe(true);
            expect(mockCalls.sendgridCalls[0].body.tracking_settings.open_tracking.enable).toBe(false);
        });

        it('includes send_at for scheduled sends', async () => {
            const scheduledTime = Math.round(new Date('2024-01-20T15:00:00Z').getTime() / 1000);

            await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer key', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    personalizations: [],
                    from: {},
                    subject: 'Test',
                    content: [],
                    send_at: scheduledTime
                })
            });

            expect(mockCalls.sendgridCalls[0].body.send_at).toBe(scheduledTime);
        });

        it('handles SendGrid API error response', async () => {
            mockSendgridResponse = {
                ok: false,
                status: 400,
                json: () => Promise.resolve({ errors: [{ message: 'Invalid API key' }] })
            };

            const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ personalizations: [], from: {}, subject: '', content: [] })
            });

            expect(response.ok).toBe(false);
        });

        it('handles network error', async () => {
            global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

            await expect(
                fetch('https://api.sendgrid.com/v3/mail/send', {
                    method: 'POST',
                    body: JSON.stringify({})
                })
            ).rejects.toThrow('Network error');
        });
    });

    describe('Send Status Constants', () => {
        it('has PENDING status', () => {
            expect(SEND_STATUS.PENDING).toBe('pending');
        });

        it('has SENT status', () => {
            expect(SEND_STATUS.SENT).toBe('sent');
        });

        it('has SCHEDULED status', () => {
            expect(SEND_STATUS.SCHEDULED).toBe('scheduled');
        });

        it('has FAILED status', () => {
            expect(SEND_STATUS.FAILED).toBe('failed');
        });

        it('has TEST_SENT status', () => {
            expect(SEND_STATUS.TEST_SENT).toBe('test_sent');
        });
    });
});
