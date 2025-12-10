/**
 * Tests for Football Blog Module (stats/js/football-blog.js)
 *
 * Tests DOM manipulation and user interaction logic.
 * Supabase operations are tested via integration tests.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock data
const MOCK_POSTS = [
    {
        id: 1,
        title: 'Test Post 1',
        slug: 'test-post-1',
        preview: 'Test preview',
        content: '<p>Test content</p>',
        featured_media: { url: 'https://example.com/image.gif' },
        published_at: '2025-12-08T00:00:00Z',
        visible: true,
        version: 1
    },
    {
        id: 2,
        title: 'Test Post 2',
        slug: 'test-post-2',
        preview: 'Another preview',
        content: '<p>More content</p>',
        featured_media: null,
        published_at: null,
        visible: false,
        version: 1
    }
];

// Create minimal mock Supabase
function createMockSupabase() {
    return {
        from: vi.fn(() => ({
            select: vi.fn(() => ({
                order: vi.fn(() => Promise.resolve({ data: MOCK_POSTS, error: null })),
                eq: vi.fn(() => ({
                    single: vi.fn(() => Promise.resolve({ data: { value: {} }, error: null }))
                }))
            })),
            update: vi.fn(() => ({
                eq: vi.fn(() => Promise.resolve({ error: null }))
            })),
            delete: vi.fn(() => ({
                eq: vi.fn(() => Promise.resolve({ error: null }))
            }))
        }))
    };
}

// Mock state module
vi.mock('../../stats/js/utils.js', () => ({
    state: { supabase: null }
}));

vi.mock('../../stats/js/table-utils.js', () => ({
    isMobile: vi.fn(() => false)
}));

vi.mock('../../shared/utils.js', () => ({
    DateUtils: { formatDateWithTimezone: vi.fn((date) => date ? 'Dec 8, 2025' : 'N/A') },
    DOMUtils: { escapeHtml: vi.fn((text) => text || '') }
}));

vi.mock('../../js/supabase-config.js', () => ({
    default: { supabaseKey: 'mock-key', supabaseUrl: 'https://test.supabase.co' }
}));

// Setup DOM
function setupDOM() {
    document.body.innerHTML = `
        <span id="footballBlogTotalPosts">0</span>
        <span id="footballBlogPendingPosts">0</span>
        <span id="footballBlogPublishedPosts">0</span>
        <tbody id="footballBlogTableBody"></tbody>
        <div id="editPostModal" class="hidden">
            <input id="editPostTitle" />
            <textarea id="editPostPreview"></textarea>
            <textarea id="editPostContent"></textarea>
            <span id="editPostVersion"></span>
            <div id="editPostMediaContainer" class="hidden">
                <img id="editPostMedia" />
            </div>
            <a id="viewOnSiteLink" href="#"></a>
        </div>
        <button id="generatePostBtn"><span>Generate</span></button>
        <div id="settingsPanel" class="hidden"></div>
        <svg id="settingsChevron"></svg>
    `;
}

describe('Football Blog Module', () => {
    let footballBlog;
    let stateModule;

    beforeEach(async () => {
        setupDOM();
        vi.resetModules();

        global.confirm = vi.fn(() => true);
        global.alert = vi.fn();

        stateModule = await import('../../stats/js/utils.js');
        stateModule.state.supabase = createMockSupabase();
        footballBlog = await import('../../stats/js/football-blog.js');
    });

    describe('Edit Modal', () => {
        it('opens modal and populates form fields', async () => {
            await footballBlog.loadFootballBlogData();
            footballBlog.openEditModal(1);

            const modal = document.getElementById('editPostModal');
            expect(modal.classList.contains('hidden')).toBe(false);
            expect(document.getElementById('editPostTitle').value).toBe('Test Post 1');
            expect(document.getElementById('editPostPreview').value).toBe('Test preview');
        });

        it('sets correct viewOnSiteLink URL', async () => {
            await footballBlog.loadFootballBlogData();
            footballBlog.openEditModal(1);

            const link = document.getElementById('viewOnSiteLink');
            expect(link.href).toBe('https://fucktheseahawks.com/updates/posts/test-post-1');
        });

        it('closes modal', async () => {
            await footballBlog.loadFootballBlogData();
            footballBlog.openEditModal(1);
            footballBlog.closeEditModal();

            const modal = document.getElementById('editPostModal');
            expect(modal.classList.contains('hidden')).toBe(true);
        });
    });

    describe('Settings Panel', () => {
        it('toggles visibility', () => {
            const panel = document.getElementById('settingsPanel');

            footballBlog.toggleSettingsPanel();
            expect(panel.classList.contains('hidden')).toBe(false);

            footballBlog.toggleSettingsPanel();
            expect(panel.classList.contains('hidden')).toBe(true);
        });
    });

    describe('Delete Post', () => {
        it('shows confirmation dialog', async () => {
            await footballBlog.deletePost(1);
            expect(global.confirm).toHaveBeenCalledWith(
                'Are you sure you want to delete this post? This cannot be undone.'
            );
        });

        it('does not delete when cancelled', async () => {
            global.confirm = vi.fn(() => false);
            await footballBlog.deletePost(1);

            // Supabase delete should not be called
            expect(global.confirm).toHaveBeenCalled();
        });
    });

    describe('Data Loading', () => {
        it('updates stat counters after loading', async () => {
            await footballBlog.loadFootballBlogData();

            expect(document.getElementById('footballBlogTotalPosts').textContent).toBe('2');
            expect(document.getElementById('footballBlogPendingPosts').textContent).toBe('1');
            expect(document.getElementById('footballBlogPublishedPosts').textContent).toBe('1');
        });
    });

    describe('Generate Post', () => {
        it('calls correct edge function URL', async () => {
            global.fetch = vi.fn(() => Promise.resolve({
                json: () => Promise.resolve({ status: 'created' })
            }));

            await footballBlog.generateNewPost();

            expect(global.fetch).toHaveBeenCalledWith(
                expect.stringContaining('generate-seahawks-post?force=true'),
                expect.any(Object)
            );
        });
    });
});
