/**
 * Seahawks Blog - Main Application
 * Loads posts from Supabase and renders them inline (single-page)
 */

import { BLOG_CONFIG } from './config.js';
import { getSupabase, formatDate, estimateReadTime, escapeHtml } from './utils.js';

// Store posts data globally for inline expansion
let postsData = [];
let expandedPostId = null;

/**
 * Render all posts in a uniform list
 */
function renderPostsList(posts) {
    const container = document.getElementById('posts-list');

    if (!posts || posts.length === 0) {
        container.innerHTML = `
            <div class="loading-placeholder">
                No posts yet. Check back soon!
            </div>
        `;
        return;
    }

    container.innerHTML = posts.map(post => {
        const dateStr = formatDate(post.published_at);
        const readTime = estimateReadTime(post.content);
        const imageUrl = post.featured_media?.url;

        // Only render image element if we have a valid URL
        const imageHtml = imageUrl ? `
            <img
                class="post-card-image"
                src="${imageUrl}"
                alt="${escapeHtml(post.title)}"
                onerror="this.style.display='none'"
            >
        ` : '';

        return `
            <article class="post-card${imageUrl ? '' : ' no-image'}" id="post-${post.id}">
                ${imageHtml}
                <div class="post-card-content">
                    <h3 class="post-card-title">
                        <span class="post-title-link" onclick="window.togglePost(${post.id})">${escapeHtml(post.title)}</span>
                    </h3>
                    <div class="post-meta">
                        <span>${dateStr}</span>
                        <span class="separator">·</span>
                        <span>${readTime}</span>
                    </div>
                    <p class="post-preview">${escapeHtml(post.preview)}</p>
                    <button class="read-more-btn" onclick="window.togglePost(${post.id})">Read More</button>
                </div>
                <div class="expanded-content" id="expanded-${post.id}"></div>
            </article>
        `;
    }).join('');
}

/**
 * Load posts from Supabase
 */
async function loadPosts() {
    try {
        const client = getSupabase();
        const { data: posts, error } = await client
            .from('seahawks_posts')
            .select('*')
            .order('published_at', { ascending: false })
            .limit(BLOG_CONFIG.postsPerPage);

        if (error) {
            console.error('Error loading posts:', error);
            throw error;
        }

        // Store posts globally for inline expansion
        postsData = posts || [];

        // Render all posts uniformly
        renderPostsList(postsData);
    } catch (error) {
        console.error('Failed to load posts:', error);
        document.getElementById('posts-list').innerHTML = `
            <div class="loading-placeholder">
                Unable to load posts. Please try again later.
            </div>
        `;
    }
}

/**
 * Toggle post expansion - one at a time
 */
function togglePost(postId) {
    const post = postsData.find(p => p.id === postId);
    if (!post) return;

    // If clicking same post, collapse it
    if (expandedPostId === postId) {
        collapsePost(postId);
        expandedPostId = null;
        return;
    }

    // Collapse any currently expanded post
    if (expandedPostId !== null) {
        collapsePost(expandedPostId);
    }

    // Expand the new post
    expandPost(post);
    expandedPostId = postId;
}

/**
 * Expand a post to show full content
 */
function expandPost(post) {
    const container = document.getElementById(`post-${post.id}`);
    const expandedDiv = document.getElementById(`expanded-${post.id}`);
    const button = container.querySelector('.read-more-btn');

    if (!expandedDiv) return;

    // Add expanded class to container
    container.classList.add('is-expanded');

    // Change button text
    if (button) {
        button.textContent = 'Collapse';
    }

    // Render the full content
    expandedDiv.innerHTML = `
        <div class="post-full-content">
            ${post.content}
        </div>
    `;

    // Smooth scroll to the post
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Collapse a post to hide full content
 */
function collapsePost(postId) {
    const container = document.getElementById(`post-${postId}`);
    const expandedDiv = document.getElementById(`expanded-${postId}`);
    const button = container?.querySelector('.read-more-btn');

    if (!container) return;

    // Remove expanded class
    container.classList.remove('is-expanded');

    // Change button text back
    if (button) {
        button.textContent = 'Read More';
    }

    // Clear the expanded content
    if (expandedDiv) {
        expandedDiv.innerHTML = '';
    }
}

// Expose togglePost to global scope for onclick handlers
window.togglePost = togglePost;

// Initialize on page load
document.addEventListener('DOMContentLoaded', loadPosts);
