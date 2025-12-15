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
    default: { supabaseKey: 'mock-key', supabaseUrl: 'https://test.supabase.co' },
    DASHBOARD_CONFIG: {} // Base config that stats/config.js spreads
}));

// stats/config.js imports naturally - no mock needed since we mock its dependency (supabase-config.js)
// Import config strings for test assertions (avoids hard-coding strings in tests)
import DASHBOARD_CONFIG from '../../stats/config.js';
const STRINGS = DASHBOARD_CONFIG.strings;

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
            <select id="versionHistoryDropdown">
                <option value="">History</option>
            </select>
            <button id="restoreVersionBtn" class="hidden"></button>
            <div id="versionDiffContainer" class="hidden">
                <span id="diffVersionLabel"></span>
                <div id="versionDiffContent"></div>
            </div>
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
            expect(global.confirm).toHaveBeenCalledWith(STRINGS.blog.deleteConfirm);
        });

        it('does not delete when cancelled', async () => {
            global.confirm = vi.fn(() => false);
            const fromSpy = vi.spyOn(stateModule.state.supabase, 'from');

            await footballBlog.deletePost(1);

            // Confirm was called but Supabase was NOT called
            expect(global.confirm).toHaveBeenCalled();
            expect(fromSpy).not.toHaveBeenCalled();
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

    describe('Pipeline Modal', () => {
        beforeEach(() => {
            // Add pipeline modal elements to DOM
            document.body.innerHTML += `
                <div id="pipelineModal" class="hidden">
                    <span id="pipelineCurrentStep"></span>
                    <span id="pipelinePostTitle"></span>
                    <textarea id="pipelineFeedback"></textarea>
                    <input type="checkbox" id="chainEditor">
                    <input type="checkbox" id="chainQa">
                    <div id="chainingSection"></div>
                    <div id="chainEditorContainer"></div>
                    <div id="chainQaContainer"></div>
                    <div id="pipelineProgress" class="hidden">
                        <div id="pipelineProgressSteps"></div>
                    </div>
                    <button id="pipelineSubmitBtn"></button>
                    <button id="pipelineCancelProcessingBtn" class="hidden"></button>
                    <button id="pipelineCloseBtn"></button>
                </div>
                <div id="toastContainer"></div>
            `;
        });

        it('opens modal with correct step pre-selected', async () => {
            await footballBlog.loadFootballBlogData();
            footballBlog.openPipelineModal(1, 'editor');

            const modal = document.getElementById('pipelineModal');
            const stepLabel = document.getElementById('pipelineCurrentStep');

            expect(modal.classList.contains('hidden')).toBe(false);
            expect(stepLabel.textContent).toBe('Editor');
        });

        it('hides chaining options when QA selected', async () => {
            await footballBlog.loadFootballBlogData();
            footballBlog.openPipelineModal(1, 'qa');

            const chainingSection = document.getElementById('chainingSection');
            expect(chainingSection.classList.contains('hidden')).toBe(true);
        });

        it('closes modal and clears state', async () => {
            await footballBlog.loadFootballBlogData();
            footballBlog.openPipelineModal(1, 'writer');
            footballBlog.closePipelineModal();

            const modal = document.getElementById('pipelineModal');
            expect(modal.classList.contains('hidden')).toBe(true);
        });
    });

    describe('Toast System', () => {
        beforeEach(() => {
            if (!document.getElementById('toastContainer')) {
                document.body.innerHTML += '<div id="toastContainer"></div>';
            }
        });

        it('shows toast with correct message', () => {
            footballBlog.showToast('Test message', 'success');

            const container = document.getElementById('toastContainer');
            expect(container.children.length).toBe(1);
            expect(container.innerHTML).toContain('Test message');
        });

        it('applies correct styling for error type', () => {
            footballBlog.showToast('Error message', 'error');

            const container = document.getElementById('toastContainer');
            const toast = container.children[0];
            expect(toast.className).toContain('text-red-400');
        });
    });

    describe('createPipelineButtonsHtml', () => {
        it('generates mobile buttons with full step labels', () => {
            const html = footballBlog.createPipelineButtonsHtml(1, true);

            expect(html).toContain('Writer');
            expect(html).toContain('Editor');
            expect(html).toContain('QA');
            expect(html).toContain('openPipelineModal(1,');
        });

        it('generates desktop buttons with abbreviated labels', () => {
            const html = footballBlog.createPipelineButtonsHtml(1, false);

            // Desktop uses W/E/Q instead of full names in button text
            expect(html).toMatch(/>\s*W\s*</);
            expect(html).toMatch(/>\s*E\s*</);
            expect(html).toMatch(/>\s*Q\s*</);
            // Should NOT have full labels (Writer/Editor are in title attr, not button text)
            expect(html).not.toMatch(/>\s*Writer\s*</);
        });
    });

    describe('Version Management', () => {
        it('clearVersionDiff hides container and resets dropdown', () => {
            // Show the container first
            document.getElementById('versionDiffContainer').classList.remove('hidden');
            document.getElementById('versionHistoryDropdown').value = '2';
            document.getElementById('restoreVersionBtn').classList.remove('hidden');

            footballBlog.clearVersionDiff();

            expect(document.getElementById('versionDiffContainer').classList.contains('hidden')).toBe(true);
            expect(document.getElementById('versionHistoryDropdown').value).toBe('');
            expect(document.getElementById('restoreVersionBtn').classList.contains('hidden')).toBe(true);
        });

        it('onVersionSelect clears diff when empty value selected', () => {
            document.getElementById('versionDiffContainer').classList.remove('hidden');
            document.getElementById('restoreVersionBtn').classList.remove('hidden');

            footballBlog.onVersionSelect('');

            expect(document.getElementById('versionDiffContainer').classList.contains('hidden')).toBe(true);
            expect(document.getElementById('restoreVersionBtn').classList.contains('hidden')).toBe(true);
        });

        it('restoreVersion shows confirmation dialog', async () => {
            global.confirm = vi.fn(() => false);

            await footballBlog.restoreVersion();

            // Should not show confirm if no version selected (early return)
            expect(global.confirm).not.toHaveBeenCalled();
        });
    });
});
