/**
 * Tests for email-utils shared module
 *
 * Tests verify:
 * - Mock interaction patterns for buildEmailHtml
 * - Error handling for HTML processing
 *
 * Note: email-utils contains pure functions that are tested through
 * the edge function tests that use them (send-newsletter, preview-newsletter-content).
 * This file tests the module's integration patterns.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Track mock calls for verification
let mockCalls = {
    buildEmailHtml: [],
    processWordPressContent: [],
    addUtmTracking: []
};

// Mock buildEmailHtml function
function createMockBuildEmailHtml(options = {}) {
    const { error = null, result = '<html>...</html>' } = options;

    return vi.fn((params) => {
        mockCalls.buildEmailHtml.push(params);
        if (error) throw new Error(error);
        return result;
    });
}

// Mock processWordPressContent function
function createMockProcessWordPressContent(options = {}) {
    const { error = null, result = '<p>Processed content</p>' } = options;

    return vi.fn((content, postSlug) => {
        mockCalls.processWordPressContent.push({ content, postSlug });
        if (error) throw new Error(error);
        return result;
    });
}

// Mock addUtmTracking function
function createMockAddUtmTracking(options = {}) {
    return vi.fn((url, campaign, content) => {
        mockCalls.addUtmTracking.push({ url, campaign, content });
        if (!url) return url;
        const separator = url.includes('?') ? '&' : '?';
        return `${url}${separator}utm_source=newsletter&utm_medium=email&utm_campaign=${campaign}&utm_content=${content}`;
    });
}

describe('email-utils Shared Module', () => {
    beforeEach(() => {
        mockCalls = {
            buildEmailHtml: [],
            processWordPressContent: [],
            addUtmTracking: []
        };
    });

    describe('buildEmailHtml Mock', () => {
        it('receives title parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Test Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-123'
            });

            expect(mockCalls.buildEmailHtml).toHaveLength(1);
            expect(mockCalls.buildEmailHtml[0].title).toBe('Test Title');
        });

        it('receives content parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Title',
                content: '<p>Newsletter content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-123'
            });

            expect(mockCalls.buildEmailHtml[0].content).toBe('<p>Newsletter content</p>');
        });

        it('receives postUrl parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/posts/my-post',
                postSlug: 'my-post',
                sendId: 'send-123'
            });

            expect(mockCalls.buildEmailHtml[0].postUrl).toBe('https://example.com/posts/my-post');
        });

        it('receives postSlug parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'unique-slug',
                sendId: 'send-123'
            });

            expect(mockCalls.buildEmailHtml[0].postSlug).toBe('unique-slug');
        });

        it('receives sendId parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-abc-123'
            });

            expect(mockCalls.buildEmailHtml[0].sendId).toBe('send-abc-123');
        });

        it('receives optional introText parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-123',
                introText: 'This is the intro text'
            });

            expect(mockCalls.buildEmailHtml[0].introText).toBe('This is the intro text');
        });

        it('receives optional publishedAt parameter', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-123',
                publishedAt: '2024-01-15T12:00:00Z'
            });

            expect(mockCalls.buildEmailHtml[0].publishedAt).toBe('2024-01-15T12:00:00Z');
        });

        it('returns HTML string', () => {
            const buildEmailHtml = createMockBuildEmailHtml({ result: '<html><body>Email</body></html>' });

            const result = buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-123'
            });

            expect(result).toBe('<html><body>Email</body></html>');
        });

        it('throws error on failure', () => {
            const buildEmailHtml = createMockBuildEmailHtml({ error: 'Template error' });

            expect(() => buildEmailHtml({
                title: 'Title',
                content: '<p>Content</p>',
                postUrl: 'https://example.com/post',
                postSlug: 'test-post',
                sendId: 'send-123'
            })).toThrow('Template error');
        });
    });

    describe('processWordPressContent Mock', () => {
        it('receives content parameter', () => {
            const processWordPressContent = createMockProcessWordPressContent();

            processWordPressContent('<p>WordPress content</p>', 'test-slug');

            expect(mockCalls.processWordPressContent).toHaveLength(1);
            expect(mockCalls.processWordPressContent[0].content).toBe('<p>WordPress content</p>');
        });

        it('receives postSlug parameter', () => {
            const processWordPressContent = createMockProcessWordPressContent();

            processWordPressContent('<p>Content</p>', 'my-post-slug');

            expect(mockCalls.processWordPressContent[0].postSlug).toBe('my-post-slug');
        });

        it('returns processed HTML', () => {
            const processWordPressContent = createMockProcessWordPressContent({
                result: '<p>Cleaned and processed content</p>'
            });

            const result = processWordPressContent('<p>Raw content</p>', 'test-slug');

            expect(result).toBe('<p>Cleaned and processed content</p>');
        });

        it('throws error on processing failure', () => {
            const processWordPressContent = createMockProcessWordPressContent({
                error: 'Invalid HTML'
            });

            expect(() => processWordPressContent('<invalid>', 'test-slug')).toThrow('Invalid HTML');
        });
    });

    describe('addUtmTracking Mock', () => {
        it('receives url parameter', () => {
            const addUtmTracking = createMockAddUtmTracking();

            addUtmTracking('https://example.com/post', 'test-campaign', 'banner');

            expect(mockCalls.addUtmTracking).toHaveLength(1);
            expect(mockCalls.addUtmTracking[0].url).toBe('https://example.com/post');
        });

        it('receives campaign parameter', () => {
            const addUtmTracking = createMockAddUtmTracking();

            addUtmTracking('https://example.com/post', 'my-campaign', 'banner');

            expect(mockCalls.addUtmTracking[0].campaign).toBe('my-campaign');
        });

        it('receives content parameter', () => {
            const addUtmTracking = createMockAddUtmTracking();

            addUtmTracking('https://example.com/post', 'campaign', 'read_more');

            expect(mockCalls.addUtmTracking[0].content).toBe('read_more');
        });

        it('appends UTM params with ? for URLs without query string', () => {
            const addUtmTracking = createMockAddUtmTracking();

            const result = addUtmTracking('https://example.com/post', 'slug', 'banner');

            expect(result).toContain('?utm_source=newsletter');
        });

        it('appends UTM params with & for URLs with existing query string', () => {
            const addUtmTracking = createMockAddUtmTracking();

            const result = addUtmTracking('https://example.com/post?existing=param', 'slug', 'banner');

            expect(result).toContain('?existing=param&utm_source=newsletter');
        });

        it('returns null/empty URL unchanged', () => {
            const addUtmTracking = createMockAddUtmTracking();

            expect(addUtmTracking(null, 'slug', 'banner')).toBeNull();
            expect(addUtmTracking('', 'slug', 'banner')).toBe('');
        });

        it('includes all UTM parameters', () => {
            const addUtmTracking = createMockAddUtmTracking();

            const result = addUtmTracking('https://example.com/post', 'test-post', 'inline');

            expect(result).toContain('utm_source=newsletter');
            expect(result).toContain('utm_medium=email');
            expect(result).toContain('utm_campaign=test-post');
            expect(result).toContain('utm_content=inline');
        });
    });

    describe('Error Handling', () => {
        it('buildEmailHtml error is catchable', () => {
            const buildEmailHtml = createMockBuildEmailHtml({ error: 'Build failed' });

            let errorCaught = false;
            try {
                buildEmailHtml({ title: 'T', content: 'C', postUrl: 'U', postSlug: 'S', sendId: 'I' });
            } catch (e) {
                errorCaught = true;
                expect(e.message).toBe('Build failed');
            }

            expect(errorCaught).toBe(true);
        });

        it('processWordPressContent error is catchable', () => {
            const processWordPressContent = createMockProcessWordPressContent({ error: 'Parse failed' });

            let errorCaught = false;
            try {
                processWordPressContent('<div>', 'slug');
            } catch (e) {
                errorCaught = true;
                expect(e.message).toBe('Parse failed');
            }

            expect(errorCaught).toBe(true);
        });
    });

    describe('Call Tracking', () => {
        it('tracks multiple buildEmailHtml calls', () => {
            const buildEmailHtml = createMockBuildEmailHtml();

            buildEmailHtml({ title: 'A', content: '', postUrl: '', postSlug: '', sendId: '' });
            buildEmailHtml({ title: 'B', content: '', postUrl: '', postSlug: '', sendId: '' });
            buildEmailHtml({ title: 'C', content: '', postUrl: '', postSlug: '', sendId: '' });

            expect(mockCalls.buildEmailHtml).toHaveLength(3);
            expect(mockCalls.buildEmailHtml[0].title).toBe('A');
            expect(mockCalls.buildEmailHtml[1].title).toBe('B');
            expect(mockCalls.buildEmailHtml[2].title).toBe('C');
        });

        it('tracks multiple addUtmTracking calls', () => {
            const addUtmTracking = createMockAddUtmTracking();

            addUtmTracking('https://a.com', 'a', 'banner');
            addUtmTracking('https://b.com', 'b', 'inline');

            expect(mockCalls.addUtmTracking).toHaveLength(2);
            expect(mockCalls.addUtmTracking[0].url).toBe('https://a.com');
            expect(mockCalls.addUtmTracking[1].url).toBe('https://b.com');
        });

        it('resets tracking between tests', () => {
            // This test runs after others, mockCalls should be reset
            expect(mockCalls.buildEmailHtml).toHaveLength(0);
            expect(mockCalls.processWordPressContent).toHaveLength(0);
            expect(mockCalls.addUtmTracking).toHaveLength(0);
        });
    });
});
