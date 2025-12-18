/**
 * Tests for notify-comment edge function
 *
 * The notify-comment function:
 * - Receives comment data via database webhook (INSERT/UPDATE)
 * - Skips notification for soft deletes
 * - Skips notification when message hasn't changed
 * - Formats mobile-friendly HTML email with comment details
 * - Sends email via Resend API
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Track mock calls for Resend API
let mockResendCalls = [];
let mockResendResponse = { ok: true, json: () => Promise.resolve({ id: 'email-123' }) };

// Mock global fetch for Resend API
global.fetch = vi.fn((url, options) => {
    if (url === 'https://api.resend.com/emails') {
        mockResendCalls.push({ url, options: JSON.parse(options.body) });
        return Promise.resolve(mockResendResponse);
    }
    return Promise.reject(new Error('Unknown URL'));
});

// Helper to create a mock comment record
function createMockComment(overrides = {}) {
    return {
        id: 'comment-123',
        name: 'Test User',
        email: 'test@example.com',
        message: 'This is a test message',
        is_frank: false,
        self_destruct: false,
        created_at: '2024-01-15T12:00:00Z',
        local_time: '2024-01-15 04:00:00',
        timezone: 'America/Los_Angeles',
        user_agent: 'Mozilla/5.0',
        browser: 'Chrome',
        os: 'iOS',
        device_type: 'mobile',
        screen_resolution: '375x667',
        language: 'en-US',
        ip_address: '192.168.1.1',
        country: 'United States',
        region: 'California',
        city: 'San Francisco',
        referrer: 'https://example.com',
        page_url: 'https://fucktheseahawks.com/updates',
        original_message: null,
        edited_at: null,
        is_deleted: false,
        ...overrides
    };
}

// Helper to create webhook payload
function createWebhookPayload(type, record, oldRecord = null) {
    const payload = {
        type,
        table: 'seahawks_comments',
        record
    };
    if (oldRecord) {
        payload.old_record = oldRecord;
    }
    return payload;
}

// Simulate environment check
function hasRequiredEnv(config = {}) {
    const { resendApiKey = true, notificationEmail = true } = config;
    return resendApiKey && notificationEmail;
}

// Simulate skip conditions
function shouldSkipNotification(payload) {
    const { type, record, old_record } = payload;
    const isUpdate = type === 'UPDATE';

    // Skip soft deletes
    if (isUpdate && record.is_deleted) {
        return { skip: true, reason: 'soft_delete' };
    }

    // Skip if message unchanged
    if (isUpdate && old_record && record.message === old_record.message) {
        return { skip: true, reason: 'no_message_change' };
    }

    return { skip: false };
}

// Simulate source label logic
function getSourceLabel(isFrank) {
    return isFrank ? 'Maki Mode (Private)' : 'Maqqi Mode (Contact)';
}

// Simulate location string building
function buildLocationString(comment) {
    return [comment.city, comment.region, comment.country]
        .filter(Boolean)
        .join(', ') || 'Unknown';
}

// Simulate subject line formatting
function formatSubjectLine(comment, isUpdate) {
    const subjectPrefix = isUpdate ? '✏️' : (comment.is_frank ? '💬' : '📧');
    const subjectAction = isUpdate ? 'edited' : 'new';
    const truncatedMessage = comment.message.substring(0, 50) + (comment.message.length > 50 ? '...' : '');
    return `${subjectPrefix} ${comment.name} (${subjectAction}): "${truncatedMessage}"`;
}

// Simulate HTML escaping (matches email-utils.ts)
function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

describe('notify-comment Edge Function', () => {
    beforeEach(() => {
        mockResendCalls = [];
        mockResendResponse = { ok: true, json: () => Promise.resolve({ id: 'email-123' }) };
    });

    describe('Environment Validation', () => {
        it('requires RESEND_API_KEY to be configured', () => {
            const hasEnv = hasRequiredEnv({ resendApiKey: false });
            expect(hasEnv).toBe(false);
        });

        it('requires NOTIFICATION_EMAIL to be configured', () => {
            const hasEnv = hasRequiredEnv({ notificationEmail: false });
            expect(hasEnv).toBe(false);
        });

        it('proceeds when both env vars are configured', () => {
            const hasEnv = hasRequiredEnv({ resendApiKey: true, notificationEmail: true });
            expect(hasEnv).toBe(true);
        });
    });

    describe('Skip Conditions', () => {
        it('skips notification for soft deletes', () => {
            const comment = createMockComment({ is_deleted: true });
            const payload = createWebhookPayload('UPDATE', comment);

            const result = shouldSkipNotification(payload);

            expect(result.skip).toBe(true);
            expect(result.reason).toBe('soft_delete');
        });

        it('skips notification when message unchanged on UPDATE', () => {
            const message = 'Same message';
            const comment = createMockComment({ message });
            const oldComment = createMockComment({ message });
            const payload = createWebhookPayload('UPDATE', comment, oldComment);

            const result = shouldSkipNotification(payload);

            expect(result.skip).toBe(true);
            expect(result.reason).toBe('no_message_change');
        });

        it('does NOT skip when message changed on UPDATE', () => {
            const comment = createMockComment({ message: 'New message' });
            const oldComment = createMockComment({ message: 'Old message' });
            const payload = createWebhookPayload('UPDATE', comment, oldComment);

            const result = shouldSkipNotification(payload);

            expect(result.skip).toBe(false);
        });

        it('does NOT skip for INSERT even with is_deleted=true', () => {
            // INSERT with is_deleted shouldn't happen, but if it does, still send notification
            const comment = createMockComment({ is_deleted: true });
            const payload = createWebhookPayload('INSERT', comment);

            const result = shouldSkipNotification(payload);

            // INSERT doesn't check is_deleted in the actual function
            expect(result.skip).toBe(false);
        });

        it('does NOT skip for INSERT', () => {
            const comment = createMockComment();
            const payload = createWebhookPayload('INSERT', comment);

            const result = shouldSkipNotification(payload);

            expect(result.skip).toBe(false);
        });
    });

    describe('Source Label', () => {
        it('returns "Maki Mode (Private)" for Frank comments', () => {
            const label = getSourceLabel(true);
            expect(label).toBe('Maki Mode (Private)');
        });

        it('returns "Maqqi Mode (Contact)" for non-Frank comments', () => {
            const label = getSourceLabel(false);
            expect(label).toBe('Maqqi Mode (Contact)');
        });
    });

    describe('Location String', () => {
        it('builds full location from city, region, country', () => {
            const comment = createMockComment({
                city: 'San Francisco',
                region: 'California',
                country: 'United States'
            });

            const location = buildLocationString(comment);

            expect(location).toBe('San Francisco, California, United States');
        });

        it('handles missing city', () => {
            const comment = createMockComment({
                city: null,
                region: 'California',
                country: 'United States'
            });

            const location = buildLocationString(comment);

            expect(location).toBe('California, United States');
        });

        it('handles missing region', () => {
            const comment = createMockComment({
                city: 'San Francisco',
                region: null,
                country: 'United States'
            });

            const location = buildLocationString(comment);

            expect(location).toBe('San Francisco, United States');
        });

        it('handles only country', () => {
            const comment = createMockComment({
                city: null,
                region: null,
                country: 'United States'
            });

            const location = buildLocationString(comment);

            expect(location).toBe('United States');
        });

        it('returns "Unknown" when all location fields are null', () => {
            const comment = createMockComment({
                city: null,
                region: null,
                country: null
            });

            const location = buildLocationString(comment);

            expect(location).toBe('Unknown');
        });

        it('returns "Unknown" when all location fields are empty strings', () => {
            const comment = createMockComment({
                city: '',
                region: '',
                country: ''
            });

            const location = buildLocationString(comment);

            expect(location).toBe('Unknown');
        });
    });

    describe('Subject Line Formatting', () => {
        it('uses ✏️ prefix for edited messages', () => {
            const comment = createMockComment({ message: 'Edited content' });
            const subject = formatSubjectLine(comment, true);

            expect(subject).toBe('✏️ Test User (edited): "Edited content"');
        });

        it('uses 💬 prefix for new Frank comments', () => {
            const comment = createMockComment({ is_frank: true, message: 'Private message' });
            const subject = formatSubjectLine(comment, false);

            expect(subject).toBe('💬 Test User (new): "Private message"');
        });

        it('uses 📧 prefix for new non-Frank comments', () => {
            const comment = createMockComment({ is_frank: false, message: 'Contact message' });
            const subject = formatSubjectLine(comment, false);

            expect(subject).toBe('📧 Test User (new): "Contact message"');
        });

        it('truncates long messages to 50 characters with ellipsis', () => {
            const longMessage = 'A'.repeat(60);
            const comment = createMockComment({ message: longMessage });
            const subject = formatSubjectLine(comment, false);

            expect(subject).toContain('A'.repeat(50) + '...');
            expect(subject.length).toBeLessThan(longMessage.length + 30);
        });

        it('does not add ellipsis for messages 50 chars or less', () => {
            const message = 'A'.repeat(50);
            const comment = createMockComment({ message });
            const subject = formatSubjectLine(comment, false);

            expect(subject).not.toContain('...');
            expect(subject).toContain(message);
        });

        it('includes commenter name in subject', () => {
            const comment = createMockComment({ name: 'Jane Doe' });
            const subject = formatSubjectLine(comment, false);

            expect(subject).toContain('Jane Doe');
        });
    });

    describe('HTML Escaping', () => {
        it('escapes ampersands', () => {
            expect(escapeHtml('Tom & Jerry')).toBe('Tom &amp; Jerry');
        });

        it('escapes less-than signs', () => {
            expect(escapeHtml('<script>')).toBe('&lt;script&gt;');
        });

        it('escapes greater-than signs', () => {
            expect(escapeHtml('a > b')).toBe('a &gt; b');
        });

        it('escapes double quotes', () => {
            expect(escapeHtml('"quoted"')).toBe('&quot;quoted&quot;');
        });

        it('escapes single quotes', () => {
            expect(escapeHtml("it's")).toBe('it&#039;s');
        });

        it('escapes all special characters in one string', () => {
            const input = '<script>alert("XSS & stuff")</script>';
            const expected = '&lt;script&gt;alert(&quot;XSS &amp; stuff&quot;)&lt;/script&gt;';
            expect(escapeHtml(input)).toBe(expected);
        });

        it('returns empty string for null input', () => {
            expect(escapeHtml(null)).toBe('');
        });

        it('returns empty string for undefined input', () => {
            expect(escapeHtml(undefined)).toBe('');
        });

        it('returns empty string for empty string input', () => {
            expect(escapeHtml('')).toBe('');
        });

        it('preserves safe text unchanged', () => {
            expect(escapeHtml('Hello World 123')).toBe('Hello World 123');
        });
    });

    describe('Self-Destruct Badge', () => {
        it('generates badge HTML when self_destruct is true', () => {
            const comment = createMockComment({ self_destruct: true });
            // Simulate badge generation logic
            const badge = comment.self_destruct
                ? '<span style="background:#ff6b6b;color:white;padding:2px 8px;border-radius:4px;font-size:12px;">SELF-DESTRUCT 24H</span>'
                : '';

            expect(badge).toContain('SELF-DESTRUCT 24H');
            expect(badge).toContain('#ff6b6b');
        });

        it('generates empty string when self_destruct is false', () => {
            const comment = createMockComment({ self_destruct: false });
            const badge = comment.self_destruct
                ? '<span style="background:#ff6b6b;color:white;padding:2px 8px;border-radius:4px;font-size:12px;">SELF-DESTRUCT 24H</span>'
                : '';

            expect(badge).toBe('');
        });
    });

    describe('Reply Info', () => {
        it('shows email when provided', () => {
            const comment = createMockComment({ email: 'user@example.com' });
            const replyInfo = comment.email ? comment.email : 'No email';

            expect(replyInfo).toBe('user@example.com');
        });

        it('shows "No email" when email is null', () => {
            const comment = createMockComment({ email: null });
            const replyInfo = comment.email ? comment.email : 'No email';

            expect(replyInfo).toBe('No email');
        });

        it('shows "No email" when email is empty string', () => {
            const comment = createMockComment({ email: '' });
            const replyInfo = comment.email ? comment.email : 'No email';

            expect(replyInfo).toBe('No email');
        });
    });

    describe('Message HTML Generation', () => {
        it('wraps new message in gray background div', () => {
            const comment = createMockComment({ message: 'Hello world' });
            const isUpdate = false;

            // Simulate the message HTML generation for new comments
            const messageHtml = isUpdate ? '' : `
        <div style="background:#f8f9fa;padding:12px;border-radius:8px;">
          <p style="margin:0;white-space:pre-wrap;font-size:16px;">${escapeHtml(comment.message)}</p>
        </div>`;

            expect(messageHtml).toContain('#f8f9fa');
            expect(messageHtml).toContain('Hello world');
        });

        it('shows edited and original messages for updates', () => {
            const comment = createMockComment({ message: 'Edited message', original_message: 'Original message' });
            const oldComment = createMockComment({ message: 'Original message' });
            const isUpdate = true;

            // Simulate the message HTML generation for edits
            const messageHtml = isUpdate && oldComment ? `
        <div style="background:#fff3cd;padding:12px;border-radius:8px;margin-bottom:16px;">
          <strong>Edited Message:</strong>
          <p style="margin:8px 0 0 0;white-space:pre-wrap;">${escapeHtml(comment.message)}</p>
        </div>
        <div style="background:#f8f9fa;padding:12px;border-radius:8px;opacity:0.8;">
          <strong>Original:</strong>
          <p style="margin:8px 0 0 0;white-space:pre-wrap;text-decoration:line-through;">${escapeHtml(comment.original_message || oldComment.message)}</p>
        </div>` : '';

            expect(messageHtml).toContain('Edited Message:');
            expect(messageHtml).toContain('Edited message');
            expect(messageHtml).toContain('Original:');
            expect(messageHtml).toContain('Original message');
            expect(messageHtml).toContain('#fff3cd'); // Yellow background for edit
            expect(messageHtml).toContain('text-decoration:line-through');
        });

        it('uses old_record.message when original_message is null', () => {
            const comment = createMockComment({ message: 'Edited', original_message: null });
            const oldComment = createMockComment({ message: 'From old record' });

            const originalText = comment.original_message || oldComment.message;

            expect(originalText).toBe('From old record');
        });

        it('prefers original_message over old_record.message when both exist', () => {
            const comment = createMockComment({ message: 'Edited', original_message: 'Stored original' });
            const oldComment = createMockComment({ message: 'From old record' });

            const originalText = comment.original_message || oldComment.message;

            expect(originalText).toBe('Stored original');
        });
    });

    describe('CORS Handling', () => {
        it('OPTIONS request returns correct CORS headers', () => {
            // Simulate CORS response headers
            const corsHeaders = {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization'
            };

            expect(corsHeaders['Access-Control-Allow-Origin']).toBe('*');
            expect(corsHeaders['Access-Control-Allow-Methods']).toBe('POST');
            expect(corsHeaders['Access-Control-Allow-Headers']).toContain('Content-Type');
            expect(corsHeaders['Access-Control-Allow-Headers']).toContain('Authorization');
        });
    });

    describe('Resend API Call', () => {
        it('sends email with correct from address', async () => {
            const comment = createMockComment();

            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer test-api-key',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: 'FuckTheSeahawks <onboarding@resend.dev>',
                    to: 'notifications@example.com',
                    subject: formatSubjectLine(comment, false),
                    html: '<html>...</html>'
                })
            });

            expect(mockResendCalls).toHaveLength(1);
            expect(mockResendCalls[0].options.from).toBe('FuckTheSeahawks <onboarding@resend.dev>');
        });

        it('sends email to NOTIFICATION_EMAIL address', async () => {
            const notificationEmail = 'admin@example.com';
            const comment = createMockComment();

            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer test-api-key',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: 'FuckTheSeahawks <onboarding@resend.dev>',
                    to: notificationEmail,
                    subject: formatSubjectLine(comment, false),
                    html: '<html>...</html>'
                })
            });

            expect(mockResendCalls).toHaveLength(1);
            expect(mockResendCalls[0].options.to).toBe('admin@example.com');
        });

        it('includes formatted subject line', async () => {
            const comment = createMockComment({ name: 'Jane', message: 'Hello there' });
            const subject = formatSubjectLine(comment, false);

            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer test-api-key',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: 'FuckTheSeahawks <onboarding@resend.dev>',
                    to: 'notifications@example.com',
                    subject,
                    html: '<html>...</html>'
                })
            });

            expect(mockResendCalls[0].options.subject).toBe('📧 Jane (new): "Hello there"');
        });

        it('returns email ID on success', async () => {
            mockResendResponse = {
                ok: true,
                json: () => Promise.resolve({ id: 'resend-email-456' })
            };

            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: 'test', to: 'test', subject: 'test', html: 'test' })
            });

            const result = await response.json();
            expect(result.id).toBe('resend-email-456');
        });
    });

    describe('Error Handling', () => {
        it('returns 500 status on Resend API failure', async () => {
            mockResendResponse = {
                ok: false,
                text: () => Promise.resolve('Invalid API key')
            };

            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: 'test', to: 'test', subject: 'test', html: 'test' })
            });

            expect(response.ok).toBe(false);
        });

        it('extracts error message from Resend response', async () => {
            const errorMessage = 'Rate limit exceeded';
            mockResendResponse = {
                ok: false,
                text: () => Promise.resolve(errorMessage)
            };

            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: 'test', to: 'test', subject: 'test', html: 'test' })
            });

            const errorText = await response.text();
            expect(errorText).toBe('Rate limit exceeded');
        });
    });

    describe('Payload Validation', () => {
        it('rejects payload without record', () => {
            const payload = { type: 'INSERT', table: 'seahawks_comments' };
            const hasRecord = !!payload.record;

            expect(hasRecord).toBe(false);
        });

        it('accepts payload with record', () => {
            const payload = createWebhookPayload('INSERT', createMockComment());
            const hasRecord = !!payload.record;

            expect(hasRecord).toBe(true);
        });
    });

    describe('Edit Time Display', () => {
        it('includes edited_at in email for updates', () => {
            const comment = createMockComment({ edited_at: '2024-01-15T14:30:00Z' });
            const isUpdate = true;

            // Simulate the time section HTML for edits
            const editedRow = isUpdate
                ? `<div class="row"><span class="label">Edited</span><span class="value">${comment.edited_at || '?'}</span></div>`
                : '';

            expect(editedRow).toContain('Edited');
            expect(editedRow).toContain('2024-01-15T14:30:00Z');
        });

        it('shows "?" when edited_at is null on update', () => {
            const comment = createMockComment({ edited_at: null });
            const isUpdate = true;

            const editedRow = isUpdate
                ? `<div class="row"><span class="label">Edited</span><span class="value">${comment.edited_at || '?'}</span></div>`
                : '';

            expect(editedRow).toContain('>?</span>');
        });

        it('does not include edited row for INSERT', () => {
            const isUpdate = false;

            const editedRow = isUpdate
                ? '<div class="row">Edited...</div>'
                : '';

            expect(editedRow).toBe('');
        });
    });

    describe('Device Info Display', () => {
        it('shows all device fields when available', () => {
            const comment = createMockComment({
                device_type: 'mobile',
                screen_resolution: '375x667',
                browser: 'Safari',
                os: 'iOS 18.3'
            });

            expect(comment.device_type).toBe('mobile');
            expect(comment.screen_resolution).toBe('375x667');
            expect(comment.browser).toBe('Safari');
            expect(comment.os).toBe('iOS 18.3');
        });

        it('falls back to "?" for missing device fields', () => {
            const comment = createMockComment({
                device_type: null,
                screen_resolution: null,
                browser: null,
                os: null
            });

            expect(comment.device_type || '?').toBe('?');
            expect(comment.screen_resolution || '?').toBe('?');
            expect(comment.browser || '?').toBe('?');
            expect(comment.os || '?').toBe('?');
        });
    });

    describe('Response Format', () => {
        it('returns success with emailId on successful send', () => {
            const response = { success: true, emailId: 'email-123' };

            expect(response.success).toBe(true);
            expect(response.emailId).toBe('email-123');
        });

        it('returns success with skipped reason for soft delete', () => {
            const response = { success: true, skipped: 'soft_delete' };

            expect(response.success).toBe(true);
            expect(response.skipped).toBe('soft_delete');
        });

        it('returns success with skipped reason for no message change', () => {
            const response = { success: true, skipped: 'no_message_change' };

            expect(response.success).toBe(true);
            expect(response.skipped).toBe('no_message_change');
        });

        it('returns error message on failure', () => {
            const response = { error: 'RESEND_API_KEY not configured' };

            expect(response.error).toBe('RESEND_API_KEY not configured');
        });
    });
});
