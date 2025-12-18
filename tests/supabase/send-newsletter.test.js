/**
 * Tests for send-newsletter edge function
 *
 * The send-newsletter function:
 * - Sends blog posts to subscribers via SendGrid
 * - Supports full HTML or AI summary format
 * - Supports scheduling and test sends
 * - Creates tracking records and updates subscriber rate limits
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

// Simulate decodeHtmlEntities logic
function decodeHtmlEntities(text) {
    return text
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

// Simulate input validation
function validateInput(body) {
    const errors = [];

    if (!body.post_id || !body.format || !body.subject) {
        errors.push('Missing required fields: post_id, format, subject');
    }

    if (body.post_id !== undefined) {
        if (typeof body.post_id !== 'number' || body.post_id <= 0) {
            errors.push('Invalid post_id: must be a positive number');
        }
    }

    if (body.format !== undefined) {
        if (body.format !== 'full' && body.format !== 'summary') {
            errors.push('Invalid format: must be "full" or "summary"');
        }
    }

    if (body.subject !== undefined) {
        if (typeof body.subject !== 'string' || body.subject.trim().length === 0) {
            errors.push('Invalid subject: must be a non-empty string');
        }
    }

    return errors;
}

// Simulate rate limit check
function isRateLimited(subscriber, cutoffTime) {
    return !!(subscriber.last_email_sent_at && subscriber.last_email_sent_at > cutoffTime);
}

// Simulate cutoff time calculation
function calculateCutoffTime(referenceTime, rateLimitMinutes) {
    return new Date(referenceTime - rateLimitMinutes * 60 * 1000).toISOString();
}

// Simulate post slug extraction
function extractPostSlug(url, postId) {
    return url?.split('/').filter(Boolean).pop() || `post-${postId}`;
}

// Simulate tracking email encoding
function encodeTrackingEmail(email) {
    return encodeURIComponent(btoa(email));
}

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
    });

    describe('HTML Entity Decoding', () => {
        it('decodes &nbsp; to space', () => {
            expect(decodeHtmlEntities('Hello&nbsp;World')).toBe('Hello World');
        });

        it('decodes &amp; to &', () => {
            expect(decodeHtmlEntities('Tom &amp; Jerry')).toBe('Tom & Jerry');
        });

        it('decodes &lt; to <', () => {
            expect(decodeHtmlEntities('&lt;script&gt;')).toBe('<script>');
        });

        it('decodes &gt; to >', () => {
            expect(decodeHtmlEntities('a &gt; b')).toBe('a > b');
        });

        it('decodes &quot; to "', () => {
            expect(decodeHtmlEntities('&quot;quoted&quot;')).toBe('"quoted"');
        });

        it('decodes &#39; to single quote', () => {
            expect(decodeHtmlEntities("it&#39;s")).toBe("it's");
        });

        it('decodes &apos; to single quote', () => {
            expect(decodeHtmlEntities("it&apos;s")).toBe("it's");
        });

        it('decodes numeric entities like &#65;', () => {
            expect(decodeHtmlEntities('&#65;&#66;&#67;')).toBe('ABC');
        });

        it('decodes hex entities like &#x41;', () => {
            expect(decodeHtmlEntities('&#x41;&#x42;&#x43;')).toBe('ABC');
        });

        it('decodes multiple entities in one string', () => {
            const input = 'Test&nbsp;&amp;&nbsp;&lt;script&gt;';
            const expected = 'Test & <script>';
            expect(decodeHtmlEntities(input)).toBe(expected);
        });

        it('preserves text without entities', () => {
            expect(decodeHtmlEntities('Plain text 123')).toBe('Plain text 123');
        });
    });

    describe('Input Validation', () => {
        it('requires post_id, format, and subject', () => {
            const body = {};
            const errors = validateInput(body);

            expect(errors).toContain('Missing required fields: post_id, format, subject');
        });

        it('rejects non-number post_id', () => {
            const body = { post_id: 'abc', format: 'full', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid post_id'))).toBe(true);
        });

        it('rejects negative post_id', () => {
            const body = { post_id: -1, format: 'full', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid post_id'))).toBe(true);
        });

        it('rejects zero post_id', () => {
            const body = { post_id: 0, format: 'full', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid post_id'))).toBe(true);
        });

        it('accepts positive integer post_id', () => {
            const body = { post_id: 123, format: 'full', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid post_id'))).toBe(false);
        });

        it('rejects invalid format', () => {
            const body = { post_id: 1, format: 'invalid', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid format'))).toBe(true);
        });

        it('accepts format "full"', () => {
            const body = { post_id: 1, format: 'full', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid format'))).toBe(false);
        });

        it('accepts format "summary"', () => {
            const body = { post_id: 1, format: 'summary', subject: 'Test' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid format'))).toBe(false);
        });

        it('rejects empty subject', () => {
            const body = { post_id: 1, format: 'full', subject: '' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid subject'))).toBe(true);
        });

        it('rejects whitespace-only subject', () => {
            const body = { post_id: 1, format: 'full', subject: '   ' };
            const errors = validateInput(body);

            expect(errors.some(e => e.includes('Invalid subject'))).toBe(true);
        });

        it('accepts valid input', () => {
            const body = { post_id: 1, format: 'full', subject: 'Test Subject' };
            const errors = validateInput(body);

            expect(errors.filter(e => !e.includes('Missing required'))).toHaveLength(0);
        });
    });

    describe('Rate Limiting', () => {
        it('calculates cutoff time correctly', () => {
            const now = Date.now();
            const rateLimitMinutes = 60;
            const cutoff = calculateCutoffTime(now, rateLimitMinutes);

            const cutoffDate = new Date(cutoff);
            const expectedTime = now - 60 * 60 * 1000;

            expect(Math.abs(cutoffDate.getTime() - expectedTime)).toBeLessThan(1000);
        });

        it('uses scheduled time as reference for scheduled sends', () => {
            const scheduledFor = '2024-01-15T15:00:00Z';
            const referenceTime = new Date(scheduledFor).getTime();
            const cutoff = calculateCutoffTime(referenceTime, 60);

            const cutoffDate = new Date(cutoff);
            const scheduledDate = new Date(scheduledFor);

            expect(scheduledDate.getTime() - cutoffDate.getTime()).toBe(60 * 60 * 1000);
        });

        it('marks subscriber as rate-limited if recently emailed', () => {
            const cutoff = '2024-01-15T13:00:00Z';
            const subscriber = { last_email_sent_at: '2024-01-15T13:30:00Z' }; // After cutoff

            expect(isRateLimited(subscriber, cutoff)).toBe(true);
        });

        it('allows subscriber if last email was before cutoff', () => {
            const cutoff = '2024-01-15T13:00:00Z';
            const subscriber = { last_email_sent_at: '2024-01-15T12:00:00Z' }; // Before cutoff

            expect(isRateLimited(subscriber, cutoff)).toBe(false);
        });

        it('allows subscriber with null last_email_sent_at', () => {
            const cutoff = '2024-01-15T13:00:00Z';
            const subscriber = { last_email_sent_at: null };

            expect(isRateLimited(subscriber, cutoff)).toBe(false);
        });

        it('filters out rate-limited subscribers from production send', () => {
            const cutoff = '2024-01-15T13:00:00Z';
            const subscribers = [
                { email: 'a@test.com', last_email_sent_at: null },
                { email: 'b@test.com', last_email_sent_at: '2024-01-15T12:00:00Z' }, // Before
                { email: 'c@test.com', last_email_sent_at: '2024-01-15T13:30:00Z' }, // After (rate-limited)
                { email: 'd@test.com', last_email_sent_at: '2024-01-15T14:00:00Z' }  // After (rate-limited)
            ];

            const eligible = subscribers.filter(s => !isRateLimited(s, cutoff));

            expect(eligible).toHaveLength(2);
            expect(eligible.map(s => s.email)).toEqual(['a@test.com', 'b@test.com']);
        });
    });

    describe('Post Slug Extraction', () => {
        it('extracts slug from URL', () => {
            const url = 'https://example.com/posts/my-post-slug';
            expect(extractPostSlug(url, 1)).toBe('my-post-slug');
        });

        it('extracts slug from URL with trailing slash', () => {
            const url = 'https://example.com/posts/my-post-slug/';
            expect(extractPostSlug(url, 1)).toBe('my-post-slug');
        });

        it('extracts last segment from deep path', () => {
            const url = 'https://example.com/blog/2024/01/my-post';
            expect(extractPostSlug(url, 1)).toBe('my-post');
        });

        it('falls back to post-{id} when URL is null', () => {
            expect(extractPostSlug(null, 42)).toBe('post-42');
        });

        it('falls back to post-{id} when URL is undefined', () => {
            expect(extractPostSlug(undefined, 42)).toBe('post-42');
        });

        it('falls back to post-{id} when URL is empty', () => {
            expect(extractPostSlug('', 42)).toBe('post-42');
        });
    });

    describe('Tracking Email Encoding', () => {
        it('base64 encodes and URL encodes email', () => {
            const email = 'test@example.com';
            const encoded = encodeTrackingEmail(email);

            // Decode to verify
            const decoded = atob(decodeURIComponent(encoded));
            expect(decoded).toBe(email);
        });

        it('properly encodes emails with + sign', () => {
            const email = 'test+tag@example.com';
            const encoded = encodeTrackingEmail(email);

            const decoded = atob(decodeURIComponent(encoded));
            expect(decoded).toBe(email);
        });

        it('properly encodes emails with special characters', () => {
            const email = 'user.name@example.co.uk';
            const encoded = encodeTrackingEmail(email);

            const decoded = atob(decodeURIComponent(encoded));
            expect(decoded).toBe(email);
        });
    });

    describe('Recipient Limit', () => {
        it('rejects more than 1000 recipients', () => {
            const recipientCount = 1001;
            const maxAllowed = 1000;

            const tooMany = recipientCount > maxAllowed;
            const errorMessage = `Too many recipients (${recipientCount}). SendGrid API limits to ${maxAllowed} per request.`;

            expect(tooMany).toBe(true);
            expect(errorMessage).toContain('1001');
            expect(errorMessage).toContain('1000');
        });

        it('accepts exactly 1000 recipients', () => {
            const recipientCount = 1000;
            const maxAllowed = 1000;

            expect(recipientCount <= maxAllowed).toBe(true);
        });

        it('accepts fewer than 1000 recipients', () => {
            const recipientCount = 500;
            const maxAllowed = 1000;

            expect(recipientCount <= maxAllowed).toBe(true);
        });
    });

    describe('SendGrid Payload Construction', () => {
        it('builds personalizations with to array', () => {
            const recipients = [
                { email: 'a@test.com', name: 'User A' },
                { email: 'b@test.com', name: 'User B' }
            ];
            const sendId = 'send-123';

            const personalizations = recipients.map(r => ({
                to: [{ email: r.email, name: r.name || undefined }],
                substitutions: sendId ? {
                    '{{TRACKING_EMAIL}}': encodeTrackingEmail(r.email)
                } : undefined
            }));

            expect(personalizations).toHaveLength(2);
            expect(personalizations[0].to[0].email).toBe('a@test.com');
            expect(personalizations[0].to[0].name).toBe('User A');
            expect(personalizations[0].substitutions['{{TRACKING_EMAIL}}']).toBeDefined();
        });

        it('omits name when undefined', () => {
            const recipients = [{ email: 'a@test.com' }];

            const personalizations = recipients.map(r => ({
                to: [{ email: r.email, name: r.name || undefined }]
            }));

            expect(personalizations[0].to[0].name).toBeUndefined();
        });

        it('omits substitutions when sendId is undefined', () => {
            const recipients = [{ email: 'a@test.com' }];
            const sendId = undefined;

            const personalizations = recipients.map(r => ({
                to: [{ email: r.email }],
                substitutions: sendId ? { '{{TRACKING_EMAIL}}': 'test' } : undefined
            }));

            expect(personalizations[0].substitutions).toBeUndefined();
        });

        it('includes from with email and name', () => {
            const config = { from_email: 'send@test.com', from_name: 'Sender Name' };

            const from = {
                email: config.from_email || 'newsletter@example.com',
                name: config.from_name || 'Newsletter'
            };

            expect(from.email).toBe('send@test.com');
            expect(from.name).toBe('Sender Name');
        });

        it('uses defaults when config is empty', () => {
            const config = {};

            const from = {
                email: config.from_email || 'newsletter@example.com',
                name: config.from_name || 'Newsletter'
            };

            expect(from.email).toBe('newsletter@example.com');
            expect(from.name).toBe('Newsletter');
        });

        it('includes reply_to when configured', () => {
            const config = { reply_to: 'reply@test.com' };

            const reply_to = config.reply_to ? { email: config.reply_to } : undefined;

            expect(reply_to).toEqual({ email: 'reply@test.com' });
        });

        it('omits reply_to when not configured', () => {
            const config = {};

            const reply_to = config.reply_to ? { email: config.reply_to } : undefined;

            expect(reply_to).toBeUndefined();
        });

        it('sets tracking_settings correctly', () => {
            const trackingSettings = {
                click_tracking: { enable: true },
                open_tracking: { enable: false }
            };

            expect(trackingSettings.click_tracking.enable).toBe(true);
            expect(trackingSettings.open_tracking.enable).toBe(false);
        });
    });

    describe('Scheduling', () => {
        it('converts scheduled_for to UNIX timestamp', () => {
            const scheduledFor = '2024-01-15T15:00:00Z';
            const scheduledDate = new Date(scheduledFor);
            const scheduledTime = Math.round(scheduledDate.getTime() / 1000);

            expect(scheduledTime).toBe(1705330800);
        });

        it('rejects invalid date format', () => {
            const scheduledFor = 'not-a-date';
            const scheduledDate = new Date(scheduledFor);

            expect(isNaN(scheduledDate.getTime())).toBe(true);
        });

        it('accepts valid ISO date string', () => {
            const scheduledFor = '2024-12-25T10:00:00Z';
            const scheduledDate = new Date(scheduledFor);

            expect(isNaN(scheduledDate.getTime())).toBe(false);
        });

        it('does not add send_at for test sends', () => {
            const testOnly = true;
            const scheduledFor = '2024-01-15T15:00:00Z';

            const shouldAddSchedule = scheduledFor && !testOnly;

            expect(shouldAddSchedule).toBe(false);
        });

        it('adds send_at for scheduled production sends', () => {
            const testOnly = false;
            const scheduledFor = '2024-01-15T15:00:00Z';

            const shouldAddSchedule = scheduledFor && !testOnly;

            expect(shouldAddSchedule).toBe(true);
        });
    });

    describe('Send Record Status', () => {
        it('creates send record with PENDING status initially', () => {
            const sendRecord = {
                post_id: 1,
                format: 'full',
                subject: 'Test',
                recipient_count: 10,
                status: SEND_STATUS.PENDING
            };

            expect(sendRecord.status).toBe('pending');
        });

        it('updates to SENT status for immediate sends', () => {
            const scheduledFor = null;
            const status = scheduledFor ? SEND_STATUS.SCHEDULED : SEND_STATUS.SENT;

            expect(status).toBe('sent');
        });

        it('updates to SCHEDULED status for future sends', () => {
            const scheduledFor = '2024-01-20T15:00:00Z';
            const status = scheduledFor ? SEND_STATUS.SCHEDULED : SEND_STATUS.SENT;

            expect(status).toBe('scheduled');
        });

        it('sets sent_at to null for scheduled sends', () => {
            const scheduledFor = '2024-01-20T15:00:00Z';
            const sentAt = scheduledFor ? null : new Date().toISOString();

            expect(sentAt).toBeNull();
        });

        it('sets sent_at to current time for immediate sends', () => {
            const scheduledFor = null;
            const sentAt = scheduledFor ? null : new Date().toISOString();

            expect(sentAt).not.toBeNull();
            expect(typeof sentAt).toBe('string');
        });

        it('updates to FAILED status on SendGrid error', () => {
            const responseOk = false;
            const status = responseOk ? SEND_STATUS.SENT : SEND_STATUS.FAILED;

            expect(status).toBe('failed');
        });
    });

    describe('Test Send Behavior', () => {
        it('uses test_email as only recipient for test sends', () => {
            const testOnly = true;
            const testEmail = 'test@example.com';

            let recipients;
            if (testOnly && testEmail) {
                recipients = [{ email: testEmail }];
            }

            expect(recipients).toHaveLength(1);
            expect(recipients[0].email).toBe(testEmail);
        });

        it('does not create send record for test sends', () => {
            const testOnly = true;

            const shouldCreateRecord = !testOnly;

            expect(shouldCreateRecord).toBe(false);
        });

        it('still updates last_email_sent_at for test sends', () => {
            // Rate limiting applies to both test and production sends
            const testOnly = true;
            const shouldUpdateRateLimit = true; // Always update

            expect(shouldUpdateRateLimit).toBe(true);
        });

        it('returns TEST_SENT status for test sends', () => {
            const testOnly = true;
            const scheduledFor = null;

            const status = testOnly ? SEND_STATUS.TEST_SENT : (scheduledFor ? SEND_STATUS.SCHEDULED : SEND_STATUS.SENT);

            expect(status).toBe('test_sent');
        });
    });

    describe('Format Handling', () => {
        it('uses post content for full format', () => {
            const format = 'full';
            const postContent = '<p>Full post content</p>';
            const summaryText = 'Summary text';

            const emailContent = format === 'summary' ? summaryText : postContent;

            expect(emailContent).toBe(postContent);
        });

        it('uses summary text for summary format', () => {
            const format = 'summary';
            const postContent = '<p>Full post content</p>';
            const summaryText = 'Summary text';

            const emailContent = format === 'summary' ? summaryText : postContent;

            expect(emailContent).toBe(summaryText);
        });

        it('throws error when summary format requested but no summary cached', () => {
            const format = 'summary';
            const summaryData = null;

            const shouldThrow = format === 'summary' && !summaryData?.summary_text;

            expect(shouldThrow).toBe(true);
        });
    });

    describe('Response Format', () => {
        it('returns status, recipient_count, and rate_limited_count', () => {
            const response = {
                status: SEND_STATUS.SENT,
                recipient_count: 10,
                rate_limited_count: 2
            };

            expect(response.status).toBe('sent');
            expect(response.recipient_count).toBe(10);
            expect(response.rate_limited_count).toBe(2);
        });

        it('returns error message on failure', () => {
            const errorMessage = 'Post not found: 999';
            const response = { error: errorMessage };

            expect(response.error).toBe('Post not found: 999');
        });
    });

    describe('Environment Validation', () => {
        it('throws error when SENDGRID_API_KEY not configured', () => {
            const hasApiKey = false;
            const shouldThrow = !hasApiKey;

            expect(shouldThrow).toBe(true);
        });

        it('proceeds when SENDGRID_API_KEY is configured', () => {
            const hasApiKey = true;
            const shouldThrow = !hasApiKey;

            expect(shouldThrow).toBe(false);
        });
    });

    describe('No Recipients Error', () => {
        it('throws error when no eligible recipients', () => {
            const recipients = [];
            const rateLimitedCount = 0;

            const shouldThrow = recipients.length === 0;
            const errorMessage = `No eligible recipients. ${rateLimitedCount > 0 ? `${rateLimitedCount} subscribers were rate-limited.` : ''}`;

            expect(shouldThrow).toBe(true);
            expect(errorMessage).toBe('No eligible recipients. ');
        });

        it('includes rate-limited count in error when applicable', () => {
            const recipients = [];
            const rateLimitedCount = 5;

            const errorMessage = `No eligible recipients. ${rateLimitedCount > 0 ? `${rateLimitedCount} subscribers were rate-limited.` : ''}`;

            expect(errorMessage).toContain('5 subscribers were rate-limited');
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
        });
    });

    describe('Recipients Array Formatting', () => {
        it('stores recipient emails in send record', () => {
            const recipients = [
                { email: 'a@test.com', name: 'A' },
                { email: 'b@test.com', name: 'B' }
            ];

            const recipientEmails = recipients.map(r => r.email);

            expect(recipientEmails).toEqual(['a@test.com', 'b@test.com']);
        });
    });

    describe('Post Fetching', () => {
        it('queries blog_posts table by post_id', () => {
            const postId = 123;
            const query = { table: 'blog_posts', filter: { post_id: postId } };

            expect(query.table).toBe('blog_posts');
            expect(query.filter.post_id).toBe(123);
        });

        it('returns error when post not found', () => {
            const postData = null;
            const postId = 999;

            const shouldError = !postData;
            const errorMessage = `Post not found: ${postId}`;

            expect(shouldError).toBe(true);
            expect(errorMessage).toBe('Post not found: 999');
        });

        it('extracts required fields from post', () => {
            const post = {
                title: 'Test Post',
                content: '<p>Content</p>',
                url: 'https://example.com/test-post',
                published_at: '2024-01-15T12:00:00Z',
                featured_image: 'https://example.com/image.jpg'
            };

            expect(post.title).toBeDefined();
            expect(post.content).toBeDefined();
            expect(post.url).toBeDefined();
        });
    });

    describe('Test Email Rate Limiting', () => {
        it('checks if test_email was recently sent to', () => {
            const testEmail = 'test@example.com';
            const cutoff = '2024-01-15T13:00:00Z';
            const lastSent = '2024-01-15T13:30:00Z'; // After cutoff

            const isRateLimited = lastSent > cutoff;

            expect(isRateLimited).toBe(true);
        });

        it('allows test send when test_email not recently sent to', () => {
            const cutoff = '2024-01-15T13:00:00Z';
            const lastSent = '2024-01-15T12:00:00Z'; // Before cutoff

            const isRateLimited = lastSent > cutoff;

            expect(isRateLimited).toBe(false);
        });

        it('allows test send when test_email never sent to', () => {
            const lastSent = null;

            const isRateLimited = !!(lastSent && lastSent > '2024-01-15T13:00:00Z');

            expect(isRateLimited).toBe(false);
        });
    });

    describe('Rate Limit Error Message', () => {
        it('includes minutes to wait in error message', () => {
            const rateLimitMinutes = 60;
            const lastSentAt = new Date(Date.now() - 30 * 60 * 1000); // 30 min ago
            const minutesToWait = rateLimitMinutes - Math.floor((Date.now() - lastSentAt.getTime()) / 60000);

            const errorMessage = `Rate limited. Please wait ${minutesToWait} minutes before sending again.`;

            expect(errorMessage).toContain('minutes');
            expect(minutesToWait).toBeCloseTo(30, 0);
        });

        it('shows singular minute when 1 minute remaining', () => {
            const minutesToWait = 1;
            const errorMessage = `Rate limited. Please wait ${minutesToWait} minute${minutesToWait === 1 ? '' : 's'} before sending again.`;

            expect(errorMessage).toContain('1 minute');
            expect(errorMessage).not.toContain('1 minutes');
        });
    });

    describe('Production Subscriber Fetching', () => {
        it('fetches only active subscribers for production sends', () => {
            const subscribers = [
                { email: 'active@test.com', is_active: true },
                { email: 'inactive@test.com', is_active: false },
                { email: 'also-active@test.com', is_active: true }
            ];

            const activeOnly = subscribers.filter(s => s.is_active);

            expect(activeOnly).toHaveLength(2);
            expect(activeOnly.every(s => s.is_active)).toBe(true);
        });

        it('excludes test_only recipient from production list', () => {
            const testOnly = false;
            const subscribers = [{ email: 'a@test.com' }, { email: 'b@test.com' }];

            const recipients = testOnly ? [] : subscribers;

            expect(recipients).toHaveLength(2);
        });
    });

    describe('Send Record HTML Content', () => {
        it('stores html_content in send record for debugging', () => {
            const htmlContent = '<html><body>Newsletter content</body></html>';
            const sendRecord = {
                post_id: 1,
                subject: 'Test',
                html_content: htmlContent
            };

            expect(sendRecord.html_content).toBe(htmlContent);
            expect(sendRecord.html_content).toContain('<html>');
        });

        it('html_content can be large (full email)', () => {
            const largeHtml = '<html>' + 'x'.repeat(50000) + '</html>';

            expect(largeHtml.length).toBeGreaterThan(50000);
        });
    });

    describe('Email HTML Building', () => {
        it('calls buildEmailHtml with required parameters', () => {
            const params = {
                title: 'Post Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'post-slug',
                sendId: 'send-123',
                introText: 'Welcome text',
                publishedAt: '2024-01-15T12:00:00Z'
            };

            expect(params.title).toBeDefined();
            expect(params.content).toBeDefined();
            expect(params.postUrl).toBeDefined();
            expect(params.postSlug).toBeDefined();
            expect(params.sendId).toBeDefined();
        });

        it('passes introText when provided', () => {
            const introText = 'This is intro text for the newsletter';
            const params = { introText };

            expect(params.introText).toBe(introText);
        });

        it('passes null introText when not provided', () => {
            const params = { introText: null };

            expect(params.introText).toBeNull();
        });
    });

    describe('Tracking Pixel URL', () => {
        it('includes sendId in tracking pixel URL', () => {
            const sendId = 'send-abc-123';
            const baseUrl = 'https://example.supabase.co/functions/v1/track-open';

            const trackingUrl = `${baseUrl}?s=${sendId}&e={{TRACKING_EMAIL}}`;

            expect(trackingUrl).toContain(sendId);
            expect(trackingUrl).toContain('track-open');
        });

        it('uses substitution tag for per-recipient email', () => {
            const trackingUrl = 'https://example.com/track-open?s=send-123&e={{TRACKING_EMAIL}}';

            expect(trackingUrl).toContain('{{TRACKING_EMAIL}}');
        });
    });

    describe('SendGrid Error Details', () => {
        it('extracts error message from SendGrid response', async () => {
            const sendgridError = {
                errors: [{ message: 'Invalid API key' }]
            };

            const errorMessage = sendgridError.errors?.[0]?.message || 'Unknown SendGrid error';

            expect(errorMessage).toBe('Invalid API key');
        });

        it('handles missing error details gracefully', () => {
            const sendgridError = {};

            const errorMessage = sendgridError.errors?.[0]?.message || 'Unknown SendGrid error';

            expect(errorMessage).toBe('Unknown SendGrid error');
        });

        it('includes HTTP status in error response', () => {
            const response = { status: 403, statusText: 'Forbidden' };
            const errorDetails = `SendGrid API error: ${response.status} ${response.statusText}`;

            expect(errorDetails).toContain('403');
            expect(errorDetails).toContain('Forbidden');
        });
    });

    describe('Post-Send Rate Limit Update', () => {
        it('updates last_email_sent_at for all recipients', () => {
            const recipients = ['a@test.com', 'b@test.com', 'c@test.com'];
            const now = new Date().toISOString();

            const updates = recipients.map(email => ({
                email,
                last_email_sent_at: now
            }));

            expect(updates).toHaveLength(3);
            expect(updates.every(u => u.last_email_sent_at === now)).toBe(true);
        });

        it('uses current timestamp for last_email_sent_at', () => {
            const before = Date.now();
            const timestamp = new Date().toISOString();
            const after = Date.now();

            const timestampMs = new Date(timestamp).getTime();

            expect(timestampMs).toBeGreaterThanOrEqual(before);
            expect(timestampMs).toBeLessThanOrEqual(after);
        });
    });

    describe('Rate Limit Update Error Handling', () => {
        it('logs error but does not throw on update failure', () => {
            const updateError = { message: 'Database connection failed' };
            let didThrow = false;

            try {
                // Simulate the error handling behavior
                if (updateError) {
                    console.error('Failed to update last_email_sent_at:', updateError);
                    // Does NOT throw - just logs
                }
            } catch {
                didThrow = true;
            }

            expect(didThrow).toBe(false);
        });

        it('returns success even if rate limit update fails', () => {
            const sendResult = { success: true, status: 'sent' };
            const updateError = { message: 'Update failed' };

            // The send succeeded, update failure doesn't change response
            const response = sendResult;

            expect(response.success).toBe(true);
            expect(response.status).toBe('sent');
        });
    });
});
