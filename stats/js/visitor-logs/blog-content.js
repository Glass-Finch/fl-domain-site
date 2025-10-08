// Blog Content & Comment Management Module
// Handles blog posts, comments, author mappings, and content viewing

import supabaseConfig from '../../../js/supabase-config.js';

// Module will receive state and dependencies from parent
let moduleState = {};

/**
 * Initialize the module with required dependencies
 * @param {object} state - Visitor logs module state
 * @param {function} escapeHtml - HTML escaping function
 * @param {function} updateDataSourceStatus - Data source status updater
 */
export function initializeBlogContent(state, escapeHtml, updateDataSourceStatus) {
    moduleState.state = state;
    moduleState.escapeHtml = escapeHtml;
    moduleState.updateDataSourceStatus = updateDataSourceStatus;

    // Initialize comment tracking UI
    initializeCommentTracking();

    // Note: Author mappings UI is initialized separately in visitor-logs.js
}

// ============================================================================
// TIMESTAMP UTILITIES
// ============================================================================

/**
 * Parse date and time with timezone
 */
function parseTimestampWithTZ(dateStr, timeStr, timezone = 'PT') {
    // Combine date and time
    const dateTimeStr = `${dateStr} ${timeStr}`;

    // Map timezone abbreviations to IANA timezone names
    const timezoneMap = {
        'PT': 'America/Los_Angeles',
        'CT': 'America/Chicago',
        'ET': 'America/New_York',
        'MT': 'America/Denver'
    };

    const ianaTimezone = timezoneMap[timezone] || timezone;

    // Parse the date/time string
    const date = new Date(dateTimeStr);

    if (isNaN(date.getTime())) {
        throw new Error(`Invalid date/time: ${dateTimeStr}`);
    }

    // Get the timezone offset for this date
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: ianaTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });

    return date;
}

/**
 * Format date for CT display
 */
function formatCT(date) {
    const ctDate = new Date(date.toLocaleString('en-US', { timeZone: 'America/Chicago' }));
    const hours = ctDate.getHours();
    const minutes = ctDate.getMinutes();
    const ampm = hours >= 12 ? 'pm' : 'am';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${String(minutes).padStart(2, '0')}${ampm}`;
}

/**
 * Format date for PT display
 */
function formatPT(date) {
    const ptDate = new Date(date.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    const hours = ptDate.getHours();
    const minutes = ptDate.getMinutes();
    const ampm = hours >= 12 ? 'pm' : 'am';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${String(minutes).padStart(2, '0')}${ampm}`;
}

// ============================================================================
// COMMENT TRACKING
// ============================================================================

function initializeCommentTracking() {
    console.log('Setting up comment tracking event listeners...');

    // Add single comment button
    const addCommentBtn = document.getElementById('add-comment-btn');
    if (addCommentBtn) {
        addCommentBtn.addEventListener('click', handleAddSingleComment);
        console.log('Add comment button wired');
    }

    // Bulk import button
    const bulkImportBtn = document.getElementById('bulk-import-comments-btn');
    if (bulkImportBtn) {
        bulkImportBtn.addEventListener('click', handleBulkImportComments);
        console.log('Bulk import button wired');
    }

    // Load initial data
    loadCommentsList();
    loadBlogPostsDropdown();
}

/**
 * Load blog posts dropdown
 */
async function loadBlogPostsDropdown() {
    const select = document.getElementById('comment-post-url');
    if (!select) return;

    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('blog_posts')
            .select('url, title')
            .order('published_at', { ascending: false })
            .limit(100);

        if (error) throw error;

        select.innerHTML = '<option value="">Select a blog post (optional)</option>' +
            (data || []).map(post =>
                `<option value="${post.url}">${post.title}</option>`
            ).join('');
    } catch (err) {
        console.error('Error loading blog posts dropdown:', err);
    }
}

/**
 * Handle single comment addition
 */
async function handleAddSingleComment() {
    const dateInput = document.getElementById('comment-date');
    const timeInput = document.getElementById('comment-time');
    const timezoneInput = document.getElementById('comment-timezone');
    const commentTextInput = document.getElementById('comment-text');
    const postUrlInput = document.getElementById('comment-post-url');

    if (!dateInput.value || !timeInput.value) {
        alert('Please enter both date and time');
        return;
    }

    try {
        const supabase = await supabaseConfig.getClient();
        const timezone = timezoneInput?.value || 'CT';
        const timestamp = parseTimestampWithTZ(dateInput.value, timeInput.value, timezone);
        const dateOnly = dateInput.value;
        const commentText = commentTextInput?.value?.trim() || null;
        const postUrl = postUrlInput?.value?.trim() || null;

        // Insert into database
        const { error } = await supabase
            .from('frank_comments')
            .insert({
                comment_timestamp: timestamp.toISOString(),
                date: dateOnly,
                comment_text: commentText,
                post_url: postUrl
            })
            .select();

        if (error) {
            if (error.code === '23505') {
                alert('This comment timestamp already exists');
            } else {
                throw error;
            }
            return;
        }

        // Clear inputs
        dateInput.value = '';
        timeInput.value = '';
        if (commentTextInput) commentTextInput.value = '';
        if (postUrlInput) postUrlInput.value = '';

        // Reload list
        await loadCommentsList();

        alert('Comment added successfully!');
    } catch (err) {
        console.error('Error adding comment:', err);
        alert('Error adding comment: ' + err.message);
    }
}

/**
 * Handle bulk comment import
 */
async function handleBulkImportComments() {
    const textarea = document.getElementById('bulk-comments-input');
    if (!textarea || !textarea.value.trim()) {
        alert('Please paste comment data');
        return;
    }

    try {
        const supabase = await supabaseConfig.getClient();
        const lines = textarea.value.trim().split('\n');
        const comments = [];

        for (const line of lines) {
            if (!line.trim()) continue;

            // Expected format: DATE\tTIME\tCOMMENT_TEXT\tPOST_URL
            const parts = line.split('\t');
            if (parts.length < 2) continue;

            const date = parts[0].trim();
            const time = parts[1].trim();
            const commentText = parts[2]?.trim() || null;
            const postUrl = parts[3]?.trim() || null;

            const timestamp = parseTimestampWithTZ(date, time, 'PT');

            comments.push({
                comment_timestamp: timestamp.toISOString(),
                date: date,
                comment_text: commentText,
                post_url: postUrl
            });
        }

        if (comments.length === 0) {
            alert('No valid comments found in input');
            return;
        }

        // Insert all comments
        const { error } = await supabase
            .from('frank_comments')
            .insert(comments);

        if (error) throw error;

        textarea.value = '';
        await loadCommentsList();

        alert(`Successfully imported ${comments.length} comments!`);
    } catch (err) {
        console.error('Error bulk importing comments:', err);
        alert('Error importing comments: ' + err.message);
    }
}

/**
 * Load comments list
 */
export async function loadCommentsList() {
    const tbody = document.getElementById('comments-list-body');
    if (!tbody) return;

    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('frank_comments')
            .select('*')
            .order('comment_timestamp', { ascending: false })
            .limit(100);

        if (error) throw error;

        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="analytics-table-td text-center text-dark-muted">No comments yet</td></tr>';
            return;
        }

        tbody.innerHTML = data.map(comment => {
            const timestamp = new Date(comment.comment_timestamp);
            const dateStr = timestamp.toLocaleDateString();
            const timeStr = timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            return `
                <tr>
                    <td class="analytics-table-td">${dateStr} ${timeStr}</td>
                    <td class="analytics-table-td">${moduleState.escapeHtml(comment.comment_text || '-')}</td>
                    <td class="analytics-table-td">
                        ${comment.post_url ? `<a href="${moduleState.escapeHtml(comment.post_url)}" target="_blank" class="text-brand-blue hover:underline text-xs">Link</a>` : '-'}
                    </td>
                    <td class="analytics-table-td-center">
                        <button onclick="deleteComment('${comment.id}')" class="text-error hover:text-red-400 text-xs">Delete</button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('Error loading comments:', err);
        tbody.innerHTML = '<tr><td colspan="4" class="analytics-table-td text-center text-error">Error loading comments</td></tr>';
    }
}

// ============================================================================
// BLOG POSTS
// ============================================================================

/**
 * Load blog posts table
 */
export async function loadBlogPosts() {
    const tbody = document.getElementById('blog-posts-body');
    if (!tbody) return;

    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('blog_posts')
            .select('*')
            .order('published_at', { ascending: false })
            .limit(50);

        if (error) throw error;

        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="analytics-table-td text-center text-dark-muted">No blog posts yet. Click "Sync WordPress & Recalculate" to import posts.</td></tr>';
            return;
        }

        // Get visit counts for each post if snapshot is selected
        let visitCounts = {};
        if (moduleState.state.currentSnapshotId) {
            const { data: events } = await supabase
                .from('visitor_log_events')
                .select('landed_url')
                .eq('snapshot_id', moduleState.state.currentSnapshotId);

            if (events) {
                events.forEach(event => {
                    const url = event.landed_url;
                    visitCounts[url] = (visitCounts[url] || 0) + 1;
                });
            }
        }

        tbody.innerHTML = data.map(post => {
            const publishedDate = new Date(post.published_at);
            const dateStr = publishedDate.toLocaleDateString();
            const visits = visitCounts[post.url] || 0;

            return `
                <tr>
                    <td class="analytics-table-td">${dateStr}</td>
                    <td class="analytics-table-td">
                        <a href="${moduleState.escapeHtml(post.url)}" target="_blank" class="text-brand-blue hover:underline">${moduleState.escapeHtml(post.title)}</a>
                    </td>
                    <td class="analytics-table-td">${moduleState.escapeHtml(post.author || '-')}</td>
                    <td class="analytics-table-td-center">${post.comment_count}</td>
                    <td class="analytics-table-td-center ${visits > 0 ? 'text-brand-green font-medium' : ''}">${visits}</td>
                    <td class="analytics-table-td-center">
                        <button onclick="window.blogContent.viewPostDetails('${post.id}')" class="px-2 py-1 bg-brand-purple hover:bg-purple-600 text-white text-xs rounded transition-colors">
                            View
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('Error loading blog posts:', err);
        tbody.innerHTML = '<tr><td colspan="6" class="analytics-table-td text-center text-error">Error loading blog posts</td></tr>';
    }
}

/**
 * View post details (exposed globally for onclick)
 */
export async function viewPostDetails(postId) {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('blog_posts')
            .select('*')
            .eq('id', postId)
            .single();

        if (error) throw error;

        // Create a simple modal with post details
        const modal = `
            <div class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4" id="post-details-modal">
                <div class="bg-dark-surface border border-dark-border rounded-xl p-6 max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                    <div class="flex items-start justify-between mb-4">
                        <h3 class="text-xl font-semibold text-white">${moduleState.escapeHtml(data.title)}</h3>
                        <button onclick="document.getElementById('post-details-modal').remove()" class="text-dark-muted hover:text-white">
                            ✕
                        </button>
                    </div>
                    <div class="space-y-3 text-sm">
                        <div><span class="text-dark-muted">Author:</span> <span class="text-white">${moduleState.escapeHtml(data.author || '-')}</span></div>
                        <div><span class="text-dark-muted">Published:</span> <span class="text-white">${new Date(data.published_at).toLocaleString()}</span></div>
                        <div><span class="text-dark-muted">Comments:</span> <span class="text-white">${data.comment_count}</span></div>
                        <div><span class="text-dark-muted">URL:</span> <a href="${moduleState.escapeHtml(data.url)}" target="_blank" class="text-brand-blue hover:underline break-all">${moduleState.escapeHtml(data.url)}</a></div>
                        ${data.excerpt ? `<div class="pt-2"><span class="text-dark-muted">Excerpt:</span><div class="text-white mt-2">${data.excerpt}</div></div>` : ''}
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modal);
    } catch (err) {
        console.error('Error loading post details:', err);
        alert('Error loading post details: ' + err.message);
    }
}

// Continue in next part...
