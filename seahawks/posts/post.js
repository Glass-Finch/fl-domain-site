/**
 * Individual Post Page Module
 * Loads and renders a single post by slug for admin preview purposes
 */

import { getSupabase, formatDate, estimateReadTime, escapeHtml } from '../utils.js';
import { DOMAIN_ROUTING_CONFIG } from '/config/domain-routing-config.js';

// Config values (no fallbacks)
const SEAHAWKS_PATH = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
const SEAHAWKS_DOMAIN = DOMAIN_ROUTING_CONFIG.domains.seahawks;
const SITE_DISPLAY_DOMAIN = DOMAIN_ROUTING_CONFIG.stylized_domains[SEAHAWKS_DOMAIN];

/**
 * Extract slug from URL path
 * @returns {string|null} Post slug or null if not found
 */
export function getSlugFromPath() {
    const path = window.location.pathname;
    // Build regex from config path to match posts URL pattern
    const escapedPath = SEAHAWKS_PATH.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`${escapedPath}posts/([^/]+)`);
    const match = path.match(regex);
    return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Show 404 not found state
 */
function showNotFound() {
    document.title = `Post Not Found | ${SITE_DISPLAY_DOMAIN}`;
    const container = document.getElementById('post-container');
    if (container) {
        container.innerHTML = `
            <div class="post-not-found">
                <h1>Post Not Found</h1>
                <p>The post you're looking for doesn't exist or may have been removed.</p>
                <a href="${SEAHAWKS_PATH}" class="back-link">← Back to Blog</a>
            </div>
        `;
    }
}

/**
 * Show visibility notice for unpublished posts
 * @param {boolean} visible - Post visibility status
 */
function showVisibilityNotice(visible) {
    const notice = document.getElementById('visibility-notice');
    if (notice && !visible) {
        notice.classList.remove('hidden');
    }
}

/**
 * Render post content
 * @param {Object} post - Post data from database
 */
export function renderPost(post) {
    document.title = `${post.title} | ${SITE_DISPLAY_DOMAIN}`;
    showVisibilityNotice(post.visible);

    const container = document.getElementById('post-container');
    if (!container) {return;}

    const dateInfo = formatDate(post.published_at || post.created_at);
    const readTime = estimateReadTime(post.content || '');

    const featuredImageHtml = post.featured_media?.url ? `
        <figure class="post-featured-image">
            <img src="${escapeHtml(post.featured_media.url)}"
                 alt="${escapeHtml(post.featured_media.caption || post.title)}"
                 loading="eager">
            ${post.featured_media.caption ? `
                <figcaption>${escapeHtml(post.featured_media.caption)}</figcaption>
            ` : ''}
        </figure>
    ` : '';

    container.innerHTML = `
        <header class="post-header">
            <h1 class="post-title">${escapeHtml(post.title)}</h1>
            <div class="post-meta">
                <span class="post-date" title="${dateInfo.exact}">${dateInfo.relative}</span>
                <span class="post-separator">•</span>
                <span class="post-read-time">${readTime}</span>
            </div>
        </header>
        ${featuredImageHtml}
        <div class="post-full-content">
            ${post.content || '<p>No content available.</p>'}
        </div>
    `;
}

/**
 * Load post from database by slug
 * @param {string} slug - Post slug
 * @returns {Promise<Object|null>} Post data or null if not found
 */
export async function loadPost(slug) {
    const supabase = await getSupabase();
    if (!supabase) {
        console.error('Failed to initialize Supabase');
        return null;
    }

    const { data, error } = await supabase
        .from('seahawks_posts')
        .select('*')
        .eq('slug', slug)
        .single();

    if (error) {
        console.error('Error loading post:', error);
        return null;
    }

    return data;
}

/**
 * Initialize the page
 */
async function init() {
    const slug = getSlugFromPath();

    if (!slug) {
        showNotFound();
        return;
    }

    const post = await loadPost(slug);

    if (!post) {
        showNotFound();
        return;
    }

    renderPost(post);
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
