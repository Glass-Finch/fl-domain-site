// Blog View Module
// Handles blog posts and comments viewing UI (accordion, timezone toggles)

import { DateUtils, DOMUtils } from '../../../shared/utils.js';

const escapeHtml = DOMUtils.escapeHtml;

// Module state - will be initialized with supabase client and global state reference
const moduleState = {
    supabase: null,
    globalState: null
};

/**
 * Initialize blog view module
 * @param {object} supabase - Supabase client
 * @param {object} globalState - Global state reference
 */
export function initializeBlogView(supabase, globalState) {
    moduleState.supabase = supabase;
    moduleState.globalState = globalState;

    initializeScrapingUI();
}

/**
 * Initialize scraping UI (View Posts button, timezone toggles, author mapping buttons)
 */
function initializeScrapingUI() {
    console.log('Setting up scraping button event listeners...');

    // View blog data button
    const viewBlogDataBtn = document.getElementById('view-blog-data-btn');
    if (viewBlogDataBtn) {
        viewBlogDataBtn.addEventListener('click', toggleBlogDataView);
        console.log('View blog data button wired');
    }

    // Timezone toggle buttons
    const tzPtBtn = document.getElementById('blog-tz-pt');
    const tzCtBtn = document.getElementById('blog-tz-ct');
    if (tzPtBtn && tzCtBtn) {
        tzPtBtn.addEventListener('click', () => setBlogTimezone('America/Los_Angeles', tzPtBtn, tzCtBtn));
        tzCtBtn.addEventListener('click', () => setBlogTimezone('America/Chicago', tzCtBtn, tzPtBtn));
        console.log('Blog timezone toggle buttons wired');
    }

    // Unmatched authors - use event delegation instead of inline onclick
    document.addEventListener('click', async (e) => {
        if (e.target.closest('.map-to-maki-btn')) {
            const authorName = e.target.closest('.map-to-maki-btn').dataset.author;
            await window.mapToMaki(authorName);
        } else if (e.target.closest('.map-to-frank-btn')) {
            const authorName = e.target.closest('.map-to-frank-btn').dataset.author;
            await window.mapToFrank(authorName);
        }
    });
}

/**
 * Set blog timezone and refresh display
 * @param {string} timezone - IANA timezone string
 * @param {HTMLElement} activeBtn - Active button element
 * @param {HTMLElement} inactiveBtn - Inactive button element
 */
export function setBlogTimezone(timezone, activeBtn, inactiveBtn) {
    // Update global state
    moduleState.globalState.selectedTimezone = timezone;

    // Update button styles
    activeBtn.classList.add('bg-brand-blue', 'text-white');
    activeBtn.classList.remove('text-dark-text');
    inactiveBtn.classList.remove('bg-brand-blue', 'text-white');
    inactiveBtn.classList.add('text-dark-text');

    // Reload posts with comments if visible
    const viewDiv = document.getElementById('blog-data-view');
    if (viewDiv && !viewDiv.classList.contains('hidden')) {
        loadPostsWithComments();
    }
}

/**
 * Toggle blog data view visibility
 */
export async function toggleBlogDataView() {
    const viewDiv = document.getElementById('blog-data-view');
    const btn = document.getElementById('view-blog-data-btn');

    if (!viewDiv) {return;}

    if (viewDiv.classList.contains('hidden')) {
        // Show and load data
        viewDiv.classList.remove('hidden');
        btn.querySelector('span').textContent = 'Hide Posts & Comments';
        await loadPostsWithComments();
    } else {
        // Hide
        viewDiv.classList.add('hidden');
        btn.querySelector('span').textContent = 'View Posts & Comments';
    }
}

/**
 * Load posts with comments (accordion view)
 */
export async function loadPostsWithComments() {
    const container = document.getElementById('posts-with-comments-list');
    if (!container) {return;}

    try {
        // Fetch all blog posts with comment counts
        const { data: posts, error: postsError } = await moduleState.supabase
            .from('blog_posts')
            .select('*')
            .order('published_at', { ascending: false });

        if (postsError) {throw postsError;}

        if (!posts || posts.length === 0) {
            container.innerHTML = '<p class="text-dark-muted text-sm">No blog posts found. Sync blog data first.</p>';
            return;
        }

        // Render posts as accordion
        container.innerHTML = posts.map(post => {
            const postContentEncoded = btoa(unescape(encodeURIComponent(post.content || '')));

            return `
            <div class="border border-dark-border rounded-lg overflow-hidden">
                <button class="post-accordion-btn w-full text-left px-4 py-3 bg-dark-surface hover:bg-dark-elevated transition-colors flex items-center justify-between" data-post-id="${post.post_id}" data-content="${postContentEncoded}">
                    <div class="flex-1">
                        <h5 class="text-white font-medium">${escapeHtml(post.title)}</h5>
                        <p class="text-dark-muted text-xs mt-1">
                            ${escapeHtml(post.author || 'Unknown')} • ${DateUtils.formatDateWithTimezone(post.published_at, moduleState.globalState.selectedTimezone)} •
                            <span class="text-brand-blue">${post.comment_count || 0} comments</span>
                        </p>
                    </div>
                    <svg class="w-5 h-5 text-dark-muted transform transition-transform post-accordion-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                </button>
                <div class="post-content-container hidden px-4 py-3 bg-dark-elevated border-t border-dark-border">
                    <p class="text-dark-muted text-sm">Loading...</p>
                </div>
            </div>
            `;
        }).join('');

        // Add click handlers for accordion
        container.querySelectorAll('.post-accordion-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const postId = btn.dataset.postId;
                const postContentEncoded = btn.dataset.content;
                const postContent = decodeURIComponent(escape(atob(postContentEncoded)));
                const contentContainer = btn.nextElementSibling;
                const icon = btn.querySelector('.post-accordion-icon');

                if (contentContainer.classList.contains('hidden')) {
                    // Expand and load post content + comments
                    contentContainer.classList.remove('hidden');
                    icon.style.transform = 'rotate(180deg)';
                    await loadPostContentAndComments(postId, postContent, contentContainer);
                } else {
                    // Collapse
                    contentContainer.classList.add('hidden');
                    icon.style.transform = 'rotate(0deg)';
                }
            });
        });

    } catch (err) {
        console.error('Error loading posts with comments:', err);
        container.innerHTML = '<p class="text-error text-sm">Error loading data</p>';
    }
}

/**
 * Load post content and comments into container
 * @param {string} postId - Post ID
 * @param {string} postContent - HTML content of the post
 * @param {HTMLElement} container - Container element
 */
async function loadPostContentAndComments(postId, postContent, container) {
    try {
        // Display full post content with HTML formatting
        let html = '<div class="space-y-4">';

        if (postContent) {
            html += `
                <div class="bg-dark-surface p-4 rounded-lg border border-dark-border">
                    <h4 class="text-white font-medium mb-3">Post Content</h4>
                    <div class="text-dark-text prose prose-invert max-w-none blog-post-content">${postContent}</div>
                </div>
            `;
        }

        // Load comments
        const { data: comments, error } = await moduleState.supabase
            .from('blog_comments')
            .select('*')
            .eq('post_id', postId)
            .order('comment_date', { ascending: true });

        if (error) {throw error;}

        html += '<div class="bg-dark-surface p-4 rounded-lg border border-dark-border">';
        html += `<h4 class="text-white font-medium mb-3">Comments (${comments?.length || 0})</h4>`;

        if (!comments || comments.length === 0) {
            html += '<p class="text-dark-muted text-sm">No comments yet</p>';
        } else {
            html += '<div class="space-y-3">' + comments.map(comment => {
                const badge = comment.is_maki ? '<span class="px-2 py-0.5 bg-brand-purple text-white text-xs rounded">Maki</span>' :
                             comment.is_frank ? '<span class="px-2 py-0.5 bg-brand-blue text-white text-xs rounded">Frank</span>' :
                             '<span class="px-2 py-0.5 bg-warning text-black text-xs rounded">Unmatched</span>';

                const parentIndicator = comment.parent_comment_id ? '<span class="text-dark-muted text-xs">↳ Reply</span>' : '';

                return `
                    <div class="pl-${comment.parent_comment_id ? '6' : '0'} border-l-2 ${comment.parent_comment_id ? 'border-dark-border' : 'border-transparent'}">
                        <div class="bg-dark-bg p-3 rounded-lg">
                            <div class="flex items-center justify-between mb-2">
                                <div class="flex items-center space-x-2">
                                    ${badge}
                                    <span class="text-white text-sm font-medium">${escapeHtml(comment.author_name)}</span>
                                    ${parentIndicator}
                                </div>
                                <span class="text-dark-muted text-xs">${DateUtils.formatDateWithTimezone(comment.comment_date, moduleState.globalState.selectedTimezone)}</span>
                            </div>
                            <div class="text-dark-text text-sm prose prose-invert max-w-none blog-comment-content">${comment.comment_text}</div>
                        </div>
                    </div>
            `;
            }).join('') + '</div>';
        }

        html += '</div>'; // Close comments container
        html += '</div>'; // Close main container

        container.innerHTML = html;

    } catch (err) {
        console.error('Error loading post content and comments:', err);
        container.innerHTML = '<p class="text-error text-sm">Error loading content</p>';
    }
}
