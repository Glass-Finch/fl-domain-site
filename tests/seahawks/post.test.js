/**
 * Tests for Individual Post Page Module
 *
 * Unit tests for URL parsing and DOM rendering logic.
 * Integration tests for loadPost() with real Supabase.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabase } from '../integration/setup.js';

// These values match the generated config from Supabase source of truth
// (Must stay in sync with Supabase app_settings.domain_routing_config)
const SEAHAWKS_PATH = '/seahawks/';
const SEAHAWKS_DOMAIN = 'fucktheseahawks.com';
const STYLIZED_DOMAIN = 'FuckTheSeahawks.com';

// Mock config structure that post.js and config.js need
const MOCK_CONFIG = {
    DOMAIN_ROUTING_CONFIG: {
        routes: {
            seahawks_blog: {
                path: SEAHAWKS_PATH
            }
        },
        domains: {
            seahawks: SEAHAWKS_DOMAIN
        },
        urls: {
            seahawks_blog: `https://${SEAHAWKS_DOMAIN}/`
        },
        stylized_domains: {
            [SEAHAWKS_DOMAIN]: STYLIZED_DOMAIN
        }
    }
};

// Mock the web-root config path that post.js uses
vi.mock('/config/domain-routing-config.js', () => MOCK_CONFIG);

// Mock the relative config path that seahawks/config.js uses
vi.mock('../../config/domain-routing-config.js', () => MOCK_CONFIG);

// Mock utils.js completely - provides all functions post.js needs
// This prevents browser-based Supabase init and provides pure function implementations
vi.mock('../../seahawks/utils.js', () => ({
    getSupabase: vi.fn(() => Promise.resolve(null)),
    formatDate: (dateString) => {
        const date = new Date(dateString);
        return {
            relative: '2 days ago',
            exact: date.toLocaleString('en-US', {
                weekday: 'long', year: 'numeric', month: 'long',
                day: 'numeric', hour: 'numeric', minute: '2-digit'
            })
        };
    },
    estimateReadTime: (content) => {
        const text = content.replace(/<[^>]*>/g, '');
        const words = text.split(/\s+/).length;
        const minutes = Math.ceil(words / 200);
        return `${minutes} min read`;
    },
    escapeHtml: (text) => {
        if (!text) {return '';}
        return text.replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }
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

// =============================================================================
// UNIT TESTS - Pure Functions (no Supabase needed)
// =============================================================================

describe('Post Page Module - Unit Tests', () => {
    beforeEach(() => {
        setupDOM();
        vi.resetModules();
        delete window.location;
        window.location = { pathname: `${SEAHAWKS_PATH}posts/test-slug` };
    });

    describe('getSlugFromPath', () => {
        it('extracts slug from valid path', async () => {
            window.location.pathname = `${SEAHAWKS_PATH}posts/my-test-slug`;

            const { getSlugFromPath } = await import('../../seahawks/posts/post.js');
            expect(getSlugFromPath()).toBe('my-test-slug');
        });

        it('returns null for invalid path', async () => {
            window.location.pathname = SEAHAWKS_PATH;

            const { getSlugFromPath } = await import('../../seahawks/posts/post.js');
            expect(getSlugFromPath()).toBe(null);
        });

        it('decodes URL-encoded slugs', async () => {
            window.location.pathname = `${SEAHAWKS_PATH}posts/hello%20world`;

            const { getSlugFromPath } = await import('../../seahawks/posts/post.js');
            expect(getSlugFromPath()).toBe('hello world');
        });
    });

    describe('renderPost', () => {
        it('sets page title with stylized domain from config', async () => {
            const { renderPost } = await import('../../seahawks/posts/post.js');

            renderPost({
                id: 1,
                title: 'Test Title',
                slug: 'test',
                content: '<p>Content</p>',
                published_at: '2025-12-08T00:00:00Z',
                visible: true
            });

            // Uses stylized domain from config (e.g., "FuckTheSeahawks.com")
            expect(document.title).toBe(`Test Title | ${STYLIZED_DOMAIN}`);
        });

        it('shows visibility notice for hidden posts', async () => {
            const { renderPost } = await import('../../seahawks/posts/post.js');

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

        it('renders post content with proper structure', async () => {
            const { renderPost } = await import('../../seahawks/posts/post.js');

            renderPost({
                id: 1,
                title: 'Test Post',
                slug: 'test-post',
                content: '<p>This is the post content.</p>',
                published_at: '2025-12-08T00:00:00Z',
                visible: true
            });

            const container = document.getElementById('post-container');
            expect(container.innerHTML).toContain('Test Post');
            expect(container.innerHTML).toContain('post-header');
            expect(container.innerHTML).toContain('post-full-content');
        });

        it('renders featured image when present', async () => {
            const { renderPost } = await import('../../seahawks/posts/post.js');

            renderPost({
                id: 1,
                title: 'Post With Image',
                slug: 'image-post',
                content: '<p>Content</p>',
                published_at: '2025-12-08T00:00:00Z',
                visible: true,
                featured_media: {
                    url: 'https://example.com/image.jpg',
                    caption: 'Test caption'
                }
            });

            const container = document.getElementById('post-container');
            expect(container.innerHTML).toContain('post-featured-image');
            expect(container.innerHTML).toContain('https://example.com/image.jpg');
            expect(container.innerHTML).toContain('Test caption');
        });
    });
});

// =============================================================================
// INTEGRATION TESTS - Real Supabase Queries
// =============================================================================

describe('Post Page Module - Integration Tests', () => {
    describe('loadPost database query', () => {
        it('queries seahawks_posts table by slug', async () => {
            // Query the database directly using real Supabase client
            // This tests the same query pattern that loadPost() uses
            const { data: posts, error } = await supabase
                .from('seahawks_posts')
                .select('*')
                .limit(1);

            expect(error).toBeNull();
            expect(posts).toBeDefined();

            // If we have posts, verify the expected columns exist
            if (posts && posts.length > 0) {
                const post = posts[0];
                expect(post).toHaveProperty('id');
                expect(post).toHaveProperty('title');
                expect(post).toHaveProperty('slug');
                expect(post).toHaveProperty('content');
                expect(post).toHaveProperty('visible');
            }
        });

        it('finds post by exact slug match', async () => {
            // First get any existing post to use its slug
            const { data: posts } = await supabase
                .from('seahawks_posts')
                .select('slug')
                .eq('visible', true)
                .limit(1);

            if (posts && posts.length > 0) {
                const testSlug = posts[0].slug;

                // Query by slug (same as loadPost does)
                const { data, error } = await supabase
                    .from('seahawks_posts')
                    .select('*')
                    .eq('slug', testSlug)
                    .single();

                expect(error).toBeNull();
                expect(data).toBeDefined();
                expect(data.slug).toBe(testSlug);
            }
        });

        it('returns null for non-existent slug', async () => {
            const { data, error } = await supabase
                .from('seahawks_posts')
                .select('*')
                .eq('slug', 'definitely-not-a-real-slug-12345')
                .single();

            // Supabase returns error when single() finds no rows
            expect(error).toBeDefined();
            expect(data).toBeNull();
        });
    });
});
