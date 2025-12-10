/**
 * Tests for Individual Post Page Module (updates/posts/post.js)
 *
 * Tests URL parsing and DOM rendering logic.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock config
vi.mock('../../updates/config.js', () => ({
    BLOG_CONFIG: {
        supabase: { url: 'https://test.supabase.co', anonKey: 'test-key' }
    }
}));

// Mock utils
vi.mock('../../updates/utils.js', () => ({
    getSupabase: vi.fn(() => Promise.resolve(null)),
    formatDate: vi.fn(() => ({ relative: '2 days ago', exact: 'December 8, 2025' })),
    estimateReadTime: vi.fn(() => '3 min read'),
    escapeHtml: vi.fn((text) => text || '')
}));

// Setup DOM
function setupDOM() {
    document.body.innerHTML = `
        <article id="post-container" class="single-post">
            <div class="loading-placeholder">Loading...</div>
        </article>
        <div id="visibility-notice" class="visibility-notice hidden">
            <span>Preview Only</span>
        </div>
    `;
}

describe('Post Page Module', () => {
    beforeEach(() => {
        setupDOM();
        vi.resetModules();
        delete window.location;
        window.location = { pathname: '/updates/posts/test-slug' };
    });

    describe('getSlugFromPath', () => {
        it('extracts slug from valid path', async () => {
            window.location.pathname = '/updates/posts/my-test-slug';

            const { getSlugFromPath } = await import('../../updates/posts/post.js');
            expect(getSlugFromPath()).toBe('my-test-slug');
        });

        it('returns null for invalid path', async () => {
            window.location.pathname = '/updates/';

            const { getSlugFromPath } = await import('../../updates/posts/post.js');
            expect(getSlugFromPath()).toBe(null);
        });

        it('decodes URL-encoded slugs', async () => {
            window.location.pathname = '/updates/posts/hello%20world';

            const { getSlugFromPath } = await import('../../updates/posts/post.js');
            expect(getSlugFromPath()).toBe('hello world');
        });
    });

    describe('renderPost', () => {
        it('sets page title', async () => {
            const { renderPost } = await import('../../updates/posts/post.js');

            renderPost({
                id: 1,
                title: 'Test Title',
                slug: 'test',
                content: '<p>Content</p>',
                published_at: '2025-12-08T00:00:00Z',
                visible: true
            });

            expect(document.title).toBe('Test Title | FuckTheSeahawks.com');
        });

        it('shows visibility notice for hidden posts', async () => {
            const { renderPost } = await import('../../updates/posts/post.js');

            renderPost({
                id: 1,
                title: 'Hidden Post',
                slug: 'hidden',
                content: '<p>Content</p>',
                published_at: null,
                visible: false
            });

            const notice = document.getElementById('visibility-notice');
            expect(notice.classList.contains('hidden')).toBe(false);
        });
    });
});
