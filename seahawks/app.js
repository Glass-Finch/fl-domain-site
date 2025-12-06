/**
 * Seahawks Blog - Main Application
 * Loads posts from Supabase and renders them inline (single-page)
 * Supports dual-persona mode (Macky/Maki) for Frank
 */

import { BLOG_CONFIG } from './config.js';
import { getSupabase, formatDate, estimateReadTime, escapeHtml } from './utils.js';
import { deviceDetector } from '/js/device-detector.js';

// State
let postsData = [];
let expandedPostId = null;
let currentMode = BLOG_CONFIG.defaultMode;
let currentOffset = 0;
let hasMorePosts = true;

// WordPress pages to filter out (not actual blog posts)
const WORDPRESS_PAGES_TO_FILTER = [
    'F.A.Q./Contact',
    'F.A.Q.',
    'Media',
    'About',
    'Gallery',
    'FAQ/Contact',
    'Latest Comments'
];

// Logo cycling for comparison
const LOGOS = [
    '/seahawks/images/FuckTheSeahawks-1.png',
    '/seahawks/images/FuckTheSeahawks-2.png',
    '/seahawks/images/FuckTheSeahawks-3.png'
];
let currentLogoIndex = 0;

/**
 * Cycle through logo options on click
 */
function cycleLogo() {
    currentLogoIndex = (currentLogoIndex + 1) % LOGOS.length;
    document.getElementById('site-logo').src = LOGOS[currentLogoIndex];
}

/**
 * Check if current device is Frank's
 * @returns {boolean}
 */
function isFrank() {
    const deviceInfo = deviceDetector.getDeviceInfo();
    const frankDevice = BLOG_CONFIG.frankDevice;

    const matches = deviceInfo.iosVersion === frankDevice.iosVersion &&
                   deviceInfo.screen === frankDevice.screen;

    if (matches) {
        console.log('🎯 Frank detected:', deviceInfo.fingerprint);
    }

    return matches;
}

/**
 * Strip HTML tags from a string
 * @param {string} html - HTML string
 * @returns {string} Plain text
 */
function stripHtml(html) {
    if (!html) return '';
    const div = document.createElement('div');
    div.innerHTML = html;
    return div.textContent || div.innerText || '';
}

/**
 * Decode HTML entities (WordPress stores titles with encoded entities)
 * @param {string} text - Text with HTML entities
 * @returns {string} Decoded text
 */
function decodeHtmlEntities(text) {
    if (!text) return '';
    const textarea = document.createElement('textarea');
    textarea.innerHTML = text;
    return textarea.value;
}

/**
 * Get current mode config
 * @returns {Object} Mode configuration
 */
function getModeConfig() {
    return BLOG_CONFIG.modes[currentMode];
}

/**
 * Update persona elements in the sidebar
 */
function updatePersona() {
    const config = getModeConfig();

    // Update author avatar with mode-specific zoom
    const avatar = document.getElementById('author-avatar');
    if (avatar) {
        avatar.style.backgroundImage = `url('${config.authorPhoto}')`;
        avatar.style.backgroundSize = config.avatarZoom;
        avatar.style.backgroundPosition = config.avatarPosition;
        avatar.setAttribute('aria-label', config.authorName);
    }

    // Update author name
    const name = document.getElementById('author-name');
    if (name) {
        name.textContent = config.authorName;
    }

    // Update author tagline
    const tagline = document.getElementById('author-tagline');
    if (tagline) {
        tagline.textContent = config.authorTagline;
    }

    // Update site subtitle
    const subtitle = document.getElementById('site-tagline');
    if (subtitle) {
        subtitle.textContent = config.subtitle;
    }
}

/**
 * Filter out WordPress pages (non-blog content)
 * @param {Array} posts - Raw posts from database
 * @returns {Array} Filtered posts
 */
function filterWordPressPages(posts) {
    return posts.filter(post => {
        const title = post.title || '';
        return !WORDPRESS_PAGES_TO_FILTER.some(page =>
            title.toLowerCase().includes(page.toLowerCase())
        );
    });
}

/**
 * Normalize post data based on current mode
 * WordPress posts have different field names
 * @param {Object} post - Raw post from database
 * @returns {Object} Normalized post object
 */
function normalizePost(post) {
    if (currentMode === 'maki') {
        // WordPress posts: decode entities, strip HTML from excerpt
        return {
            id: post.id,
            title: decodeHtmlEntities(post.title),
            preview: stripHtml(post.excerpt) || BLOG_CONFIG.strings.fallbackPreview,
            content: post.content,
            published_at: post.published_at,
            featured_media: post.featured_image_url ? {
                url: post.featured_image_url,
                caption: post.featured_image_caption || null
            } : null
        };
    }
    // Macky mode: seahawks_posts already have the right structure
    return post;
}

/**
 * Render all posts in a uniform list
 * @param {boolean} append - If true, append to existing posts
 */
function renderPostsList(posts, append = false) {
    const container = document.getElementById('posts-list');

    if (!posts || posts.length === 0) {
        if (!append) {
            container.innerHTML = `
                <div class="loading-placeholder">
                    ${BLOG_CONFIG.strings.noPosts}
                </div>
            `;
        }
        return;
    }

    const postsHtml = posts.map(post => {
        const normalized = normalizePost(post);
        const { relative: dateStr, exact: exactDate } = formatDate(normalized.published_at);
        const readTime = estimateReadTime(normalized.content || '');
        const imageUrl = normalized.featured_media?.url;

        // Thumbnail image - clicking toggles the post (no lightbox, no caption)
        const imageHtml = imageUrl ? `
            <img
                class="post-card-image"
                src="${imageUrl}"
                alt="${escapeHtml(normalized.title)}"
                onclick="window.togglePost('${post.id}')"
                onerror="this.style.display='none'"
            >
        ` : '';

        return `
            <article class="post-card${imageUrl ? '' : ' no-image'}" id="post-${post.id}">
                ${imageHtml}
                <div class="post-card-content">
                    <h3 class="post-card-title">
                        <span class="post-title-link" onclick="window.togglePost('${post.id}')">${escapeHtml(normalized.title)}</span>
                    </h3>
                    <div class="post-meta">
                        <span class="post-date" title="${exactDate}">${dateStr}</span>
                        <span class="separator">·</span>
                        <span>${readTime}</span>
                    </div>
                    <p class="post-preview">${escapeHtml(normalized.preview)}</p>
                    <button class="read-more-btn" onclick="window.togglePost('${post.id}')">${BLOG_CONFIG.strings.readMore}</button>
                </div>
                <div class="expanded-content" id="expanded-${post.id}"></div>
            </article>
        `;
    }).join('');

    if (append) {
        // Remove existing load more button before appending
        const existingBtn = container.querySelector('.load-more-container');
        if (existingBtn) existingBtn.remove();
        container.insertAdjacentHTML('beforeend', postsHtml);
    } else {
        container.innerHTML = postsHtml;
    }

    // Add load more button if there might be more posts
    if (hasMorePosts && currentMode === 'maki') {
        container.insertAdjacentHTML('beforeend', `
            <div class="load-more-container">
                <button class="load-more-btn" onclick="window.loadMorePosts()">${BLOG_CONFIG.strings.loadMore}</button>
            </div>
        `);
    }
}

/**
 * Load posts from Supabase based on current mode
 * @param {boolean} append - If true, append to existing posts
 */
async function loadPosts(append = false) {
    try {
        const client = getSupabase();
        const config = getModeConfig();
        const limit = BLOG_CONFIG.postsPerPage;

        if (!append) {
            currentOffset = 0;
            hasMorePosts = true;
        }

        const { data: posts, error } = await client
            .from(config.table)
            .select('*')
            .order('published_at', { ascending: false })
            .range(currentOffset, currentOffset + limit - 1);

        if (error) {
            console.error('Error loading posts:', error);
            throw error;
        }

        let filteredPosts = posts || [];

        // Filter out WordPress pages in Maki mode
        if (currentMode === 'maki') {
            filteredPosts = filterWordPressPages(filteredPosts);
        }

        // Check if there are more posts
        hasMorePosts = posts && posts.length === limit;

        // Update offset for next load
        currentOffset += limit;

        if (append) {
            // Add to existing posts
            postsData = [...postsData, ...filteredPosts];
        } else {
            // Replace posts
            postsData = filteredPosts;
            expandedPostId = null;
        }

        // Render posts
        renderPostsList(filteredPosts, append);
    } catch (error) {
        console.error('Failed to load posts:', error);
        if (!append) {
            document.getElementById('posts-list').innerHTML = `
                <div class="loading-placeholder">
                    ${BLOG_CONFIG.strings.loadError}
                </div>
            `;
        }
    }
}

/**
 * Load more posts (pagination)
 */
async function loadMorePosts() {
    const btn = document.querySelector('.load-more-btn');
    if (btn) {
        btn.textContent = BLOG_CONFIG.strings.loading;
        btn.disabled = true;
    }
    await loadPosts(true);
}

/**
 * Toggle post expansion - one at a time
 */
function togglePost(postId) {
    const post = postsData.find(p => p.id === postId || p.id === parseInt(postId) || String(p.id) === String(postId));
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
 * Check if featured image is duplicated in the post content
 * @param {string} content - HTML content
 * @param {string} featuredImageUrl - Featured image URL to check for
 * @returns {boolean} True if featured image exists in content
 */
function hasDuplicateFeaturedImage(content, featuredImageUrl) {
    if (!featuredImageUrl || !content) return false;

    // Create a temporary div to parse the HTML
    const div = document.createElement('div');
    div.innerHTML = content;

    // Find all images and check if any match the featured image
    const images = div.querySelectorAll('img');
    for (const img of images) {
        const src = img.src || img.getAttribute('src') || '';
        // Check if the image URL contains the same filename (handles different sizes)
        const featuredFilename = featuredImageUrl.split('/').pop().split('?')[0];
        const imgFilename = src.split('/').pop().split('?')[0];

        // Also check for WordPress resized versions (e.g., image-1024x768.jpg vs image.jpg)
        const featuredBase = featuredFilename.replace(/-\d+x\d+\./, '.');
        const imgBase = imgFilename.replace(/-\d+x\d+\./, '.');

        if (featuredBase === imgBase || featuredFilename === imgFilename) {
            return true;
        }
    }

    return false;
}

/**
 * Expand a post to show full content
 */
function expandPost(post) {
    const container = document.getElementById(`post-${post.id}`);
    const expandedDiv = document.getElementById(`expanded-${post.id}`);
    const button = container.querySelector('.read-more-btn');
    const thumbnailImg = container.querySelector('.post-card-image');

    if (!expandedDiv) return;

    // Add expanded class to container
    container.classList.add('is-expanded');

    // Hide the read more button when expanded
    if (button) {
        button.style.display = 'none';
    }

    // Get normalized post to check for featured image
    const normalized = normalizePost(post);
    const featuredImageUrl = normalized.featured_media?.url;
    const featuredImageCaption = normalized.featured_media?.caption;

    // Check if featured image is duplicated in the content
    const hasDuplicate = hasDuplicateFeaturedImage(post.content, featuredImageUrl);

    // Only show featured image at top if it's NOT already in the content
    if (thumbnailImg && featuredImageUrl && !hasDuplicate) {
        const figure = document.createElement('figure');
        figure.className = 'expanded-featured-figure';
        figure.onclick = () => window.openLightbox(featuredImageUrl, featuredImageCaption || '');

        // Move the image into the figure
        thumbnailImg.parentNode.insertBefore(figure, thumbnailImg);
        figure.appendChild(thumbnailImg);

        // Only add caption if one exists
        if (featuredImageCaption) {
            const caption = document.createElement('figcaption');
            caption.className = 'expanded-featured-caption';
            caption.textContent = featuredImageCaption;
            figure.appendChild(caption);
        }
    } else if (thumbnailImg && hasDuplicate) {
        // Hide thumbnail since image appears inline in content
        thumbnailImg.style.display = 'none';
    }

    // Use content as-is (don't remove inline images)
    const content = post.content || '';

    // Render the full content with collapse button at bottom only
    expandedDiv.innerHTML = `
        <div class="post-full-content">
            ${content}
        </div>
        <button class="collapse-btn" onclick="window.togglePost('${post.id}')">${BLOG_CONFIG.strings.collapse}</button>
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
    const thumbnailImg = container?.querySelector('.post-card-image');

    // Show the read more button again
    if (button) {
        button.style.display = '';
    }

    if (!container) return;

    // Restore featured image from figure wrapper back to plain img
    const figure = container.querySelector('.expanded-featured-figure');
    if (figure) {
        const img = figure.querySelector('.post-card-image');
        if (img) {
            // Restore onclick to toggle post
            img.onclick = () => window.togglePost(postId);
            figure.parentNode.insertBefore(img, figure);
        }
        figure.remove();
    }

    // Restore thumbnail visibility (in case it was hidden due to duplicate)
    if (thumbnailImg) {
        thumbnailImg.style.display = '';
    }

    // Remove expanded class
    container.classList.remove('is-expanded');

    // Clear the expanded content
    if (expandedDiv) {
        expandedDiv.innerHTML = '';
    }
}

/**
 * Handle mode toggle change
 */
function handleModeToggle(event) {
    const newMode = event.target.checked ? 'maki' : 'macky';

    if (newMode !== currentMode) {
        currentMode = newMode;
        console.log(`🔄 Mode switched to: ${currentMode}`);

        // Update persona visuals
        updatePersona();

        // Show loading state
        document.getElementById('posts-list').innerHTML = `
            <div class="loading-placeholder">${BLOG_CONFIG.strings.loading}</div>
        `;

        // Load new posts
        loadPosts();
    }
}

/**
 * Initialize the toggle for Frank
 */
function initToggle() {
    const toggle = document.getElementById('author-toggle');
    const checkbox = document.getElementById('mode-toggle');

    if (!toggle || !checkbox) return;

    if (isFrank()) {
        // Show the toggle for Frank
        toggle.classList.add('visible');
        console.log('🔘 Toggle visible for Frank');

        // Add event listener
        checkbox.addEventListener('change', handleModeToggle);
    }
}

/**
 * Open lightbox with specified image
 * @param {string} src - Image source URL
 * @param {string} captionText - Caption text
 */
function openLightbox(src, captionText = '') {
    const modal = document.getElementById('lightbox-modal');
    const modalImg = document.getElementById('lightbox-image');
    const caption = document.getElementById('lightbox-caption');

    if (!modal || !modalImg) return;

    modalImg.src = src;
    caption.textContent = captionText;
    modal.classList.add('active');
}

/**
 * Initialize lightbox for full-size image viewing
 */
function initLightbox() {
    const modal = document.getElementById('lightbox-modal');
    const modalImg = document.getElementById('lightbox-image');
    const caption = document.getElementById('lightbox-caption');

    if (!modal || !modalImg) return;

    // Delegate click handler for images in post content
    document.addEventListener('click', (e) => {
        if (e.target.matches('.post-full-content img')) {
            const img = e.target;
            // Use the largest available source
            modalImg.src = img.src;
            // Try to get caption from figcaption
            const figcaption = img.closest('figure')?.querySelector('figcaption');
            caption.textContent = figcaption?.textContent || '';
            modal.classList.add('active');
            e.preventDefault();
        }
    });

    // Close on click outside image or X button
    modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.matches('.lightbox-close')) {
            modal.classList.remove('active');
        }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('active')) {
            modal.classList.remove('active');
        }
    });
}

// Expose functions to global scope for onclick handlers
window.togglePost = togglePost;
window.loadMorePosts = loadMorePosts;
window.cycleLogo = cycleLogo;
window.openLightbox = openLightbox;

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    // Initialize toggle first (needs to be visible before posts load)
    initToggle();

    // Initialize lightbox
    initLightbox();

    // Load initial posts (always starts in default mode)
    loadPosts();
});
