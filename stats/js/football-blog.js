// Football Blog Module for Analytics Dashboard
// Handles loading and managing football blog posts

import { state } from './utils.js';
import { isMobile } from './table-utils.js';
import { DateUtils, DOMUtils } from '../../shared/utils.js';
import supabaseConfig from '../../js/supabase-config.js';
import DASHBOARD_CONFIG from '../config.js';
import { DOMAIN_ROUTING_CONFIG } from '../../config/domain-routing-config.js';

// Centralized URL config
const SEAHAWKS_BLOG_URL = DOMAIN_ROUTING_CONFIG.urls.seahawks_blog;

// UI strings from config
const STRINGS = DASHBOARD_CONFIG.strings;

// Store all posts for reference
let allPosts = [];
let currentEditPostId = null;
let blogConfig = null;
let isLoading = false;

// Pipeline state
let currentPipelinePostId = null;
let currentPipelineStep = null;
const pendingPipelineRequests = new Map(); // Track background requests
let isPipelineProcessing = false; // Global processing flag
let lastPipelineContext = null; // Saved context for retry { postId, step, feedback, chainSteps }
let pipelineAbortController = null; // For cancelling fetch requests

// Quill editor instance
let quillEditor = null;
let isHtmlMode = false;

// Version history state
let versionHistory = [];
let selectedHistoryVersion = null;

// Auto-save draft state
const DRAFT_STORAGE_KEY = 'seahawks_post_draft_';
const DRAFT_DEBOUNCE_MS = 1000;
let draftDebounceTimer = null;

// Supabase function URL (from config)
const SUPABASE_FUNCTIONS_URL = supabaseConfig.supabaseUrl + '/functions/v1';

// Use shared utilities
const escapeHtml = DOMUtils.escapeHtml;
const formatDate = (dateString) => {
    if (!dateString) {return '-';}
    return DateUtils.formatDateWithTimezone(dateString).replace(/, \d{1,2}:\d{2}\s?(AM|PM)?/, '');
};

// Constants for truncation
const MAX_TITLE_LENGTH = 40;
const MAX_PREVIEW_LENGTH_DESKTOP = 60;
const MAX_PREVIEW_LENGTH_MOBILE = 100;

// Reusable SVG icons
const ICONS = {
    spinner: `<svg class="w-4 h-4 animate-spin text-dark-muted" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
    </svg>`,
    checkmark: `<svg class="w-4 h-4 text-brand-green" fill="currentColor" viewBox="0 0 20 20">
        <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/>
    </svg>`,
    error: `<svg class="w-4 h-4 text-red-400" fill="currentColor" viewBox="0 0 20 20">
        <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
    </svg>`
};

/**
 * Create a status badge HTML for post visibility
 * @param {boolean} visible - Whether the post is published
 * @returns {string} HTML string for the badge
 */
function createStatusBadge(visible) {
    return visible
        ? `<span class="px-2 py-1 text-xs bg-brand-green bg-opacity-20 text-brand-green rounded-full">${STRINGS.status.published}</span>`
        : `<span class="px-2 py-1 text-xs bg-brand-orange bg-opacity-20 text-brand-orange rounded-full">${STRINGS.status.pending}</span>`;
}

/**
 * Truncate text to a maximum length with ellipsis
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated text
 */
function truncateText(text, maxLength) {
    if (!text) {return '';}
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
}

export async function loadFootballBlogData() {
    if (isLoading) {return;}
    isLoading = true;

    const tbody = document.getElementById('footballBlogTableBody');
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-8 text-center text-dark-muted">
                    <div class="flex items-center justify-center space-x-2">
                        ${ICONS.spinner}
                        <span>Loading posts...</span>
                    </div>
                </td>
            </tr>
        `;
    }

    try {
        // Load posts and settings in parallel
        const [postsResult, settingsResult] = await Promise.all([
            state.supabase
                .from('seahawks_posts')
                .select('id, title, slug, preview, content, featured_media, published_at, created_at, visible, version')
                .order('created_at', { ascending: false }),
            state.supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'sports_blog_config')
                .single()
        ]);

        if (postsResult.error) {throw postsResult.error;}

        allPosts = postsResult.data || [];
        blogConfig = settingsResult.data?.setting_value?.seahawks?.generation || null;

        // Update stats
        updateStats();

        // Display posts table
        displayPostsTable(allPosts);

        // Load settings into form
        loadSettingsForm();

        // Setup modal listeners (once)
        setupModalListeners();
        setupPipelineModalListeners();

    } catch (error) {
        console.error('Error loading football blog data:', error);
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="px-6 py-8 text-center text-red-400">
                        Failed to load posts. <button onclick="loadFootballBlogData()" class="underline hover:no-underline">Retry</button>
                    </td>
                </tr>
            `;
        }
    } finally {
        isLoading = false;
    }
}

function updateStats() {
    const total = allPosts.length;
    const pending = allPosts.filter(p => !p.visible).length;
    const published = allPosts.filter(p => p.visible).length;

    document.getElementById('footballBlogTotalPosts').textContent = total;
    document.getElementById('footballBlogPendingPosts').textContent = pending;
    document.getElementById('footballBlogPublishedPosts').textContent = published;
}

// ============================================================================
// Draft Management Functions (Auto-save)
// ============================================================================

/**
 * Get the localStorage key for a post draft
 * @param {number} postId - Post ID
 * @returns {string} Storage key
 */
function getDraftKey(postId) {
    return `${DRAFT_STORAGE_KEY}${postId}`;
}

/**
 * Save draft to localStorage
 * @param {number} postId - Post ID
 * @param {object} draft - Draft data { title, preview, content, savedAt }
 */
export function saveDraft(postId, draft) {
    if (!postId) {return;}
    try {
        const draftData = {
            ...draft,
            savedAt: new Date().toISOString()
        };
        localStorage.setItem(getDraftKey(postId), JSON.stringify(draftData));
    } catch (e) {
        console.error('Failed to save draft:', e);
    }
}

/**
 * Load draft from localStorage
 * @param {number} postId - Post ID
 * @returns {object|null} Draft data or null if not found
 */
export function loadDraft(postId) {
    if (!postId) {return null;}
    try {
        const stored = localStorage.getItem(getDraftKey(postId));
        if (!stored) {return null;}
        return JSON.parse(stored);
    } catch (e) {
        console.error('Failed to load draft:', e);
        return null;
    }
}

/**
 * Clear draft from localStorage
 * @param {number} postId - Post ID
 */
export function clearDraft(postId) {
    if (!postId) {return;}
    try {
        localStorage.removeItem(getDraftKey(postId));
    } catch (e) {
        console.error('Failed to clear draft:', e);
    }
}

/**
 * Check if a draft is different from the current post
 * @param {number} postId - Post ID
 * @param {object} draft - Draft data
 * @returns {boolean} True if draft has changes vs current post
 */
export function hasDraftChanges(postId, draft) {
    if (!draft) {return false;}
    const post = allPosts.find(p => p.id === postId);
    if (!post) {return false;}

    return draft.title !== post.title ||
           draft.preview !== post.preview ||
           draft.content !== post.content;
}

/**
 * Get current form values from the edit modal
 * @returns {object} Form values { title, preview, content }
 */
function getCurrentFormValues() {
    return {
        title: document.getElementById('editPostTitle')?.value || '',
        preview: document.getElementById('editPostPreview')?.value || '',
        content: getEditorContent() || ''
    };
}

/**
 * Debounced auto-save handler
 */
function debouncedSaveDraft() {
    if (!currentEditPostId) {return;}

    if (draftDebounceTimer) {
        clearTimeout(draftDebounceTimer);
    }

    draftDebounceTimer = setTimeout(() => {
        const formValues = getCurrentFormValues();
        const post = allPosts.find(p => p.id === currentEditPostId);

        // Only save if there are actual changes from the original post
        if (post && (
            formValues.title !== post.title ||
            formValues.preview !== post.preview ||
            formValues.content !== post.content
        )) {
            saveDraft(currentEditPostId, formValues);
        }
    }, DRAFT_DEBOUNCE_MS);
}

/**
 * Show draft restoration banner
 * @param {object} draft - Draft data with savedAt timestamp
 */
function showDraftBanner(draft) {
    const banner = document.getElementById('draftRestorationBanner');
    const timeSpan = document.getElementById('draftSavedTime');
    if (!banner || !timeSpan) {return;}

    const savedAt = new Date(draft.savedAt);
    const timeStr = DateUtils.formatDateWithTimezone(savedAt);
    const message = STRINGS.draft.found.replace('{time}', timeStr);

    timeSpan.textContent = message;
    banner.classList.remove('hidden');
}

/**
 * Hide draft restoration banner
 */
function hideDraftBanner() {
    const banner = document.getElementById('draftRestorationBanner');
    if (banner) {
        banner.classList.add('hidden');
    }
}

/**
 * Restore draft to form fields
 */
export function restoreDraft() {
    if (!currentEditPostId) {return;}

    const draft = loadDraft(currentEditPostId);
    if (!draft) {return;}

    // Populate form fields with draft values
    document.getElementById('editPostTitle').value = draft.title || '';
    document.getElementById('editPostPreview').value = draft.preview || '';
    document.getElementById('editPostContent').value = draft.content || '';

    // Update Quill editor if initialized
    if (quillEditor) {
        quillEditor.clipboard.dangerouslyPasteHTML(draft.content || '');
    }

    hideDraftBanner();
    showToast(STRINGS.draft.restored, 'success');
}

/**
 * Discard draft and keep original post content
 */
export function discardDraft() {
    if (!currentEditPostId) {return;}

    clearDraft(currentEditPostId);
    hideDraftBanner();
    showToast(STRINGS.draft.discarded, 'info');
}

/**
 * Check for unsaved changes and confirm before running pipeline
 * @returns {boolean} True if user confirms or no changes, false to cancel
 */
export function confirmPipelineWithUnsavedChanges() {
    if (!currentEditPostId) {return true;}

    const formValues = getCurrentFormValues();
    const post = allPosts.find(p => p.id === currentEditPostId);

    if (!post) {return true;}

    const hasChanges = formValues.title !== post.title ||
                       formValues.preview !== post.preview ||
                       formValues.content !== post.content;

    if (hasChanges) {
        return confirm(STRINGS.draft.pipelineWarning);
    }
    return true;
}

/**
 * Setup auto-save input listeners for the edit modal
 */
function setupAutoSaveListeners() {
    const titleInput = document.getElementById('editPostTitle');
    const previewInput = document.getElementById('editPostPreview');
    const contentTextarea = document.getElementById('editPostContent');

    // Add input listeners to form fields
    titleInput?.addEventListener('input', debouncedSaveDraft);
    previewInput?.addEventListener('input', debouncedSaveDraft);
    contentTextarea?.addEventListener('input', debouncedSaveDraft);

    // Listen for Quill editor changes (after it's initialized)
    // We'll set this up in initQuillEditor
}

function displayPostsTable(posts) {
    const tbody = document.getElementById('footballBlogTableBody');
    if (!tbody) {return;}

    tbody.innerHTML = '';

    if (posts.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-8 text-center text-dark-muted">
                    No posts yet. Click "Generate New Post" to create one.
                </td>
            </tr>
        `;
        return;
    }

    if (isMobile()) {
        // Mobile card layout
        tbody.innerHTML = `<tr><td colspan="6" class="p-0"><div id="postsCardContainer" class="space-y-3 p-4"></div></td></tr>`;
        const container = document.getElementById('postsCardContainer');

        posts.forEach(post => {
            const card = document.createElement('div');
            card.className = 'bg-dark-elevated border border-dark-border rounded-lg p-4 space-y-3';

            const statusBadge = createStatusBadge(post.visible);
            const truncatedPreview = truncateText(post.preview, MAX_PREVIEW_LENGTH_MOBILE);
            const dateStr = formatDate(post.created_at);

            card.innerHTML = `
                <div class="flex items-center justify-between">
                    ${statusBadge}
                    <span class="text-xs text-dark-muted">v${post.version || 1}</span>
                </div>
                <div class="font-medium text-white cursor-pointer hover:text-brand-purple transition-colors" onclick="openEditModal(${post.id})">${escapeHtml(post.title)}</div>
                <div class="text-sm text-dark-muted cursor-pointer hover:text-dark-text transition-colors" onclick="openEditModal(${post.id})">${escapeHtml(truncatedPreview)}</div>
                <div class="text-xs text-dark-muted">${dateStr}</div>
                <div class="flex items-center space-x-2 pt-2 border-t border-dark-border">
                    <button onclick="toggleVisibility(${post.id}, ${post.visible})" class="flex-1 px-3 py-1 text-sm ${post.visible ? 'bg-brand-orange/20 text-brand-orange' : 'bg-brand-green/20 text-brand-green'} rounded transition-all">
                        ${post.visible ? 'Hide' : 'Approve'}
                    </button>
                    <button onclick="openEditModal(${post.id})" class="flex-1 px-3 py-1 text-sm bg-dark-border hover:bg-dark-elevated text-white rounded transition-all">
                        Edit
                    </button>
                    <button onclick="deletePost(${post.id})" class="px-3 py-1 text-sm bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded transition-all">
                        ×
                    </button>
                </div>
                <div class="flex items-center space-x-2 pt-2">
                    ${createPipelineButtonsHtml(post.id, true)}
                </div>
            `;
            container.appendChild(card);
        });
    } else {
        // Desktop table layout
        posts.forEach(post => {
            const row = document.createElement('tr');
            row.className = 'hover:bg-dark-elevated transition-colors';

            const statusBadge = createStatusBadge(post.visible);
            const truncatedTitle = truncateText(post.title, MAX_TITLE_LENGTH);
            const truncatedPreview = truncateText(post.preview, MAX_PREVIEW_LENGTH_DESKTOP);
            const dateStr = formatDate(post.created_at);

            row.innerHTML = `
                <td class="px-4 py-3">${statusBadge}</td>
                <td class="px-4 py-3 text-sm text-dark-text cursor-pointer hover:text-brand-purple transition-colors" title="${escapeHtml(post.title)}" onclick="openEditModal(${post.id})">${escapeHtml(truncatedTitle)}</td>
                <td class="px-4 py-3 text-sm text-dark-muted cursor-pointer hover:text-dark-text transition-colors" title="${escapeHtml(post.preview || '')}" onclick="openEditModal(${post.id})">${escapeHtml(truncatedPreview)}</td>
                <td class="px-4 py-3 text-sm text-dark-muted">${dateStr}</td>
                <td class="px-4 py-3 text-center text-sm text-dark-muted">v${post.version || 1}</td>
                <td class="px-4 py-3 text-center">
                    <div class="flex items-center justify-center space-x-1">
                        <button onclick="toggleVisibility(${post.id}, ${post.visible})" class="px-2 py-1 text-xs ${post.visible ? 'bg-brand-orange/20 text-brand-orange hover:bg-brand-orange/30' : 'bg-brand-green/20 text-brand-green hover:bg-brand-green/30'} rounded transition-all" title="${post.visible ? 'Hide post' : 'Approve post'}">
                            ${post.visible ? 'Hide' : 'Approve'}
                        </button>
                        <button onclick="openEditModal(${post.id})" class="px-2 py-1 text-xs bg-dark-border hover:bg-dark-elevated text-white rounded transition-all" title="Edit post">
                            Edit
                        </button>
                        ${createPipelineButtonsHtml(post.id, false)}
                        <button onclick="deletePost(${post.id})" class="px-2 py-1 text-xs bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded transition-all" title="Delete post">
                            ×
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(row);
        });
    }
}

// Toggle post visibility (approve/hide)
export async function toggleVisibility(postId, currentVisible) {
    try {
        const newVisible = !currentVisible;
        const { error } = await state.supabase
            .from('seahawks_posts')
            .update({ visible: newVisible })
            .eq('id', postId);

        if (error) {throw error;}

        // Reload data
        await loadFootballBlogData();
    } catch (error) {
        console.error('Error toggling visibility:', error);
        alert(STRINGS.blog.visibilityFailed);
    }
}

// Delete post with confirmation
export async function deletePost(postId) {
    if (!confirm(STRINGS.blog.deleteConfirm)) {
        return;
    }

    try {
        const { error } = await state.supabase
            .from('seahawks_posts')
            .delete()
            .eq('id', postId);

        if (error) {throw error;}

        // Reload data
        await loadFootballBlogData();
    } catch (error) {
        console.error('Error deleting post:', error);
        alert(STRINGS.blog.deleteFailed);
    }
}

// Generate new post
export async function generateNewPost() {
    const btn = document.getElementById('generatePostBtn');
    const originalContent = btn.innerHTML;

    try {
        // Show loading state
        btn.disabled = true;
        btn.innerHTML = `
            ${ICONS.spinner}
            <span>Generating... (30-60s)</span>
        `;

        const response = await fetch(
            `${SUPABASE_FUNCTIONS_URL}/generate-seahawks-post?force=true`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${supabaseConfig.supabaseKey}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        const result = await response.json();

        if (result.status === 'created' || result.post) {
            // Reload data to show new post
            await loadFootballBlogData();
            alert(STRINGS.blog.generateSuccess);
        } else if (result.status === 'skipped') {
            alert(`${STRINGS.blog.generateSkipped}: ${result.reason || 'Unknown reason'}`);
        } else {
            throw new Error(result.error || 'Unknown error');
        }
    } catch (error) {
        console.error('Error generating post:', error);
        alert(`${STRINGS.blog.generateFailed}: ${error.message}`);
    } finally {
        // Restore button
        btn.disabled = false;
        btn.innerHTML = originalContent;
    }
}

// Initialize Quill editor (called once)
function initQuillEditor() {
    if (quillEditor) {return;}

    const editorContainer = document.getElementById('editPostContentEditor');
    if (!editorContainer || !window.Quill) {return;}

    quillEditor = new Quill('#editPostContentEditor', {
        theme: 'snow',
        placeholder: 'Write your post content...',
        modules: {
            toolbar: [
                [{ 'header': [1, 2, 3, false] }],
                ['bold', 'italic', 'underline', 'strike'],
                [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                ['blockquote', 'code-block'],
                ['link', 'image'],
                [{ 'align': [] }],
                ['clean']
            ]
        }
    });

    // Add auto-save listener to Quill editor
    quillEditor.on('text-change', (delta, oldDelta, source) => {
        // Only auto-save on user input, not programmatic changes
        if (source === 'user') {
            debouncedSaveDraft();
        }
    });
}

// Toggle between rich text and HTML mode
export function toggleEditorMode() {
    const editorContainer = document.getElementById('editPostContentEditor');
    const textarea = document.getElementById('editPostContent');
    const toggleBtn = document.getElementById('toggleEditorMode');

    if (isHtmlMode) {
        // Switch to rich text mode
        const htmlContent = textarea.value;
        editorContainer.classList.remove('hidden');
        textarea.classList.add('hidden');
        toggleBtn.textContent = 'Switch to HTML';

        // Initialize Quill if needed
        initQuillEditor();

        // Set content from textarea
        if (quillEditor) {
            quillEditor.clipboard.dangerouslyPasteHTML(htmlContent);
        }
        isHtmlMode = false;
    } else {
        // Switch to HTML mode
        if (quillEditor) {
            textarea.value = quillEditor.root.innerHTML;
        }
        editorContainer.classList.add('hidden');
        textarea.classList.remove('hidden');
        toggleBtn.textContent = 'Switch to Rich Text';
        isHtmlMode = true;
    }
}

// Get current content from editor (handles both modes)
function getEditorContent() {
    if (isHtmlMode) {
        return document.getElementById('editPostContent').value;
    } else if (quillEditor) {
        return quillEditor.root.innerHTML;
    }
    return document.getElementById('editPostContent').value;
}

// Open edit modal
export function openEditModal(postId) {
    const post = allPosts.find(p => p.id === postId);
    if (!post) {return;}

    currentEditPostId = postId;

    // Populate form fields with current post data
    document.getElementById('editPostTitle').value = post.title || '';
    document.getElementById('editPostPreview').value = post.preview || '';
    document.getElementById('editPostContent').value = post.content || '';
    document.getElementById('editPostVersion').textContent = post.version || 1;

    // Initialize Quill if not already done
    initQuillEditor();

    // Set content in Quill editor
    if (quillEditor) {
        quillEditor.clipboard.dangerouslyPasteHTML(post.content || '');
    }

    // Reset to rich text mode
    const editorContainer = document.getElementById('editPostContentEditor');
    const textarea = document.getElementById('editPostContent');
    const toggleBtn = document.getElementById('toggleEditorMode');
    if (editorContainer && textarea && toggleBtn) {
        editorContainer.classList.remove('hidden');
        textarea.classList.add('hidden');
        toggleBtn.textContent = 'Switch to HTML';
        isHtmlMode = false;
    }

    // Check for existing draft
    const draft = loadDraft(postId);
    if (draft && hasDraftChanges(postId, draft)) {
        showDraftBanner(draft);
    } else {
        hideDraftBanner();
    }

    // Handle featured media
    const mediaContainer = document.getElementById('editPostMediaContainer');
    const mediaImg = document.getElementById('editPostMedia');
    if (post.featured_media?.url) {
        mediaImg.src = post.featured_media.url;
        mediaContainer.classList.remove('hidden');
    } else {
        mediaContainer.classList.add('hidden');
    }

    // Set view on site link
    const viewLink = document.getElementById('viewOnSiteLink');
    viewLink.href = `${SEAHAWKS_BLOG_URL}posts/${post.slug}`;

    // Set dropdown to loading state, then fetch history
    const dropdown = document.getElementById('versionHistoryDropdown');
    if (dropdown) {
        dropdown.innerHTML = `<option value="">${STRINGS.version.loading}</option>`;
        dropdown.disabled = true;
    }

    fetchVersionHistory(postId).then(history => {
        versionHistory = history;
        populateVersionDropdown(history);
    });

    // Clear any previous diff state
    clearVersionDiff();

    // Show modal
    document.getElementById('editPostModal').classList.remove('hidden');
}

// Close edit modal
export function closeEditModal() {
    // Clear any pending auto-save timer
    if (draftDebounceTimer) {
        clearTimeout(draftDebounceTimer);
        draftDebounceTimer = null;
    }
    document.getElementById('editPostModal').classList.add('hidden');
    currentEditPostId = null;
    clearVersionDiff();
}

// Fetch version history for a post
async function fetchVersionHistory(postId) {
    try {
        const { data, error } = await state.supabase
            .from('seahawks_posts_history')
            .select('version, title, preview, content, changed_at')
            .eq('post_id', postId)
            .order('version', { ascending: false });

        if (error) {throw error;}
        if (!data || data.length === 0) {return [];}

        // Get current post to compare against
        const currentPost = allPosts.find(p => p.id === postId);

        // Mark versions as duplicates instead of filtering them out
        return data.map((v, i, arr) => {
            let isDuplicate = false;

            // If this history entry is same as current post, mark as duplicate
            if (currentPost &&
                v.content === currentPost.content &&
                v.title === currentPost.title &&
                v.preview === currentPost.preview) {
                isDuplicate = true;
            }
            // If not the oldest, compare with the next (older) version
            else if (i < arr.length - 1) {
                const older = arr[i + 1];
                if (v.content === older.content &&
                    v.title === older.title &&
                    v.preview === older.preview) {
                    isDuplicate = true;
                }
            }

            return { ...v, isDuplicate };
        });
    } catch (error) {
        console.error('Error fetching version history:', error);
        return [];
    }
}

// Populate version dropdown with history
function populateVersionDropdown(history) {
    const dropdown = document.getElementById('versionHistoryDropdown');
    if (!dropdown) {return;}

    // Clear existing options except first
    dropdown.innerHTML = '<option value="">Compare versions...</option>';

    if (history.length === 0) {
        dropdown.disabled = true;
        dropdown.title = STRINGS.version.noHistory;
        return;
    }

    dropdown.disabled = false;
    dropdown.title = '';

    history.forEach(v => {
        const option = document.createElement('option');
        option.value = v.version;
        const date = v.changed_at ? DateUtils.formatDateWithTimezone(v.changed_at) : '';

        if (v.isDuplicate) {
            option.textContent = `v${v.version} - ${date} ${STRINGS.version.duplicate}`;
            option.disabled = true;
            option.style.color = '#858585'; // dark-muted color
        } else {
            option.textContent = `v${v.version} - ${date}`;
        }

        dropdown.appendChild(option);
    });
}

// Handle version selection from dropdown
export function onVersionSelect(versionStr) {
    const restoreBtn = document.getElementById('restoreVersionBtn');

    if (!versionStr) {
        // "History" option selected - clear diff
        selectedHistoryVersion = null;
        clearVersionDiff();
        if (restoreBtn) {restoreBtn.classList.add('hidden');}
        return;
    }

    const version = parseInt(versionStr, 10);
    const historyEntry = versionHistory.find(v => v.version === version);
    if (!historyEntry) {return;}

    selectedHistoryVersion = historyEntry;
    showVersionDiff(historyEntry);
    if (restoreBtn) {restoreBtn.classList.remove('hidden');}
}

// Show diff between selected version and current post
function showVersionDiff(oldVersion) {
    const container = document.getElementById('versionDiffContainer');
    const content = document.getElementById('versionDiffContent');
    const label = document.getElementById('diffVersionLabel');
    const clearBtn = document.getElementById('clearDiffBtn');

    if (!container || !content) {return;}

    const currentPost = allPosts.find(p => p.id === currentEditPostId);
    if (!currentPost) {return;}

    // Set text from config
    label.textContent = `${STRINGS.version.comparing} v${oldVersion.version} ${STRINGS.version.withCurrent}`;
    if (clearBtn) {clearBtn.textContent = STRINGS.version.clearButton;}

    // Generate diffs for each field
    const fields = [
        { name: 'Title', old: oldVersion.title || '', current: currentPost.title || '' },
        { name: 'Preview', old: oldVersion.preview || '', current: currentPost.preview || '' },
        { name: 'Content', old: oldVersion.content || '', current: currentPost.content || '' }
    ];

    let html = '';
    fields.forEach(field => {
        const diff = window.Diff.diffWords(field.old, field.current);
        const diffHtml = diff.map(part => {
            if (part.added) {
                return `<span class="bg-green-500/30 text-green-300">${escapeHtml(part.value)}</span>`;
            } else if (part.removed) {
                return `<span class="bg-red-500/30 text-red-300 line-through">${escapeHtml(part.value)}</span>`;
            }
            return escapeHtml(part.value);
        }).join('');

        // Only show field if there are differences
        const hasChanges = diff.some(part => part.added || part.removed);
        if (hasChanges) {
            html += `
                <div class="border border-dark-border rounded-lg overflow-hidden">
                    <div class="bg-dark-elevated px-3 py-2 text-xs font-medium text-dark-muted">${field.name}</div>
                    <div class="grid grid-cols-2 divide-x divide-dark-border">
                        <div class="p-3 text-sm text-dark-muted bg-dark-bg/50">
                            <div class="text-xs text-dark-muted mb-1">v${oldVersion.version}</div>
                            <div class="whitespace-pre-wrap break-words max-h-48 overflow-y-auto">${escapeHtml(field.old)}</div>
                        </div>
                        <div class="p-3 text-sm text-dark-text">
                            <div class="text-xs text-dark-muted mb-1">Current</div>
                            <div class="whitespace-pre-wrap break-words max-h-48 overflow-y-auto">${diffHtml}</div>
                        </div>
                    </div>
                </div>
            `;
        }
    });

    if (!html) {
        html = `<div class="text-sm text-dark-muted text-center py-4">${STRINGS.version.noDifferences}</div>`;
    }

    content.innerHTML = html;
    container.classList.remove('hidden');
}

// Clear version diff display
export function clearVersionDiff() {
    const container = document.getElementById('versionDiffContainer');
    const dropdown = document.getElementById('versionHistoryDropdown');
    const restoreBtn = document.getElementById('restoreVersionBtn');

    if (container) {container.classList.add('hidden');}
    if (dropdown) {dropdown.value = '';}
    if (restoreBtn) {restoreBtn.classList.add('hidden');}

    selectedHistoryVersion = null;
}

// Restore post to a previous version
export async function restoreVersion() {
    if (!selectedHistoryVersion || !currentEditPostId) {return;}

    const confirmMsg = STRINGS.version.restoreConfirm.replace('{version}', selectedHistoryVersion.version);
    if (!confirm(confirmMsg)) {return;}

    try {
        const { error } = await state.supabase
            .from('seahawks_posts')
            .update({
                title: selectedHistoryVersion.title,
                preview: selectedHistoryVersion.preview,
                content: selectedHistoryVersion.content
            })
            .eq('id', currentEditPostId);

        if (error) {throw error;}

        // Reload data and refresh modal
        await loadFootballBlogData();

        // Refresh the modal with updated post
        const updatedPost = allPosts.find(p => p.id === currentEditPostId);
        if (updatedPost) {
            document.getElementById('editPostTitle').value = updatedPost.title || '';
            document.getElementById('editPostPreview').value = updatedPost.preview || '';
            document.getElementById('editPostContent').value = updatedPost.content || '';
            document.getElementById('editPostVersion').textContent = updatedPost.version || 1;
            if (quillEditor) {
                quillEditor.clipboard.dangerouslyPasteHTML(updatedPost.content || '');
            }
        }

        // Refresh version history
        versionHistory = await fetchVersionHistory(currentEditPostId);
        populateVersionDropdown(versionHistory);

        // Clear diff and show toast
        clearVersionDiff();
        showToast(STRINGS.version.restored + selectedHistoryVersion.version, 'success');
    } catch (error) {
        console.error('Error restoring version:', error);
        showToast(STRINGS.version.restoreFailed, 'error');
    }
}

// Setup modal event listeners (called once on first load)
function setupModalListeners() {
    const modal = document.getElementById('editPostModal');
    if (!modal || modal.dataset.listenersAttached) {return;}

    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeEditModal();
        }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeEditModal();
        }
    });

    // Wire up pipeline buttons in edit modal
    document.getElementById('editModalWriterBtn')?.addEventListener('click', () => {
        if (!confirmPipelineWithUnsavedChanges()) {return;}
        const postId = currentEditPostId;
        closeEditModal();
        openPipelineModal(postId, 'writer');
    });
    document.getElementById('editModalEditorBtn')?.addEventListener('click', () => {
        if (!confirmPipelineWithUnsavedChanges()) {return;}
        const postId = currentEditPostId;
        closeEditModal();
        openPipelineModal(postId, 'editor');
    });
    document.getElementById('editModalQaBtn')?.addEventListener('click', () => {
        if (!confirmPipelineWithUnsavedChanges()) {return;}
        const postId = currentEditPostId;
        closeEditModal();
        openPipelineModal(postId, 'qa');
    });

    // Setup auto-save listeners for form fields
    setupAutoSaveListeners();

    modal.dataset.listenersAttached = 'true';
}

// Save post
export async function savePost() {
    if (!currentEditPostId) {return;}

    const postIdToSave = currentEditPostId;

    try {
        const title = document.getElementById('editPostTitle').value;
        const preview = document.getElementById('editPostPreview').value;
        const content = getEditorContent();

        const { error } = await state.supabase
            .from('seahawks_posts')
            .update({
                title,
                preview,
                content,
                updated_at: new Date().toISOString()
            })
            .eq('id', postIdToSave);

        if (error) {throw error;}

        // Clear draft on successful save
        clearDraft(postIdToSave);

        // Close modal and reload data
        closeEditModal();
        await loadFootballBlogData();

    } catch (error) {
        console.error('Error saving post:', error);
        alert(STRINGS.blog.saveFailed);
    }
}

// Toggle settings panel
export function toggleSettingsPanel() {
    const panel = document.getElementById('settingsPanel');
    const chevron = document.getElementById('settingsChevron');

    if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        chevron.style.transform = 'rotate(180deg)';
    } else {
        panel.classList.add('hidden');
        chevron.style.transform = 'rotate(0deg)';
    }
}

// Load settings into form
function loadSettingsForm() {
    if (!blogConfig) {return;}

    const models = blogConfig.models || {};

    // Set model dropdowns
    setSelectValue('modelTopicSelection', models.topicSelection);
    setSelectValue('modelDraft', models.draft);
    setSelectValue('modelEditor', models.editor);
    setSelectValue('modelQa', models.qa);
    setSelectValue('modelGifQuery', models.gifQuery);
    setSelectValue('modelImageCaption', models.imageCaption);

    // Set temperature
    const temp = blogConfig.temperature || 0.75;
    document.getElementById('temperatureSlider').value = temp;
    document.getElementById('temperatureValue').textContent = temp;

    // Set min hours
    document.getElementById('minHoursBetweenPosts').value = blogConfig.minHoursBetweenPosts || 6;
}

function setSelectValue(elementId, value) {
    const select = document.getElementById(elementId);
    if (select && value) {
        select.value = value;
    }
}

// Save model setting
export async function saveModelSetting(modelKey, value) {
    await updateBlogConfig(`models.${modelKey}`, value);
}

// Save temperature
export async function saveTemperature(value) {
    await updateBlogConfig('temperature', parseFloat(value));
}

// Save min hours
export async function saveMinHours(value) {
    await updateBlogConfig('minHoursBetweenPosts', parseInt(value));
}

// Update blog config in database
async function updateBlogConfig(path, value) {
    try {
        // First get current config
        const { data, error: fetchError } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'sports_blog_config')
            .single();

        if (fetchError) {throw fetchError;}

        const config = data.setting_value;

        // Update the nested path
        const pathParts = path.split('.');
        let current = config.seahawks.generation;

        for (let i = 0; i < pathParts.length - 1; i++) {
            if (!current[pathParts[i]]) {
                current[pathParts[i]] = {};
            }
            current = current[pathParts[i]];
        }
        current[pathParts[pathParts.length - 1]] = value;

        // Save back
        const { error: updateError } = await state.supabase
            .from('app_settings')
            .update({ setting_value: config })
            .eq('setting_key', 'sports_blog_config');

        if (updateError) {throw updateError;}

        // Visual feedback
        showSaveSuccess();

    } catch (error) {
        console.error('Error updating config:', error);
        alert(STRINGS.blog.settingFailed);
    }
}

function showSaveSuccess() {
    // Brief flash to indicate save
    const panel = document.getElementById('settingsPanel');
    panel.style.transition = 'background-color 0.3s';
    panel.style.backgroundColor = 'rgba(166, 226, 46, 0.1)';
    setTimeout(() => {
        panel.style.backgroundColor = '';
    }, 500);
}

// ============================================================================
// Pipeline Modal Functions
// ============================================================================

const STEP_LABELS = {
    writer: 'Writer',
    editor: 'Editor',
    qa: 'QA'
};

const STEP_COLORS = {
    writer: 'text-brand-purple',
    editor: 'text-brand-blue',
    qa: 'text-brand-green'
};

const STEP_BG_STYLES = {
    writer: 'bg-brand-purple/20 text-brand-purple hover:bg-brand-purple/30',
    editor: 'bg-brand-blue/20 text-brand-blue hover:bg-brand-blue/30',
    qa: 'bg-brand-green/20 text-brand-green hover:bg-brand-green/30'
};

/**
 * Generate pipeline button HTML for a post
 * @param {number} postId - Post ID
 * @param {boolean} isMobile - Whether to use mobile-friendly labels
 * @returns {string} HTML string for pipeline buttons
 */
export function createPipelineButtonsHtml(postId, isMobile) {
    const sizeClass = isMobile
        ? 'flex-1 px-3 py-1 text-sm'
        : 'px-2 py-1 text-xs';
    const labels = isMobile
        ? STEP_LABELS
        : { writer: 'W', editor: 'E', qa: 'Q' };

    return ['writer', 'editor', 'qa'].map(step => `
        <button onclick="openPipelineModal(${postId}, '${step}')" class="${sizeClass} ${STEP_BG_STYLES[step]} rounded transition-all" title="Send to ${STEP_LABELS[step]}">
            ${labels[step]}
        </button>
    `).join('');
}


/**
 * Disable/enable all pipeline buttons globally
 */
function setPipelineButtonsDisabled(disabled) {
    isPipelineProcessing = disabled;
    // Disable buttons in table rows and cards
    document.querySelectorAll('[onclick^="openPipelineModal"]').forEach(btn => {
        btn.disabled = disabled;
        btn.classList.toggle('opacity-50', disabled);
        btn.classList.toggle('pointer-events-none', disabled);
    });
    // Disable buttons in edit modal
    ['editModalWriterBtn', 'editModalEditorBtn', 'editModalQaBtn'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.disabled = disabled;
            btn.classList.toggle('opacity-50', disabled);
        }
    });
}

/**
 * Open pipeline modal for a specific post and step
 */
export function openPipelineModal(postId, step) {
    // Block if already processing
    if (isPipelineProcessing) {
        showToast(STRINGS.pipeline.busy, 'info');
        return;
    }

    const post = allPosts.find(p => p.id === postId);
    if (!post) {return;}

    currentPipelinePostId = postId;
    currentPipelineStep = step;

    // Set modal title and post info
    document.getElementById('pipelinePostTitle').textContent = truncateText(post.title, 50);
    const stepSpan = document.getElementById('pipelineCurrentStep');
    stepSpan.textContent = STEP_LABELS[step];
    // Update color to match step
    stepSpan.className = STEP_COLORS[step];

    // Reset form
    document.getElementById('pipelineFeedback').value = '';
    document.getElementById('chainEditor').checked = false;
    document.getElementById('chainQa').checked = false;

    // Show/hide chaining options based on selected step
    const chainingSection = document.getElementById('chainingSection');
    const chainEditorContainer = document.getElementById('chainEditorContainer');
    const chainQaContainer = document.getElementById('chainQaContainer');

    // Hide entire chaining section if QA (nothing to chain to)
    chainingSection.classList.toggle('hidden', step === 'qa');
    chainEditorContainer.classList.toggle('hidden', step === 'editor' || step === 'qa');
    chainQaContainer.classList.toggle('hidden', step === 'qa');

    // Reset progress area
    document.getElementById('pipelineProgress').classList.add('hidden');
    document.getElementById('pipelineProgressSteps').innerHTML = '';

    // Show submit button
    const submitBtn = document.getElementById('pipelineSubmitBtn');
    submitBtn.classList.remove('hidden');
    submitBtn.disabled = false;

    // Show modal
    document.getElementById('pipelineModal').classList.remove('hidden');
}

/**
 * Close pipeline modal
 */
export function closePipelineModal() {
    const modal = document.getElementById('pipelineModal');
    modal.classList.add('hidden');

    // If there's a pending request, show background toast
    if (pendingPipelineRequests.has(currentPipelinePostId)) {
        showToast(`${STRINGS.pipeline.background} for "${truncateText(allPosts.find(p => p.id === currentPipelinePostId)?.title || 'post', 30)}"`, 'info');
    }

    currentPipelinePostId = null;
    currentPipelineStep = null;
}

/**
 * Submit pipeline request
 */
export async function submitPipeline() {
    if (!currentPipelinePostId || !currentPipelineStep) {return;}

    // Prevent double-click
    const submitBtn = document.getElementById('pipelineSubmitBtn');
    if (submitBtn.disabled) {return;}
    submitBtn.disabled = true;

    const postId = currentPipelinePostId;
    const step = currentPipelineStep;
    const feedback = document.getElementById('pipelineFeedback').value.trim();

    // Build chain steps
    const chainSteps = [];
    if (step === 'writer' && document.getElementById('chainEditor').checked) {
        chainSteps.push('editor');
    }
    if ((step === 'writer' || step === 'editor') && document.getElementById('chainQa').checked) {
        chainSteps.push('qa');
    }

    // Save context for retry (before clearing anything)
    lastPipelineContext = { postId, step, feedback, chainSteps };

    // Show progress area (clear any previous error panels)
    const progressArea = document.getElementById('pipelineProgress');
    progressArea.classList.remove('hidden');
    // Reset to just the steps container (removes any error panels from previous attempts)
    progressArea.innerHTML = '<div id="pipelineProgressSteps" class="space-y-1"></div>';
    const freshProgressSteps = document.getElementById('pipelineProgressSteps');

    // Hide submit button, show cancel button
    document.getElementById('pipelineSubmitBtn').classList.add('hidden');
    document.getElementById('pipelineCancelProcessingBtn').classList.remove('hidden');

    // Disable all other pipeline buttons
    setPipelineButtonsDisabled(true);

    // Create abort controller for this request
    pipelineAbortController = new AbortController();

    // Initialize step display
    const allSteps = [step, ...chainSteps];
    freshProgressSteps.innerHTML = allSteps.map(s => `
        <div id="pipelineStep_${s}" class="flex items-center space-x-2 py-2">
            <span class="w-5 h-5 flex items-center justify-center">${ICONS.spinner}</span>
            <span class="text-dark-muted">${STEP_LABELS[s]}</span>
            <span id="pipelineStepSummary_${s}" class="text-xs text-dark-muted ml-2"></span>
        </div>
    `).join('');

    // Track this request
    pendingPipelineRequests.set(postId, { step, chainSteps, feedback });

    try {
        const response = await fetch(
            `${SUPABASE_FUNCTIONS_URL}/revise-seahawks-post`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${supabaseConfig.supabaseKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    post_id: postId,
                    step,
                    feedback: feedback || undefined,
                    chain_steps: chainSteps.length > 0 ? chainSteps : undefined
                }),
                signal: pipelineAbortController.signal
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || `HTTP ${response.status}`);
        }

        // Update step displays with results
        if (result.steps_completed) {
            result.steps_completed.forEach(completed => {
                updateStepDisplay(completed.step, 'success', completed.summary);
            });
        }

        // Show success - reset buttons
        pendingPipelineRequests.delete(postId);
        setPipelineButtonsDisabled(false);
        document.getElementById('pipelineCancelProcessingBtn').classList.add('hidden');
        document.getElementById('pipelineSubmitBtn').classList.remove('hidden');
        document.getElementById('pipelineSubmitBtn').disabled = false;

        // If modal is still open, show success state
        if (currentPipelinePostId === postId) {
            showToast(`${STRINGS.pipeline.success}${result.new_version}`, 'success');
        } else {
            // Modal was closed, show toast
            showToast(`${STRINGS.pipeline.complete}${result.new_version}`, 'success');
        }

        // Reload posts
        await loadFootballBlogData();

    } catch (error) {
        // Handle user cancellation
        if (error.name === 'AbortError') {
            console.log('Pipeline cancelled by user');
            pendingPipelineRequests.delete(postId);
            setPipelineButtonsDisabled(false);
            document.getElementById('pipelineCancelProcessingBtn').classList.add('hidden');
            document.getElementById('pipelineSubmitBtn').classList.remove('hidden');
            document.getElementById('pipelineSubmitBtn').disabled = false;

            // Update steps to show cancelled
            allSteps.forEach(s => {
                const stepEl = document.getElementById(`pipelineStep_${s}`);
                const labelEl = stepEl?.querySelector('span:nth-child(2)');
                if (stepEl && labelEl && !labelEl.classList.contains('text-brand-green')) {
                    updateStepDisplay(s, 'error', 'Cancelled');
                }
            });

            showToast(STRINGS.pipeline.cancelled, 'info');
            return;
        }

        console.error('Pipeline error:', error);
        pendingPipelineRequests.delete(postId);
        setPipelineButtonsDisabled(false);
        document.getElementById('pipelineCancelProcessingBtn').classList.add('hidden');
        document.getElementById('pipelineSubmitBtn').classList.remove('hidden');
        document.getElementById('pipelineSubmitBtn').disabled = false;

        // Update all pending steps to error state (skip already-completed ones)
        allSteps.forEach(s => {
            const stepEl = document.getElementById(`pipelineStep_${s}`);
            const labelEl = stepEl?.querySelector('span:nth-child(2)');
            if (stepEl && labelEl && !labelEl.classList.contains('text-brand-green')) {
                updateStepDisplay(s, 'error', 'Failed');
            }
        });

        // Show error with retry
        const progressArea = document.getElementById('pipelineProgress');
        progressArea.innerHTML += `
            <div class="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
                <p class="text-red-400 text-sm">${DOMUtils.escapeHtml(error.message)}</p>
                <button onclick="retryPipeline()" class="mt-2 px-3 py-1 text-sm bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded transition-all">
                    Retry
                </button>
            </div>
        `;

        showToast(STRINGS.pipeline.failed, 'error');
    }
}

/**
 * Update a step's display state
 */
function updateStepDisplay(step, status, summary) {
    const stepEl = document.getElementById(`pipelineStep_${step}`);
    const summaryEl = document.getElementById(`pipelineStepSummary_${step}`);
    if (!stepEl) {return;}

    const iconContainer = stepEl.querySelector('span:first-child');
    const labelEl = stepEl.querySelector('span:nth-child(2)');

    if (status === 'success') {
        iconContainer.innerHTML = ICONS.checkmark;
        labelEl.classList.remove('text-dark-muted');
        labelEl.classList.add('text-brand-green');
    } else if (status === 'error') {
        iconContainer.innerHTML = ICONS.error;
        labelEl.classList.remove('text-dark-muted');
        labelEl.classList.add('text-red-400');
    }

    if (summaryEl && summary) {
        summaryEl.textContent = `— ${summary}`;
    }
}

/**
 * Retry the last failed pipeline request
 */
export function retryPipeline() {
    // Use saved context (works even if modal was closed and reopened)
    if (lastPipelineContext) {
        const { postId, step, feedback, chainSteps } = lastPipelineContext;

        // Restore context if needed
        currentPipelinePostId = postId;
        currentPipelineStep = step;

        // Restore form state
        document.getElementById('pipelineFeedback').value = feedback || '';
        document.getElementById('chainEditor').checked = chainSteps.includes('editor');
        document.getElementById('chainQa').checked = chainSteps.includes('qa');

        // Re-run
        submitPipeline();
    }
}

/**
 * Cancel the current pipeline request
 */
export function cancelPipeline() {
    if (pipelineAbortController) {
        pipelineAbortController.abort();
        pipelineAbortController = null;
    }
}

// ============================================================================
// Toast Notification System
// ============================================================================

/**
 * Show a toast notification
 * @param {string} message - Message to display
 * @param {string} type - 'success', 'error', or 'info'
 */
export function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) {return;}

    const colors = {
        success: 'bg-brand-green/20 border-brand-green/30 text-brand-green',
        error: 'bg-red-500/20 border-red-500/30 text-red-400',
        info: 'bg-brand-blue/20 border-brand-blue/30 text-brand-blue'
    };

    const toast = document.createElement('div');
    toast.className = `${colors[type]} border rounded-lg px-4 py-3 shadow-lg flex items-center justify-between space-x-3`;
    toast.style.cssText = 'opacity: 0; transform: translateX(20px); transition: opacity 0.3s, transform 0.3s;';
    toast.innerHTML = `
        <span class="text-sm">${DOMUtils.escapeHtml(message)}</span>
        <button onclick="this.parentElement.remove()" class="text-current opacity-60 hover:opacity-100">×</button>
    `;

    container.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateX(0)';
    });

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(20px)';
            setTimeout(() => toast.remove(), 300);
        }
    }, 5000);
}

// ============================================================================
// Setup Pipeline Modal Listeners
// ============================================================================

function setupPipelineModalListeners() {
    const modal = document.getElementById('pipelineModal');
    if (!modal || modal.dataset.listenersAttached) {return;}

    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closePipelineModal();
        }
    });

    // Close on Escape key, submit on Enter (when not in textarea)
    document.addEventListener('keydown', (e) => {
        if (modal.classList.contains('hidden')) {return;}

        if (e.key === 'Escape') {
            closePipelineModal();
        } else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
            e.preventDefault();
            const submitBtn = document.getElementById('pipelineSubmitBtn');
            if (submitBtn && !submitBtn.classList.contains('hidden') && !submitBtn.disabled) {
                submitPipeline();
            }
        }
    });

    modal.dataset.listenersAttached = 'true';
}

// Expose functions globally for onclick handlers
window.loadFootballBlogData = loadFootballBlogData;
window.toggleVisibility = toggleVisibility;
window.deletePost = deletePost;
window.generateNewPost = generateNewPost;
window.openEditModal = openEditModal;
window.closeEditModal = closeEditModal;
window.savePost = savePost;
window.toggleSettingsPanel = toggleSettingsPanel;
window.saveModelSetting = saveModelSetting;
window.saveTemperature = saveTemperature;
window.saveMinHours = saveMinHours;
window.toggleEditorMode = toggleEditorMode;
window.openPipelineModal = openPipelineModal;
window.closePipelineModal = closePipelineModal;
window.submitPipeline = submitPipeline;
window.retryPipeline = retryPipeline;
window.cancelPipeline = cancelPipeline;
window.showToast = showToast;
window.onVersionSelect = onVersionSelect;
window.clearVersionDiff = clearVersionDiff;
window.restoreVersion = restoreVersion;
window.restoreDraft = restoreDraft;
window.discardDraft = discardDraft;
window.confirmPipelineWithUnsavedChanges = confirmPipelineWithUnsavedChanges;
