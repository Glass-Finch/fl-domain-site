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
 * Format timestamp in specified timezone
 * @param {Date|string} date - Date object or ISO string
 * @param {string} timezone - 'CT' or 'PT'
 * @param {string} format - 'time', 'date', 'datetime', 'full' (default: 'time')
 * @returns {string} Formatted timestamp
 */
export function formatTimezone(date, timezone = 'CT', format = 'time') {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    const timezoneMap = {
        'CT': 'America/Chicago',
        'PT': 'America/Los_Angeles'
    };
    const ianaTimezone = timezoneMap[timezone] || 'America/Chicago';

    // Helper to extract time components in target timezone (handles DST correctly)
    const getTimeComponents = () => {
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: ianaTimezone,
            hour: 'numeric',
            minute: '2-digit',
            hour12: false
        });
        const parts = formatter.formatToParts(dateObj);
        const hour = parseInt(parts.find(p => p.type === 'hour').value);
        const minute = parts.find(p => p.type === 'minute').value;
        return { hour, minute };
    };

    if (format === 'time') {
        // Just time: "3:45pm"
        const { hour, minute } = getTimeComponents();
        const ampm = hour >= 12 ? 'pm' : 'am';
        const displayHours = hour % 12 || 12;
        return `${displayHours}:${minute}${ampm}`;
    } else if (format === 'date') {
        // Just date: "10/9/2025"
        return dateObj.toLocaleDateString('en-US', { timeZone: ianaTimezone });
    } else if (format === 'datetime') {
        // Date and time: "10/9/2025, 3:45pm"
        const dateStr = dateObj.toLocaleDateString('en-US', { timeZone: ianaTimezone });
        const { hour, minute } = getTimeComponents();
        const ampm = hour >= 12 ? 'pm' : 'am';
        const displayHours = hour % 12 || 12;
        const timeStr = `${displayHours}:${minute}${ampm}`;
        return `${dateStr}, ${timeStr}`;
    } else if (format === 'full') {
        // Full with timezone: "10/9/2025, 3:45pm CT"
        const dateStr = dateObj.toLocaleDateString('en-US', { timeZone: ianaTimezone });
        const { hour, minute } = getTimeComponents();
        const ampm = hour >= 12 ? 'pm' : 'am';
        const displayHours = hour % 12 || 12;
        const timeStr = `${displayHours}:${minute}${ampm}`;
        return `${dateStr}, ${timeStr} ${timezone}`;
    }
}

/**
 * Format date for CT display (legacy, use formatTimezone instead)
 */
function formatCT(date) {
    return formatTimezone(date, 'CT', 'time');
}

/**
 * Format date for PT display (legacy, use formatTimezone instead)
 */
function formatPT(date) {
    return formatTimezone(date, 'PT', 'time');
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

// ============================================================================
// AUTHOR NAME MAPPINGS
// ============================================================================

/**
 * Load author name mappings from database
 */
export async function loadAuthorMappings() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error} = await supabase
            .from('author_name_mappings')
            .select('*')
            .order('person_type', { ascending: true });

        if (error) throw error;

        const makiNames = data?.filter(m => m.person_type === 'maki') || [];
        const frankNames = data?.filter(m => m.person_type === 'frank') || [];

        // Update data source card count
        const countDisplay = document.getElementById('author-mappings-count');
        if (countDisplay) {
            const total = data?.length || 0;
            countDisplay.textContent = `${total} names mapped (${makiNames.length} Maki, ${frankNames.length} Frank)`;
        }

        renderAuthorNames('maki-names-list', makiNames);
        renderAuthorNames('frank-names-list', frankNames);
    } catch (err) {
        console.error('Error loading author mappings:', err);
    }
}

/**
 * Render author names list in UI
 */
function renderAuthorNames(containerId, names) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (names.length === 0) {
        container.innerHTML = '<p class="text-dark-muted text-sm">No names mapped yet</p>';
        return;
    }

    container.innerHTML = names.map(mapping => `
        <div class="flex items-center justify-between bg-dark-elevated px-3 py-2 rounded-lg">
            <span class="text-white text-sm">${moduleState.escapeHtml(mapping.author_name)}</span>
            <button onclick="deleteAuthorMapping('${mapping.id}')" class="text-error hover:text-red-400 transition-colors">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
            </button>
        </div>
    `).join('');
}

/**
 * Add author name mapping
 */
async function addAuthorMapping(name, personType) {
    if (!name || !name.trim()) {
        alert('Please enter a name');
        return;
    }

    try {
        const supabase = await supabaseConfig.getClient();
        const { error } = await supabase
            .from('author_name_mappings')
            .insert({
                author_name: name.trim(),
                person_type: personType,
            });

        if (error) {
            if (error.code === '23505') {
                alert('This name is already mapped');
            } else {
                throw error;
            }
            return;
        }

        // Reload mappings
        await loadAuthorMappings();

        // Re-process any existing comments with this name
        await reprocessCommentsByAuthor(name.trim(), personType);

        console.log('Author mapping added successfully');
    } catch (err) {
        console.error('Error adding author mapping:', err);
        alert('Error adding mapping: ' + err.message);
    }
}

/**
 * Delete author mapping (exposed globally for onclick handlers)
 */
window.deleteAuthorMapping = async function(mappingId) {
    if (!confirm('Remove this name mapping?')) return;

    try {
        const supabase = await supabaseConfig.getClient();
        const { error } = await supabase
            .from('author_name_mappings')
            .delete()
            .eq('id', mappingId);

        if (error) throw error;

        await loadAuthorMappings();
    } catch (err) {
        console.error('Error deleting mapping:', err);
        alert('Error deleting mapping');
    }
};

/**
 * Re-process blog comments for a specific author
 */
async function reprocessCommentsByAuthor(authorName, personType) {
    try {
        const supabase = await supabaseConfig.getClient();
        const updateData = {
            is_maki: personType === 'maki',
            is_frank: personType === 'frank',
        };

        await supabase
            .from('blog_comments')
            .update(updateData)
            .ilike('author_name', authorName);

        console.log(`Re-processed comments for ${authorName}`);
    } catch (err) {
        console.error('Error re-processing comments:', err);
    }
}

/**
 * Initialize author mapping UI
 */
export function initializeAuthorMappings() {
    const addMakiBtn = document.getElementById('add-maki-name-btn');
    const addFrankBtn = document.getElementById('add-frank-name-btn');
    const makiInput = document.getElementById('new-maki-name');
    const frankInput = document.getElementById('new-frank-name');

    if (addMakiBtn && makiInput) {
        addMakiBtn.addEventListener('click', async () => {
            await addAuthorMapping(makiInput.value, 'maki');
            makiInput.value = '';
        });
        makiInput.addEventListener('keypress', async (e) => {
            if (e.key === 'Enter') {
                await addAuthorMapping(makiInput.value, 'maki');
                makiInput.value = '';
            }
        });
    }

    if (addFrankBtn && frankInput) {
        addFrankBtn.addEventListener('click', async () => {
            await addAuthorMapping(frankInput.value, 'frank');
            frankInput.value = '';
        });
        frankInput.addEventListener('keypress', async (e) => {
            if (e.key === 'Enter') {
                await addAuthorMapping(frankInput.value, 'frank');
                frankInput.value = '';
            }
        });
    }

    // Load initial mappings
    loadAuthorMappings();
}

/**
 * Load comment statistics (Frank/Maki/Unmatched counts)
 */
export async function loadCommentStats() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('blog_comments')
            .select('is_maki, is_frank');

        if (error) throw error;

        const total = data?.length || 0;
        const maki = data?.filter(c => c.is_maki).length || 0;
        const frank = data?.filter(c => c.is_frank).length || 0;
        const unmatched = data?.filter(c => !c.is_maki && !c.is_frank).length || 0;

        // Update card #3 display elements
        const makiDisplay = document.getElementById('maki-comments-display');
        const frankDisplay = document.getElementById('frank-comments-display');
        const unmatchedDisplay = document.getElementById('unmatched-authors-display');

        if (makiDisplay) makiDisplay.textContent = `${maki} Maki`;
        if (frankDisplay) frankDisplay.textContent = `${frank} Frank`;
        if (unmatchedDisplay) unmatchedDisplay.textContent = `${unmatched} Unmatched`;

        // Also update old IDs if they exist (for backwards compatibility)
        const oldComments = document.getElementById('comments-found');
        const oldMaki = document.getElementById('maki-comments-count');
        const oldFrank = document.getElementById('frank-comments-count');
        const oldUnmatched = document.getElementById('unmatched-authors-count');

        if (oldComments) oldComments.textContent = total;
        if (oldMaki) oldMaki.textContent = maki;
        if (oldFrank) oldFrank.textContent = frank;
        if (oldUnmatched) oldUnmatched.textContent = unmatched;
    } catch (err) {
        console.error('Error loading comment stats:', err);
    }
}

/**
 * Load unmatched authors list
 */
export async function loadUnmatchedAuthors() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('blog_comments')
            .select('author_name')
            .eq('is_maki', false)
            .eq('is_frank', false);

        if (error) throw error;

        // Count occurrences
        const authorCounts = {};
        data?.forEach(comment => {
            const name = comment.author_name;
            authorCounts[name] = (authorCounts[name] || 0) + 1;
        });

        const unmatchedList = document.getElementById('unmatched-authors-list-new');
        const unmatchedPanel = document.getElementById('unmatched-authors-panel-new');

        if (!unmatchedList || !unmatchedPanel) {
            console.log('Unmatched authors elements not found, skipping update');
            return;
        }

        if (Object.keys(authorCounts).length === 0) {
            unmatchedPanel.classList.add('hidden');
            return;
        }

        unmatchedPanel.classList.remove('hidden');

        unmatchedList.innerHTML = Object.entries(authorCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => `
                <div class="flex items-center justify-between bg-dark-surface px-3 py-2 rounded-lg border border-dark-border">
                    <div>
                        <span class="text-white font-medium">${moduleState.escapeHtml(name)}</span>
                        <span class="text-dark-muted text-sm ml-2">(${count} comment${count > 1 ? 's' : ''})</span>
                    </div>
                    <div class="flex space-x-2">
                        <button data-author="${moduleState.escapeHtml(name)}" class="map-to-maki-btn px-3 py-1 bg-brand-purple hover:bg-purple-600 text-white text-xs rounded transition-colors">
                            Map to Maki
                        </button>
                        <button data-author="${moduleState.escapeHtml(name)}" class="map-to-frank-btn px-3 py-1 bg-brand-blue hover:bg-blue-600 text-white text-xs rounded transition-colors">
                            Map to Frank
                        </button>
                    </div>
                </div>
            `).join('');
    } catch (err) {
        console.error('Error loading unmatched authors:', err);
    }
}

/**
 * Map author to Maki (exposed globally for event delegation)
 */
window.mapToMaki = async function(authorName) {
    await addAuthorMapping(authorName, 'maki');
    await loadUnmatchedAuthors();
    await loadCommentStats();
};

/**
 * Map author to Frank (exposed globally for event delegation)
 */
window.mapToFrank = async function(authorName) {
    await addAuthorMapping(authorName, 'frank');
    await loadUnmatchedAuthors();
    await loadCommentStats();
};
