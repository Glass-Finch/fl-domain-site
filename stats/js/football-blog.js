// Football Blog Module for Analytics Dashboard
// Handles loading and managing football blog posts

import { state } from './utils.js';
import { isMobile } from './table-utils.js';
import { DateUtils, DOMUtils } from '../../shared/utils.js';
import supabaseConfig from '../../js/supabase-config.js';

// Store all posts for reference
let allPosts = [];
let currentEditPostId = null;
let blogConfig = null;
let isLoading = false;

// Quill editor instance
let quillEditor = null;
let isHtmlMode = false;

// Supabase function URL (from config)
const SUPABASE_FUNCTIONS_URL = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1';

// Use shared utilities
const escapeHtml = DOMUtils.escapeHtml;
const formatDate = (dateString) => {
    if (!dateString) return '-';
    return DateUtils.formatDateWithTimezone(dateString).replace(/, \d{1,2}:\d{2}\s?(AM|PM)?/, '');
};

// Constants for truncation
const MAX_TITLE_LENGTH = 40;
const MAX_PREVIEW_LENGTH_DESKTOP = 60;
const MAX_PREVIEW_LENGTH_MOBILE = 100;

/**
 * Create a status badge HTML for post visibility
 * @param {boolean} visible - Whether the post is published
 * @returns {string} HTML string for the badge
 */
function createStatusBadge(visible) {
    return visible
        ? '<span class="px-2 py-1 text-xs bg-brand-green bg-opacity-20 text-brand-green rounded-full">Published</span>'
        : '<span class="px-2 py-1 text-xs bg-brand-orange bg-opacity-20 text-brand-orange rounded-full">Pending</span>';
}

/**
 * Truncate text to a maximum length with ellipsis
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated text
 */
function truncateText(text, maxLength) {
    if (!text) return '';
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
}

export async function loadFootballBlogData() {
    if (isLoading) return;
    isLoading = true;

    const tbody = document.getElementById('footballBlogTableBody');
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-8 text-center text-dark-muted">
                    <div class="flex items-center justify-center space-x-2">
                        <svg class="w-5 h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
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

        if (postsResult.error) throw postsResult.error;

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

function displayPostsTable(posts) {
    const tbody = document.getElementById('footballBlogTableBody');
    if (!tbody) return;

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
                        Delete
                    </button>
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
                <td class="px-4 py-3 text-center text-sm text-dark-muted">${post.version || 1}</td>
                <td class="px-4 py-3 text-center">
                    <div class="flex items-center justify-center space-x-1">
                        <button onclick="toggleVisibility(${post.id}, ${post.visible})" class="px-2 py-1 text-xs ${post.visible ? 'bg-brand-orange/20 text-brand-orange hover:bg-brand-orange/30' : 'bg-brand-green/20 text-brand-green hover:bg-brand-green/30'} rounded transition-all" title="${post.visible ? 'Hide post' : 'Approve post'}">
                            ${post.visible ? 'Hide' : 'Approve'}
                        </button>
                        <button onclick="openEditModal(${post.id})" class="px-2 py-1 text-xs bg-dark-border hover:bg-dark-elevated text-white rounded transition-all" title="Edit post">
                            Edit
                        </button>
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

        if (error) throw error;

        // Reload data
        await loadFootballBlogData();
    } catch (error) {
        console.error('Error toggling visibility:', error);
        alert('Failed to update post visibility');
    }
}

// Delete post with confirmation
export async function deletePost(postId) {
    if (!confirm('Are you sure you want to delete this post? This cannot be undone.')) {
        return;
    }

    try {
        const { error } = await state.supabase
            .from('seahawks_posts')
            .delete()
            .eq('id', postId);

        if (error) throw error;

        // Reload data
        await loadFootballBlogData();
    } catch (error) {
        console.error('Error deleting post:', error);
        alert('Failed to delete post');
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
            <svg class="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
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
            alert('Post generated successfully!');
        } else if (result.status === 'skipped') {
            alert(`Post generation skipped: ${result.reason || 'Unknown reason'}`);
        } else {
            throw new Error(result.error || 'Unknown error');
        }
    } catch (error) {
        console.error('Error generating post:', error);
        alert('Failed to generate post: ' + error.message);
    } finally {
        // Restore button
        btn.disabled = false;
        btn.innerHTML = originalContent;
    }
}

// Initialize Quill editor (called once)
function initQuillEditor() {
    if (quillEditor) return;

    const editorContainer = document.getElementById('editPostContentEditor');
    if (!editorContainer || !window.Quill) return;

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
    if (!post) return;

    currentEditPostId = postId;

    // Populate form fields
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
    viewLink.href = `https://fucktheseahawks.com/updates/posts/${post.slug}`;

    // Show modal
    document.getElementById('editPostModal').classList.remove('hidden');
}

// Close edit modal
export function closeEditModal() {
    document.getElementById('editPostModal').classList.add('hidden');
    currentEditPostId = null;
}

// Setup modal event listeners (called once on first load)
function setupModalListeners() {
    const modal = document.getElementById('editPostModal');
    if (!modal || modal.dataset.listenersAttached) return;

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

    modal.dataset.listenersAttached = 'true';
}

// Save post
export async function savePost() {
    if (!currentEditPostId) return;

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
            .eq('id', currentEditPostId);

        if (error) throw error;

        // Close modal and reload data
        closeEditModal();
        await loadFootballBlogData();

    } catch (error) {
        console.error('Error saving post:', error);
        alert('Failed to save post');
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
    if (!blogConfig) return;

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

        if (fetchError) throw fetchError;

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

        if (updateError) throw updateError;

        // Visual feedback
        showSaveSuccess();

    } catch (error) {
        console.error('Error updating config:', error);
        alert('Failed to save setting');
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
