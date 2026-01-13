/**
 * Seahawks Blog - Main Application
 * Loads posts from Supabase and renders them inline (single-page)
 * Supports dual-persona mode (Maqqi/Maki) for Frank
 */

import { BLOG_CONFIG } from './config.js';
import { getSupabase, formatDate, estimateReadTime, escapeHtml } from './utils.js';
import { isFrank, isCat, loadDeviceConfigs } from '/js/conditional-iframe.js';
import { LocationUtils, DeviceUtils } from '/shared/utils.js';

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
    '/updates/images/FuckTheSeahawks-1.png',
    '/updates/images/FuckTheSeahawks-2.png',
    '/updates/images/FuckTheSeahawks-3.png'
];
let currentLogoIndex = 0;

/**
 * Cycle through logo options on click
 */
function cycleLogo() {
    currentLogoIndex = (currentLogoIndex + 1) % LOGOS.length;
    document.getElementById('site-logo').src = LOGOS[currentLogoIndex];
}

// isFrank() and isCat() imported from /js/conditional-iframe.js
// Device configs stored centrally in Supabase app_settings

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

    // Update sidebar background (image and position for alignment)
    const sidebarBg = document.querySelector('.sidebar-bg');
    if (sidebarBg) {
        sidebarBg.style.backgroundImage = `url('${config.sidebarBg}')`;
        sidebarBg.style.backgroundPosition = config.sidebarBgPosition || 'center top';
    }

    // Update logo to mode default
    currentLogoIndex = config.defaultLogoIndex;
    const logo = document.getElementById('site-logo');
    if (logo) {
        logo.src = LOGOS[currentLogoIndex];
    }

    // Update comment section UI
    updateCommentSection();
}

/**
 * Update comment section based on current mode
 */
function updateCommentSection() {
    const title = document.getElementById('comments-title');
    const submitBtn = document.getElementById('submit-btn');
    const commentsList = document.getElementById('comments-list');
    const selfDestructToggle = document.getElementById('self-destruct-toggle');
    const infoBox = document.getElementById('comments-info');

    if (currentMode === 'maki') {
        // Maki mode: Show comments, use "Comments" terminology
        if (title) title.textContent = BLOG_CONFIG.strings.commentsTitle;
        if (submitBtn) submitBtn.textContent = BLOG_CONFIG.strings.postComment;
        if (commentsList) commentsList.classList.add('visible');
        if (selfDestructToggle) selfDestructToggle.classList.add('visible');

        // Set info box immediately (don't wait for loadComments)
        if (infoBox) {
            infoBox.innerHTML = `
                <p>Comments are only visible in <span class="maki-mode-text">Maki Mode</span>.</p>
                <p>In <span class="maqqi-mode-text">Maqqi Mode</span>, this becomes a one-way contact form.</p>
                <p>Enable <strong>Self-destruct</strong> to make your comment disappear after 24 hours.</p>
            `;
            infoBox.classList.add('visible');
        }

        loadComments();
    } else {
        // Maqqi mode: Contact form only
        if (title) title.textContent = BLOG_CONFIG.strings.contactTitle;
        if (submitBtn) submitBtn.textContent = BLOG_CONFIG.strings.sendMessage;
        if (commentsList) commentsList.classList.remove('visible');
        if (selfDestructToggle) selfDestructToggle.classList.remove('visible');

        // Show Maqqi mode info box
        if (infoBox) {
            const config = getModeConfig();
            infoBox.innerHTML = `<p>Messages are private and go directly to ${config.authorName}.</p>`;
            infoBox.classList.add('visible');
        }
    }
}

/**
 * Update info box visibility and content
 * @param {boolean} hasComments - Whether there are comments to display
 */
function updateInfoBox(hasComments) {
    const infoBox = document.getElementById('comments-info');
    if (!infoBox) return;

    if (currentMode === 'maki') {
        // Always show Maki mode explanation (even when comments exist)
        infoBox.innerHTML = `
            <p>Comments are only visible in <span class="maki-mode-text">Maki Mode</span>.</p>
            <p>In <span class="maqqi-mode-text">Maqqi Mode</span>, this becomes a one-way contact form.</p>
            <p>Enable <strong>Self-destruct</strong> to make your comment disappear after 24 hours.</p>
        `;
        infoBox.classList.add('visible');
    }
    // Maqqi mode info is handled in updateCommentSection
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
    // Maqqi mode: seahawks_posts already have the right structure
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
 * Promise with timeout wrapper
 * @param {Promise} promise - Promise to wrap
 * @param {number} ms - Timeout in milliseconds
 * @param {string} operation - Operation name for error message
 */
function withTimeout(promise, ms, operation = 'Operation') {
    const timeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`${operation} timed out after ${ms/1000}s`)), ms);
    });
    return Promise.race([promise, timeout]);
}

/**
 * Wait for preload to complete (with max wait time)
 * Fixes Safari incognito race condition where app.js runs before preload finishes
 * @param {number} maxWaitMs - Maximum time to wait
 */
async function waitForPreload(maxWaitMs = 25000) {
    const startTime = Date.now();
    while (window.PRELOADED?.loading && Date.now() - startTime < maxWaitMs) {
        await new Promise(r => setTimeout(r, 100)); // Check every 100ms
    }
}

/**
 * Load posts from Supabase based on current mode
 * @param {boolean} append - If true, append to existing posts
 */
async function loadPosts(append = false) {
    const container = document.getElementById('posts-list');

    const showError = (msg) => {
        if (container && !append) {
            container.innerHTML = `<div class="loading-placeholder">${msg}</div>`;
        }
    };

    const showLoading = (msg) => {
        if (container && !append) {
            container.innerHTML = `<div class="loading-placeholder">${msg}</div>`;
        }
    };

    // DEBUG: Show preload errors visually if debug mode enabled
    if (BLOG_CONFIG.debug && window.PRELOADED?.error) {
        showError(`DEBUG: Preload error - ${window.PRELOADED.error}`);
        // Don't return - let it fall through to try fetching fresh
    }

    // WAIT for preload to complete before checking data (fixes Safari incognito race)
    if (!append && currentMode === 'maqqi' && window.PRELOADED?.loading) {
        showLoading('Loading posts...');
        await waitForPreload(25000);
    }

    // CHECK PRELOADED DATA FIRST (for initial load in maqqi mode)
    if (!append && currentMode === 'maqqi' && window.PRELOADED?.posts) {
        postsData = window.PRELOADED.posts;
        hasMorePosts = postsData.length === BLOG_CONFIG.postsPerPage;
        currentOffset = BLOG_CONFIG.postsPerPage;
        expandedPostId = null;
        renderPostsList(postsData, false);
        // Clear preloaded data so subsequent loads/mode switches fetch fresh
        window.PRELOADED.posts = null;
        return;
    }

    // DEBUG: Show if preload is still loading
    if (BLOG_CONFIG.debug && window.PRELOADED?.loading) {
        showLoading('DEBUG: Preload still in progress...');
    }

    try {
        // Show connecting message
        showLoading('Connecting to database...');

        const client = await getSupabase();
        if (!client) {
            showError('Database unavailable. Please refresh the page.');
            return;
        }

        const config = getModeConfig();
        const limit = BLOG_CONFIG.postsPerPage;

        if (!append) {
            currentOffset = 0;
            hasMorePosts = true;
        }

        // Show fetching message
        showLoading('Fetching posts...');

        // Build query - add visibility filter for seahawks_posts (Maqqi mode)
        let query = client
            .from(config.table)
            .select('*');

        // Only show visible posts in Maqqi mode (seahawks_posts has visibility column)
        if (currentMode === 'maqqi') {
            query = query.eq('visible', true);
        }

        query = query
            .order('published_at', { ascending: false })
            .range(currentOffset, currentOffset + limit - 1);

        // Wrap query with 15 second timeout
        const { data: posts, error } = await withTimeout(
            query,
            15000,
            'Database query'
        );

        if (error) {
            console.error('Error loading posts:', error);
            showError('Failed to fetch posts. Please try again.');
            return;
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
        showError(`Error: ${error.message || 'Unknown error loading posts'}`);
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

    // Track post expansion for analytics
    window.trackCustomEvent?.('blog_post_expand', {
        post_id: post.id,
        post_title: post.title
    });
    // Store expand time for duration tracking
    container.dataset.expandTime = Date.now();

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
        figure.onclick = (e) => {
            e.stopPropagation();
            window.openLightbox(featuredImageUrl, featuredImageCaption || '');
        };

        // Remove the image's togglePost onclick (will be restored on collapse)
        thumbnailImg.onclick = null;
        thumbnailImg.removeAttribute('onclick');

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

    // Track post collapse with reading duration
    if (container?.dataset.expandTime) {
        const readingTime = Math.floor((Date.now() - parseInt(container.dataset.expandTime)) / 1000);
        window.trackCustomEvent?.('blog_post_collapse', {
            post_id: postId,
            reading_seconds: readingTime
        });
        delete container.dataset.expandTime;
    }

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
    const newMode = event.target.checked ? 'maki' : 'maqqi';

    if (newMode !== currentMode) {
        const previousMode = currentMode;
        currentMode = newMode;

        // Track mode toggle for analytics
        window.trackCustomEvent?.('blog_mode_toggle', {
            from_mode: previousMode,
            to_mode: newMode
        });

        // Clear form status message from previous mode
        const statusEl = document.getElementById('form-status');
        if (statusEl) {
            statusEl.textContent = '';
            statusEl.className = 'form-status';
        }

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
 * Initialize the toggle for Frank (explicitly hidden for Cat)
 */
function initToggle() {
    const toggle = document.getElementById('author-toggle');
    const checkbox = document.getElementById('mode-toggle');

    if (!toggle || !checkbox) return;

    // Explicit redundant check: never show for Cat
    if (isCat()) {
        toggle.classList.remove('visible');
        console.log('🔘 Toggle explicitly hidden for Cat');
        return;
    }

    if (isFrank()) {
        // Show the toggle for Frank
        toggle.classList.add('visible');
        console.log('🔘 Toggle visible for Frank');

        // Add event listener
        checkbox.addEventListener('change', handleModeToggle);
    }
}

/**
 * Lightbox Module
 * Handles full-size image viewing with gesture support (zoom, pan, swipe-to-dismiss)
 * Supports gallery navigation for WordPress gallery blocks
 */
const Lightbox = (() => {
    // Cached DOM elements (populated on init)
    let elements = null;
    let hintTimeout = null;
    let hammerInstance = null;
    let isInitialized = false;

    // Zoom/pan/gallery state
    let state = {
        scale: 1,
        baseScale: 1,
        translateX: 0,
        translateY: 0,
        isZoomed: false,
        gallery: null,      // Array of {src, caption} or null for single image
        galleryIndex: 0
    };

    /**
     * Cache DOM elements once
     */
    function cacheElements() {
        elements = {
            modal: document.getElementById('lightbox-modal'),
            image: document.getElementById('lightbox-image'),
            caption: document.getElementById('lightbox-caption'),
            hint: document.getElementById('lightbox-hint'),
            container: document.getElementById('lightbox-container'),
            prevBtn: document.getElementById('lightbox-prev'),
            nextBtn: document.getElementById('lightbox-next'),
            counter: document.getElementById('lightbox-counter')
        };
        return elements.modal && elements.image && elements.container;
    }

    /**
     * Reset zoom/pan state (not gallery)
     */
    function resetZoomState() {
        state.scale = 1;
        state.baseScale = 1;
        state.translateX = 0;
        state.translateY = 0;
        state.isZoomed = false;
    }

    /**
     * Reset all state including gallery
     */
    function resetState() {
        resetZoomState();
        state.gallery = null;
        state.galleryIndex = 0;
    }

    /**
     * Apply current transform to image
     */
    function applyTransform() {
        if (elements?.image) {
            elements.image.style.transform = `translate(${state.translateX}px, ${state.translateY}px) scale(${state.scale})`;
        }
    }

    /**
     * Show image in lightbox (DRY helper for open/navigate)
     */
    function showImage(src, caption) {
        elements.image.src = src;
        elements.caption.textContent = caption;
        elements.caption.classList.remove('hidden');
        elements.image.classList.remove('zoomed', 'panning');
        elements.image.style.transform = '';
        resetZoomState();
    }

    /**
     * Update gallery navigation UI (arrows + counter)
     */
    function updateNavUI() {
        const hasGallery = state.gallery && state.gallery.length > 1;

        // Show/hide prev button
        elements.prevBtn?.classList.toggle('visible', hasGallery && state.galleryIndex > 0);

        // Show/hide next button
        elements.nextBtn?.classList.toggle('visible', hasGallery && state.galleryIndex < state.gallery.length - 1);

        // Update counter
        if (elements.counter) {
            if (hasGallery) {
                elements.counter.textContent = `${state.galleryIndex + 1} / ${state.gallery.length}`;
                elements.counter.classList.add('visible');
            } else {
                elements.counter.classList.remove('visible');
            }
        }
    }

    /**
     * Navigate gallery by direction (-1 = prev, 1 = next)
     */
    function navigateGallery(direction) {
        if (!state.gallery || state.gallery.length <= 1) return;

        const newIndex = state.galleryIndex + direction;
        if (newIndex < 0 || newIndex >= state.gallery.length) return;

        state.galleryIndex = newIndex;
        const item = state.gallery[state.galleryIndex];
        showImage(item.src, item.caption);
        updateNavUI();
    }

    /**
     * Prepare lightbox modal (shared by open and openGallery)
     */
    function prepareModal() {
        if (hintTimeout) {
            clearTimeout(hintTimeout);
            hintTimeout = null;
        }

        elements.container.style.transform = '';
        elements.container.style.opacity = '';
        elements.container.classList.remove('swiping', 'dismissing');

        // Show hint briefly on mobile
        if (elements.hint && 'ontouchstart' in window) {
            elements.hint.classList.remove('hidden');
            hintTimeout = setTimeout(() => elements.hint.classList.add('hidden'), 2500);
        }

        elements.modal.classList.add('active');
    }

    /**
     * Open lightbox with single image (no gallery)
     */
    function open(src, captionText = '') {
        if (!elements && !cacheElements()) return;

        state.gallery = null;
        state.galleryIndex = 0;

        prepareModal();
        showImage(src, captionText);
        updateNavUI();
    }

    /**
     * Open lightbox with gallery of images
     */
    function openGallery(images, startIndex = 0) {
        if (!elements && !cacheElements()) return;
        if (!images || images.length === 0) return;

        state.gallery = images;
        state.galleryIndex = Math.min(startIndex, images.length - 1);

        prepareModal();
        const item = state.gallery[state.galleryIndex];
        showImage(item.src, item.caption);
        updateNavUI();
    }

    /**
     * Close lightbox and reset state
     */
    function close() {
        if (!elements) return;

        // Clear hint timeout
        if (hintTimeout) {
            clearTimeout(hintTimeout);
            hintTimeout = null;
        }

        elements.image.classList.remove('zoomed', 'panning');
        elements.image.style.transform = '';
        elements.container.style.transform = '';
        elements.container.style.opacity = '';
        elements.container.classList.remove('swiping', 'dismissing');
        elements.modal.classList.remove('active');

        // Hide gallery nav elements
        elements.prevBtn?.classList.remove('visible');
        elements.nextBtn?.classList.remove('visible');
        elements.counter?.classList.remove('visible');

        resetState();
    }

    /**
     * Toggle zoom on double-tap
     */
    function handleDoubleTap(e) {
        if (state.isZoomed) {
            // Zoom out (keep gallery state)
            resetZoomState();
            elements.image.classList.remove('zoomed');
        } else {
            // Zoom in 2.5x centered on tap point
            const rect = elements.image.getBoundingClientRect();
            const tapX = e.center.x - rect.left;
            const tapY = e.center.y - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;

            state.scale = 2.5;
            state.baseScale = 2.5;
            state.translateX = (centerX - tapX) * 1.5;
            state.translateY = (centerY - tapY) * 1.5;
            state.isZoomed = true;
            elements.image.classList.add('zoomed');
        }
        applyTransform();
    }

    /**
     * Initialize Hammer.js gestures
     */
    function initGestures() {
        if (typeof Hammer === 'undefined' || !elements?.container) return;

        hammerInstance = new Hammer(elements.container);
        hammerInstance.get('pinch').set({ enable: true });
        hammerInstance.get('pan').set({ direction: Hammer.DIRECTION_ALL });

        // Double-tap to zoom
        hammerInstance.on('doubletap', handleDoubleTap);

        // Single tap to toggle caption (only when not zoomed)
        hammerInstance.on('tap', () => {
            if (!state.isZoomed) {
                elements.caption.classList.toggle('hidden');
            }
        });

        // Pan handling
        let lastDeltaX = 0, lastDeltaY = 0;

        hammerInstance.on('panstart', () => {
            if (state.isZoomed) {
                elements.image.classList.add('panning');
                lastDeltaX = 0;
                lastDeltaY = 0;
            } else {
                elements.container.classList.add('swiping');
            }
        });

        hammerInstance.on('panmove', (e) => {
            if (state.isZoomed) {
                // Pan the zoomed image
                state.translateX += e.deltaX - lastDeltaX;
                state.translateY += e.deltaY - lastDeltaY;
                lastDeltaX = e.deltaX;
                lastDeltaY = e.deltaY;
                applyTransform();
            } else if (e.deltaY > 0) {
                // Swipe down to dismiss
                const opacity = Math.max(0, 1 - e.deltaY / 300);
                elements.container.style.transform = `translateY(${e.deltaY}px)`;
                elements.container.style.opacity = opacity;
            }
        });

        hammerInstance.on('panend', (e) => {
            elements.image.classList.remove('panning');
            elements.container.classList.remove('swiping');

            if (!state.isZoomed) {
                // Gallery navigation: horizontal swipe (when gallery active)
                if (state.gallery && state.gallery.length > 1 && Math.abs(e.deltaX) > 80 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                    if (e.deltaX < -80) navigateGallery(1);   // swipe left = next
                    if (e.deltaX > 80) navigateGallery(-1);   // swipe right = prev
                    elements.container.style.transform = '';
                    elements.container.style.opacity = '';
                    return;
                }

                // Dismiss if swiped far/fast enough (vertical)
                if (e.deltaY > 100 || (e.velocityY > 0.5 && e.deltaY > 30)) {
                    elements.container.classList.add('dismissing');
                    elements.container.style.transform = 'translateY(100vh)';
                    setTimeout(close, 200);
                } else {
                    // Snap back
                    elements.container.style.transform = '';
                    elements.container.style.opacity = '';
                }
            }
        });

        // Pinch to zoom
        hammerInstance.on('pinchstart', () => {
            state.baseScale = state.scale;
            elements.image.classList.add('panning');
        });

        hammerInstance.on('pinchmove', (e) => {
            // e.scale is cumulative during gesture, so multiply by baseScale
            const newScale = Math.min(Math.max(state.baseScale * e.scale, 0.5), 5);
            elements.image.style.transform = `translate(${state.translateX}px, ${state.translateY}px) scale(${newScale})`;
        });

        hammerInstance.on('pinchend', (e) => {
            state.scale = Math.min(Math.max(state.baseScale * e.scale, 1), 5);
            state.baseScale = state.scale;

            if (state.scale <= 1) {
                resetState();
                elements.image.classList.remove('zoomed');
            } else {
                state.isZoomed = true;
                elements.image.classList.add('zoomed');
            }

            elements.image.classList.remove('panning');
            applyTransform();
        });
    }

    /**
     * Collect gallery images from a wp-block-gallery container
     */
    function collectGalleryImages(gallery, clickedImg) {
        const images = Array.from(gallery.querySelectorAll('img'));
        const galleryData = images.map(img => ({
            src: img.src,
            caption: img.closest('figure')?.querySelector('figcaption, .wp-element-caption')?.textContent || ''
        }));
        const index = images.indexOf(clickedImg);
        return { galleryData, index };
    }

    /**
     * Initialize lightbox (call once on page load)
     */
    function init() {
        if (isInitialized) return;
        if (!cacheElements()) return;

        isInitialized = true;

        // Initialize touch gestures if Hammer.js available
        initGestures();

        // Click handlers for opening lightbox (delegated to document)
        document.addEventListener('click', (e) => {
            // Images in post content
            if (e.target.matches('.post-full-content img')) {
                // Check if image is part of a WordPress gallery
                const gallery = e.target.closest('.wp-block-gallery');
                if (gallery) {
                    const { galleryData, index } = collectGalleryImages(gallery, e.target);
                    if (galleryData.length > 1) {
                        openGallery(galleryData, index);
                        e.preventDefault();
                        return;
                    }
                }
                // Single image (not in gallery or gallery has only 1 image)
                const figcaption = e.target.closest('figure')?.querySelector('figcaption, .wp-element-caption');
                open(e.target.src, figcaption?.textContent || '');
                e.preventDefault();
                return;
            }

            // Captions (mobile accessibility)
            const figcaption = e.target.closest('.post-full-content figcaption, .post-full-content .wp-element-caption, .expanded-featured-caption');
            if (figcaption) {
                const figure = figcaption.closest('figure, .expanded-featured-figure');
                const img = figure?.querySelector('img');
                if (img) {
                    // Check if this caption's image is part of a gallery
                    const gallery = img.closest('.wp-block-gallery');
                    if (gallery) {
                        const { galleryData, index } = collectGalleryImages(gallery, img);
                        if (galleryData.length > 1) {
                            openGallery(galleryData, index);
                            e.preventDefault();
                            e.stopPropagation();
                            return;
                        }
                    }
                    open(img.src, figcaption.textContent || '');
                    e.preventDefault();
                    e.stopPropagation();
                }
            }
        });

        // Close and nav button handlers
        elements.modal.addEventListener('click', (e) => {
            // Close button or click on backdrop
            if (e.target.matches('.lightbox-close') || e.target === elements.modal) {
                close();
                return;
            }
            // Nav buttons
            if (e.target.closest('.lightbox-prev')) {
                navigateGallery(-1);
                return;
            }
            if (e.target.closest('.lightbox-next')) {
                navigateGallery(1);
                return;
            }
            // Desktop fallback: click image to close when not using touch and not in gallery
            if (e.target === elements.image && !state.isZoomed && !('ontouchstart' in window) && !state.gallery) {
                close();
            }
        });

        // Keyboard navigation
        document.addEventListener('keydown', (e) => {
            if (!elements.modal.classList.contains('active')) return;

            if (e.key === 'Escape') {
                close();
            } else if (e.key === 'ArrowLeft') {
                navigateGallery(-1);
            } else if (e.key === 'ArrowRight') {
                navigateGallery(1);
            }
        });
    }

    // Public API
    return { init, open, openGallery, close, navigate: navigateGallery };
})();

// Legacy function wrappers for backward compatibility
function openLightbox(src, captionText = '') {
    Lightbox.open(src, captionText);
}

function closeLightbox() {
    Lightbox.close();
}

function initLightbox() {
    Lightbox.init();
}

/**
 * Render comments to the container
 * @param {Array} comments - Array of comment objects
 * @param {HTMLElement} container - Container element
 */
function renderComments(comments, container) {
    if (!comments || comments.length === 0) {
        container.innerHTML = '<p class="no-comments">No comments yet. Be the first!</p>';
        updateInfoBox(false);
        return;
    }

    // Rainbow color count for cycling borders
    const colorCount = 6;

    // SVG icons for edit and delete
    const editIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`;
    const deleteIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

    container.innerHTML = comments.map((comment, index) => {
        const { relative, exact } = formatDate(comment.created_at);
        const isEphemeral = comment.self_destruct;
        const ephemeralBadge = isEphemeral ? '<span class="comment-ephemeral-badge">(expires)</span>' : '';
        const editedBadge = comment.edited_at ? '<span class="comment-edited">(edited)</span>' : '';
        const colorClass = `color-${index % colorCount}`;

        return `
            <div class="comment-item ${colorClass}${isEphemeral ? ' self-destruct' : ''}" id="comment-${comment.id}" data-id="${comment.id}">
                <div class="comment-header">
                    <span class="comment-author">${escapeHtml(comment.name || 'Anonymous')}${ephemeralBadge}${editedBadge}</span>
                    <span class="comment-time" title="${exact}">${relative}</span>
                </div>
                <div class="comment-body" id="comment-body-${comment.id}">${escapeHtml(comment.message)}</div>
                <div class="comment-actions">
                    <button class="comment-action-btn edit" onclick="window.editComment('${comment.id}')" title="Edit">
                        ${editIcon} Edit
                    </button>
                    <button class="comment-action-btn delete" onclick="window.deleteComment('${comment.id}')" title="Delete">
                        ${deleteIcon} Delete
                    </button>
                </div>
            </div>
        `;
    }).join('');

    updateInfoBox(true);
}

/**
 * Load comments from database (Maki mode only)
 */
async function loadComments() {
    if (currentMode !== 'maki') return;

    const container = document.getElementById('comments-list');
    if (!container) return;

    // CHECK PRELOADED DATA FIRST
    if (window.PRELOADED?.comments) {
        renderComments(window.PRELOADED.comments, container);
        // Clear preloaded data so subsequent loads fetch fresh
        window.PRELOADED.comments = null;
        return;
    }

    try {
        // Show loading state first
        container.innerHTML = '<p class="no-comments">Loading comments...</p>';

        const client = await getSupabase();
        if (!client) {
            container.innerHTML = '<p class="no-comments">Database unavailable. Please refresh.</p>';
            return;
        }

        // Wrap query with 15 second timeout
        const { data: comments, error } = await withTimeout(
            client
                .from('seahawks_comments')
                .select('*')
                .eq('is_deleted', false)
                .order('created_at', { ascending: false }),
            15000,
            'Comments query'
        );

        if (error) throw error;

        renderComments(comments, container);
    } catch (error) {
        console.error('Failed to load comments:', error);
        container.innerHTML = '<p class="no-comments">Unable to load comments.</p>';
        updateInfoBox(false);
    }
}

/**
 * Show custom confirm modal
 * @param {string} message - Message to display
 * @param {Function} onConfirm - Callback when confirmed
 */
function showConfirmModal(message, onConfirm) {
    const modal = document.getElementById('confirm-modal');
    const messageEl = document.getElementById('confirm-modal-message');
    const confirmBtn = document.getElementById('confirm-modal-confirm');
    const cancelBtn = document.getElementById('confirm-modal-cancel');

    if (!modal) return;

    messageEl.textContent = message;
    modal.classList.add('active');

    // Store callback for confirm button
    const handleConfirm = () => {
        modal.classList.remove('active');
        confirmBtn.removeEventListener('click', handleConfirm);
        cancelBtn.removeEventListener('click', handleCancel);
        onConfirm();
    };

    const handleCancel = () => {
        modal.classList.remove('active');
        confirmBtn.removeEventListener('click', handleConfirm);
        cancelBtn.removeEventListener('click', handleCancel);
    };

    confirmBtn.addEventListener('click', handleConfirm);
    cancelBtn.addEventListener('click', handleCancel);

    // Close on overlay click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) handleCancel();
    }, { once: true });
}

/**
 * Enter edit mode for a comment
 * @param {string} commentId - Comment UUID
 */
function editComment(commentId) {
    const commentItem = document.getElementById(`comment-${commentId}`);
    const bodyEl = document.getElementById(`comment-body-${commentId}`);
    const actionsEl = commentItem?.querySelector('.comment-actions');

    if (!commentItem || !bodyEl) return;

    // Get current message text
    const currentMessage = bodyEl.textContent;

    // Replace body with textarea
    bodyEl.outerHTML = `
        <div class="comment-edit-mode" id="comment-edit-${commentId}">
            <textarea class="comment-edit-textarea" id="comment-edit-textarea-${commentId}">${escapeHtml(currentMessage)}</textarea>
            <div class="comment-edit-actions">
                <button class="comment-edit-btn cancel" onclick="window.cancelEdit('${commentId}')">Cancel</button>
                <button class="comment-edit-btn save" onclick="window.saveEdit('${commentId}')">Save</button>
            </div>
        </div>
    `;

    // Hide action buttons
    if (actionsEl) actionsEl.style.display = 'none';

    // Focus textarea
    const textarea = document.getElementById(`comment-edit-textarea-${commentId}`);
    if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }
}

/**
 * Cancel edit mode and restore original content
 * @param {string} commentId - Comment UUID
 */
function cancelEdit(commentId) {
    // Just reload comments to restore original state
    loadComments();
}

/**
 * Save edited comment
 * @param {string} commentId - Comment UUID
 */
async function saveEdit(commentId) {
    const textarea = document.getElementById(`comment-edit-textarea-${commentId}`);
    if (!textarea) return;

    const newMessage = textarea.value.trim();
    if (!newMessage) {
        alert('Message cannot be empty');
        return;
    }

    try {
        const client = await getSupabase();
        if (!client) {
            console.error('Database unavailable for edit');
            return;
        }

        // First, get the current comment to preserve original if needed
        const { data: currentComment, error: fetchError } = await client
            .from('seahawks_comments')
            .select('message, original_message')
            .eq('id', commentId)
            .single();

        if (fetchError) throw fetchError;

        // Prepare update data
        const updateData = {
            message: newMessage,
            edited_at: new Date().toISOString()
        };

        // If this is the first edit, preserve the original message
        if (!currentComment.original_message) {
            updateData.original_message = currentComment.message;
        }

        // Update the comment
        const { error: updateError } = await client
            .from('seahawks_comments')
            .update(updateData)
            .eq('id', commentId);

        if (updateError) throw updateError;

        // Reload comments to show updated state
        loadComments();
    } catch (error) {
        console.error('Failed to save edit:', error);
        alert('Failed to save changes. Please try again.');
    }
}

/**
 * Delete a comment (soft delete)
 * @param {string} commentId - Comment UUID
 */
function deleteComment(commentId) {
    showConfirmModal('Are you sure you want to delete this comment?', async () => {
        try {
            const client = await getSupabase();
            if (!client) {
                alert('Database unavailable. Please try again.');
                return;
            }

            const { error } = await client
                .from('seahawks_comments')
                .update({ is_deleted: true })
                .eq('id', commentId);

            if (error) throw error;

            // Reload comments
            loadComments();
        } catch (error) {
            console.error('Failed to delete comment:', error);
            alert('Failed to delete. Please try again.');
        }
    });
}

/**
 * Get device and browser info using shared DeviceUtils
 */
function getDeviceInfo() {
    return DeviceUtils.getDeviceInfo();
}

/**
 * Get IP and geo info using shared LocationUtils
 * Uses robust IPv4 lookup with fallbacks
 */
async function getIpInfo() {
    return await LocationUtils.getIPv4Location();
}

/**
 * Submit comment/contact form
 */
async function submitComment(event) {
    event.preventDefault();

    const form = document.getElementById('comment-form');
    const submitBtn = document.getElementById('submit-btn');
    const statusEl = document.getElementById('form-status');
    const nameInput = document.getElementById('comment-name');
    const emailInput = document.getElementById('comment-email');
    const messageInput = document.getElementById('comment-message');
    const selfDestructCheckbox = document.getElementById('self-destruct-checkbox');

    if (!form || !messageInput) return;

    // Disable form during submission
    submitBtn.disabled = true;
    statusEl.textContent = '';
    statusEl.className = 'form-status';

    try {
        const client = await getSupabase();
        if (!client) {
            statusEl.textContent = 'Database unavailable. Please try again.';
            statusEl.classList.add('error');
            submitBtn.disabled = false;
            return;
        }
        const isFrankMode = currentMode === 'maki';

        // Collect device info
        const deviceInfo = getDeviceInfo();

        // Get IP/geo info (don't block on this)
        const ipInfo = await getIpInfo();

        // Local time info
        const now = new Date();
        const localTime = now.toLocaleString();
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

        const { error } = await client
            .from('seahawks_comments')
            .insert({
                // User input
                name: nameInput.value.trim() || 'Anonymous',
                email: emailInput.value.trim() || null,
                message: messageInput.value.trim(),

                // Mode flags
                is_frank: isFrankMode,
                self_destruct: isFrankMode && selfDestructCheckbox.checked,

                // Timestamps
                local_time: localTime,
                timezone: timezone,

                // Device info
                ...deviceInfo,

                // IP/Geo info
                ...ipInfo,

                // Tracking
                referrer: document.referrer || null,
                page_url: window.location.href
            });

        if (error) throw error;

        // Success
        statusEl.textContent = isFrankMode
            ? BLOG_CONFIG.strings.commentPosted
            : BLOG_CONFIG.strings.messageSent;
        statusEl.classList.add('success');

        // Auto-clear success message after 3 seconds
        setTimeout(() => {
            statusEl.textContent = '';
            statusEl.className = 'form-status';
        }, 3000);

        // Save name/email to localStorage before clearing form
        saveCommentFormValues(nameInput.value.trim(), emailInput.value.trim());

        // Clear form
        form.reset();

        // Restore name/email from localStorage after reset
        const savedName = localStorage.getItem('seahawks_comment_name');
        const savedEmail = localStorage.getItem('seahawks_comment_email');
        if (savedName && nameInput) nameInput.value = savedName;
        if (savedEmail && emailInput) emailInput.value = savedEmail;

        // Reload comments if in Maki mode
        if (isFrankMode) {
            loadComments();
        }
    } catch (error) {
        console.error('Failed to submit:', error);
        statusEl.textContent = BLOG_CONFIG.strings.sendError;
        statusEl.classList.add('error');
    } finally {
        submitBtn.disabled = false;
    }
}

/**
 * Initialize comment form with localStorage persistence
 */
function initCommentForm() {
    const form = document.getElementById('comment-form');
    const nameInput = document.getElementById('comment-name');
    const emailInput = document.getElementById('comment-email');

    if (!form) return;

    // Load saved values from localStorage (wrapped in try-catch for mobile browsers)
    try {
        const savedName = localStorage.getItem('seahawks_comment_name');
        const savedEmail = localStorage.getItem('seahawks_comment_email');

        if (savedName && nameInput) {
            nameInput.value = savedName;
        }
        if (savedEmail && emailInput) {
            emailInput.value = savedEmail;
        }
    } catch (e) {
        // localStorage unavailable (private browsing, etc.) - silently continue
        console.warn('localStorage unavailable:', e.message);
    }

    // Add submit handler
    form.addEventListener('submit', submitComment);
}

/**
 * Save comment form values to localStorage
 */
function saveCommentFormValues(name, email) {
    try {
        if (name) {
            localStorage.setItem('seahawks_comment_name', name);
        }
        if (email) {
            localStorage.setItem('seahawks_comment_email', email);
        }
    } catch (e) {
        // localStorage unavailable - silently continue
    }
}

/**
 * Initialize author avatar click → lightbox
 */
function initAvatarLightbox() {
    const avatar = document.getElementById('author-avatar');
    if (avatar) {
        avatar.addEventListener('click', () => {
            const config = getModeConfig();
            openLightbox(config.authorPhoto, config.authorName);
        });
    }
}

// Expose functions to global scope for onclick handlers
window.togglePost = togglePost;
window.loadMorePosts = loadMorePosts;
window.cycleLogo = cycleLogo;
window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;
window.editComment = editComment;
window.saveEdit = saveEdit;
window.cancelEdit = cancelEdit;
window.deleteComment = deleteComment;

/**
 * Initialize scroll-to-top button
 * Shows after scrolling 300px, smooth scrolls to top on click
 */
function initScrollToTop() {
    const btn = document.getElementById('scroll-to-top');
    if (!btn) return;

    const scrollThreshold = 300;

    // Show/hide based on scroll position
    window.addEventListener('scroll', () => {
        if (window.scrollY > scrollThreshold) {
            btn.classList.add('visible');
        } else {
            btn.classList.remove('visible');
        }
    }, { passive: true });

    // Scroll to top on click
    btn.addEventListener('click', () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
}

/**
 * Initialize the application
 */
async function init() {
    // Load device configs from database FIRST (needed for isFrank/isCat)
    // This ensures toggle visibility works even if DB has different devices than defaults
    await loadDeviceConfigs();

    // Frank starts in Maki mode by default (everyone else stays Maqqi)
    if (isFrank()) {
        currentMode = 'maki';
        const checkbox = document.getElementById('mode-toggle');
        if (checkbox) checkbox.checked = true;
        console.log('🎭 Frank detected - starting in Maki mode');
    }

    // Initialize toggle (needs device configs loaded first)
    initToggle();

    // Initialize persona (sets sidebar, info boxes, comment section for default mode)
    updatePersona();

    // Initialize lightbox
    initLightbox();

    // Initialize avatar lightbox
    initAvatarLightbox();

    // Initialize comment form
    initCommentForm();

    // Initialize scroll-to-top button
    initScrollToTop();

    // Load initial posts (always starts in default mode)
    loadPosts();
}

// Initialize - handle case where DOM already loaded (fixes mobile race condition)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
