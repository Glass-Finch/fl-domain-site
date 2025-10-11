// Session UI Module
// Handles session navigator, events table, timeline rendering
// Ensures all Frank comments are linked to sessions

import supabaseConfig from '../../../js/supabase-config.js';

/**
 * Escape HTML special characters
 * @param {string} text - Text to escape
 * @returns {string} Escaped text
 */
export function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Extract comment ID from URL hash
 * @param {string} url - URL to parse
 * @returns {number|null} Comment ID or null
 */
function extractCommentIdFromUrl(url) {
    if (!url) return null;

    // Match patterns: #comment-62 or #62
    const match = url.match(/#comment-(\d+)|#(\d+)$/);
    if (!match) return null;

    return parseInt(match[1] || match[2]);
}

/**
 * Hide all visualization containers
 */
export function hideAllVisualizations() {
    const containers = [
        'snapshot-overview',
        'summary-visuals',
        'sessions-navigator',
        'activity-timeline-container',
        'all-events-container'
    ];

    containers.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
}

/**
 * Show overview section with snapshot stats
 * @param {object} snapshot - Snapshot data
 * @param {string} timezone - Selected timezone ('CT' or 'PT')
 * @param {function} formatTimezone - Timezone formatting function
 */
export function showOverview(snapshot, timezone = 'CT', formatTimezone = null) {
    const container = document.getElementById('snapshot-overview');
    if (!container) return;

    document.getElementById('overview-total-events').textContent = snapshot.total_events;

    const startDate = formatTimezone ? formatTimezone(snapshot.date_range_start, timezone, 'date') : new Date(snapshot.date_range_start).toLocaleDateString();
    const endDate = formatTimezone ? formatTimezone(snapshot.date_range_end, timezone, 'date') : new Date(snapshot.date_range_end).toLocaleDateString();
    document.getElementById('overview-date-range').textContent = `${startDate} - ${endDate}`;

    document.getElementById('overview-unique-pages').textContent = snapshot.unique_pages;
    document.getElementById('overview-sessions').textContent = snapshot.session_count;

    container.classList.remove('hidden');
}

/**
 * Render session navigator with accordion UI
 * Includes validation to ensure all Frank comments are linked to sessions
 * @param {Array} events - Visitor log events
 * @param {object} state - Module state
 * @param {string} timezone - Selected timezone ('CT' or 'PT')
 * @param {function} formatTimezone - Timezone formatting function
 */
export async function renderSessionNavigator(events, state, timezone = 'CT', formatTimezone = null) {
    const container = document.getElementById('sessions-navigator');
    const listContainer = document.getElementById('sessions-list');

    if (!container || !listContainer) return;

    // Load ALL comments (Frank + Maki) from blog_comments
    let comments = [];
    try {
        const { data, error } = await state.supabase
            .from('blog_comments')
            .select('comment_id, comment_date, post_url, comment_text, author_name, is_frank, is_maki, session_number, assignment_confidence, assignment_gap_minutes')
            .or('is_frank.eq.true,is_maki.eq.true')
            .order('comment_date', { ascending: true });
        if (!error && data) {
            comments = data;
        }
    } catch (err) {
        console.error('Error loading comments for navigator:', err);
    }

    // Load ALL blog posts with content for word count analysis
    let blogPosts = [];
    try {
        const { data, error } = await state.supabase
            .from('blog_posts')
            .select('post_id, title, url, content, published_at');
        if (!error && data) {
            blogPosts = data;
        }
    } catch (err) {
        console.error('Error loading blog posts for navigator:', err);
    }

    // Load ALL blog comments for preview when Frank navigates to specific comments
    let allCommentsForPreview = [];
    try {
        const { data, error } = await state.supabase
            .from('blog_comments')
            .select('comment_id, comment_text, author_name, is_frank, is_maki');
        if (!error && data) {
            allCommentsForPreview = data;
        }
    } catch (err) {
        console.error('Error loading all comments for preview:', err);
    }

    // Group events by session
    const sessions = {};
    events.forEach(event => {
        const sessionNum = event.session_number;
        if (!sessions[sessionNum]) {
            sessions[sessionNum] = [];
        }
        sessions[sessionNum].push(event);
    });

    /**
     * Calculate content-based time extension for session end
     * @param {object} lastEvent - Last event in session
     * @param {Array} frankComments - Frank comments in session
     * @param {Array} blogPosts - All blog posts with content
     * @returns {number} Extension in minutes
     */
    function calculateSessionExtension(lastEvent, frankComments, blogPosts) {
        // Rule 1: No extension if Frank left a comment (comment time already extends session)
        if (frankComments.length > 0) {
            return 0;
        }

        // Rule 2: No extension if last event came from franklisk.com referral
        if (lastEvent.referral_url && lastEvent.referral_url.includes('franklisk.com')) {
            return 0;
        }

        const lastUrl = lastEvent.landed_url || '';

        // Rule 3: Home page or latest comments → +0.5 min
        if (lastUrl === '/' || lastUrl === 'https://secretblog.shubadub.com/' ||
            lastUrl.includes('/latest-comments')) {
            return 0.5;
        }

        // Rule 4: Try to match blog post and check word count
        const matchedPost = blogPosts.find(post => {
            // Match if the landed URL contains the post URL or vice versa
            return post.url && (lastUrl.includes(post.url) || post.url.includes(lastUrl));
        });

        if (matchedPost && matchedPost.content) {
            const wordCount = matchedPost.content.trim().split(/\s+/).length;
            // ≥1000 words → +10 min, <1000 words → +5 min
            return wordCount >= 1000 ? 10 : 5;
        }

        // Rule 5: Default for any other page → +2 min
        return 2;
    }

    // Clear existing content
    listContainer.innerHTML = '';

    // Track which comments have been assigned to prevent duplicates
    const assignedComments = new Set();

    // Render each session in REVERSE chronological order (most recent first gets comments)
    Object.keys(sessions).sort((a, b) => Number(b) - Number(a)).forEach(sessionNum => {
        const sessionEvents = sessions[sessionNum];
        const firstEvent = sessionEvents[0];
        const lastEvent = sessionEvents[sessionEvents.length - 1];

        // Build unified timeline including events and comments in this session
        const allActivity = [];

        // Add all events
        sessionEvents.forEach(e => {
            allActivity.push({
                time: new Date(e.timestamp),
                type: 'event',
                data: e
            });
        });

        // Find comments that belong to this session (within 60 min of last event)
        // Only assign each comment once (first-come-first-served, processing newest sessions first)
        const sessionStartTime = new Date(firstEvent.timestamp);
        const sessionEndTime = new Date(lastEvent.timestamp);

        comments.forEach(c => {
            // Skip if already assigned to another session
            if (assignedComments.has(c.comment_id)) return;

            const commentTime = new Date(c.comment_date);

            // Frank: Trust database session assignment
            if (c.is_frank && c.session_number === parseInt(sessionNum)) {
                allActivity.push({
                    time: commentTime,
                    type: 'comment',
                    data: c
                });
                // Mark as assigned
                assignedComments.add(c.comment_id);
            }
            // Maki: Time-based assignment (0-60 min after session end)
            else if (c.is_maki) {
                const gapMinutes = (commentTime - sessionEndTime) / (1000 * 60);
                if ((commentTime >= sessionStartTime && commentTime <= sessionEndTime) ||
                    (gapMinutes >= 0 && gapMinutes <= 60)) {
                    allActivity.push({
                        time: commentTime,
                        type: 'comment',
                        data: c
                    });
                    // Mark as assigned
                    assignedComments.add(c.comment_id);
                }
            }
        });

        // Sort by time
        allActivity.sort((a, b) => a.time - b.time);

        // Calculate duration: Start = first event (never comment), End = last event or Frank comment within 60min
        // Session start time is always first page visit (Frank can't comment before visiting)
        const startTime = new Date(firstEvent.timestamp);

        // End time extends to last Frank comment if it's within 60 min of last event
        const lastEventTime = new Date(lastEvent.timestamp);
        const frankComments = allActivity.filter(a =>
            a.type === 'comment' && a.data.is_frank === true
        );

        let endTime = lastEventTime;
        if (frankComments.length > 0) {
            const lastComment = frankComments[frankComments.length - 1];
            const gapMinutes = (lastComment.time - lastEventTime) / (1000 * 60);
            // Only extend end time if comment is within 60 min of last event
            if (gapMinutes >= 0 && gapMinutes <= 60) {
                endTime = lastComment.time;
            }
        }

        // Apply content-based time extension
        const extensionMinutes = calculateSessionExtension(lastEvent, frankComments, blogPosts);
        if (extensionMinutes > 0) {
            endTime = new Date(endTime.getTime() + (extensionMinutes * 60 * 1000));
        }

        const durationMinutes = Math.max(1, Math.round((endTime - startTime) / (1000 * 60)));

        // Check if session has Frank comments (only Frank comments trigger icon)
        const hasFrankComment = allActivity.some(a =>
            a.type === 'comment' && a.data.is_frank === true
        );

        // Get entry referral
        const entryReferral = firstEvent.referral_url || 'Direct';
        const entryDomain = entryReferral !== 'Direct' ? new URL(entryReferral).hostname : 'Direct';

        // Create session header
        const sessionDiv = document.createElement('div');
        sessionDiv.className = 'border border-dark-border rounded-lg overflow-hidden';

        const header = document.createElement('div');
        header.className = 'bg-dark-elevated p-3 cursor-pointer hover:bg-dark-border transition-colors flex items-center justify-between';

        // Format timestamps with selected timezone
        const startTimeStr = formatTimezone ? formatTimezone(firstEvent.timestamp, timezone, 'datetime') : new Date(firstEvent.timestamp).toLocaleString();
        const endTimeStr = formatTimezone ? formatTimezone(endTime, timezone, 'time') : endTime.toLocaleTimeString();

        header.innerHTML = `
            <div class="flex-1">
                <span class="text-white font-medium">Session ${sessionNum}</span>
                ${hasFrankComment ? '<span class="ml-2">💬</span>' : ''}
                <span class="text-dark-muted text-sm ml-2">
                    ${startTimeStr} - ${endTimeStr}
                </span>
            </div>
            <div class="flex items-center space-x-4 text-sm text-dark-muted">
                <span>${durationMinutes} min</span>
                <span>${sessionEvents.length} pages</span>
                <span class="text-xs max-w-[200px] truncate">${entryDomain}</span>
                <svg class="w-4 h-4 transition-transform session-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                </svg>
            </div>
        `;

        // Create session content (hidden by default)
        const content = document.createElement('div');
        content.className = 'hidden bg-dark-surface border-t border-dark-border';

        const eventsList = document.createElement('div');
        eventsList.className = 'p-3 space-y-1';

        // Extract comment IDs from allActivity (which respects assignment tracking)
        const assignedCommentIds = new Set(
            allActivity
                .filter(a => a.type === 'comment')
                .map(a => a.data.comment_id)
        );

        // Fetch blog posts and comments for this session (async)
        const sessionStart = startTime.getTime();
        const sessionEnd = endTime.getTime() + (60 * 60 * 1000); // +1 hour buffer

        state.supabase
            .from('blog_posts')
            .select('post_id, title, url, published_at')
            .gte('published_at', new Date(sessionStart).toISOString())
            .lte('published_at', new Date(sessionEnd).toISOString())
            .then(({ data: blogPosts }) => {
                // Query comments by ID instead of time range to ensure ALL assigned comments are fetched
                // This fixes the bug where comments outside the time buffer wouldn't render despite showing icon
                const commentPromise = assignedCommentIds.size > 0
                    ? state.supabase
                        .from('blog_comments')
                        .select('comment_id, post_id, post_url, author_name, comment_text, comment_date, is_maki, is_frank')
                        .in('comment_id', Array.from(assignedCommentIds))
                    : Promise.resolve({ data: [] });

                commentPromise.then(({ data: blogComments }) => {
                        // Merge events with blog data
                        const allSessionEvents = [];

                        // Add page visit events
                        sessionEvents.forEach(event => {
                            allSessionEvents.push({
                                timestamp: new Date(event.timestamp),
                                type: 'page_visit',
                                data: event
                            });
                        });

                        // Add blog posts
                        if (blogPosts) {
                            blogPosts.forEach(post => {
                                allSessionEvents.push({
                                    timestamp: new Date(post.published_at),
                                    type: 'blog_post',
                                    data: post
                                });
                            });
                        }

                        // Add blog comments - query now fetches ALL assigned comments by ID
                        if (blogComments) {
                            blogComments.forEach(comment => {
                                allSessionEvents.push({
                                    timestamp: new Date(comment.comment_date),
                                    type: comment.is_maki ? 'maki_comment' : 'frank_comment',
                                    data: comment
                                });
                            });
                        }

                        // Sort by timestamp
                        allSessionEvents.sort((a, b) => a.timestamp - b.timestamp);

                        // Clear and re-render
                        eventsList.innerHTML = '';

                        allSessionEvents.forEach(item => {
                            const eventDiv = document.createElement('div');
                            const time = formatTimezone ? formatTimezone(item.timestamp, timezone, 'time') : item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                            if (item.type === 'page_visit') {
                                const event = item.data;

                                // Extract comment ID from URL if present
                                const commentId = extractCommentIdFromUrl(event.landed_url);
                                const targetComment = commentId ? allCommentsForPreview.find(c => c.comment_id === commentId) : null;

                                // Referral logic
                                let referralText = 'Direct';
                                let referralClass = '';
                                if (event.referral_url) {
                                    try {
                                        const url = new URL(event.referral_url);
                                        if (url.hostname.includes('secretblog.shubadub.com')) {
                                            referralText = url.pathname || '/';
                                        } else {
                                            // External referral - show hostname and highlight
                                            referralText = url.hostname;
                                            referralClass = 'bg-brand-blue bg-opacity-10 border-l-2 border-brand-blue';
                                        }
                                    } catch (e) {
                                        referralText = event.referral_url;
                                    }
                                }

                                // If navigating to specific comment, use special styling
                                if (targetComment) {
                                    referralClass = 'bg-warning bg-opacity-10 border-l-2 border-warning';
                                }

                                // Title: show "Post Title → Comment #62" if comment navigation
                                let displayTitle = event.landed_title || event.landed_url;
                                if (targetComment) {
                                    const postTitle = event.landed_title || 'Post';
                                    displayTitle = `${postTitle} → Comment #${commentId}`;
                                }

                                eventDiv.className = `flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors ${referralClass}`;

                                // Build HTML with comment preview if present
                                let innerHTML = `
                                    <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                                    <div class="flex-1 min-w-0">
                                        <div class="text-white truncate">${escapeHtml(displayTitle)}</div>
                                        <div class="text-dark-muted text-xs truncate">← ${escapeHtml(referralText)}</div>
                                `;

                                // Add comment preview if navigating to specific comment
                                if (targetComment) {
                                    const authorBadgeColor = targetComment.is_frank ? 'brand-blue' :
                                                             targetComment.is_maki ? 'brand-purple' : 'dark-muted';
                                    const authorLabel = targetComment.is_frank ? 'Frank' :
                                                       targetComment.is_maki ? 'Maki' : targetComment.author_name;

                                    // Truncate to 100 words (preserve HTML)
                                    const words = targetComment.comment_text.split(/\s+/);
                                    const truncated = words.slice(0, 100).join(' ') + (words.length > 100 ? '...' : '');

                                    innerHTML += `
                                        <div class="mt-2 p-2 bg-dark-surface rounded border border-dark-border">
                                            <div class="flex items-center space-x-2 mb-1">
                                                <span class="text-xs px-1.5 py-0.5 bg-${authorBadgeColor} bg-opacity-20 text-${authorBadgeColor} rounded">${authorLabel}</span>
                                            </div>
                                            <div class="text-xs text-dark-muted leading-relaxed">${truncated}</div>
                                        </div>
                                    `;
                                }

                                innerHTML += `</div>`;
                                eventDiv.innerHTML = innerHTML;
                            } else if (item.type === 'blog_post') {
                                const post = item.data;
                                eventDiv.className = 'flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors bg-success bg-opacity-10 border-l-2 border-success';
                                eventDiv.innerHTML = `
                                    <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-center space-x-2">
                                            <span class="text-xs">📝</span>
                                            <a href="#" class="text-success hover:underline truncate blog-event-link" data-post-id="${post.post_id}">${escapeHtml(post.title)}</a>
                                        </div>
                                        <div class="text-dark-muted text-xs">Blog post published</div>
                                    </div>
                                `;
                            } else if (item.type === 'maki_comment' || item.type === 'frank_comment') {
                                const comment = item.data;
                                const color = item.type === 'maki_comment' ? 'brand-purple' : 'brand-blue';
                                const label = item.type === 'maki_comment' ? 'Maki' : 'Frank';
                                const preview = comment.comment_text.substring(0, 60) + (comment.comment_text.length > 60 ? '...' : '');

                                // Confidence badge
                                const confidence = comment.assignment_confidence || 'none';
                                const confidenceBadges = {
                                    'high': '<span class="text-xs px-1.5 py-0.5 bg-success bg-opacity-20 text-success rounded" title="High confidence: URL match + 0-60 min from session start">🟢</span>',
                                    'medium': '<span class="text-xs px-1.5 py-0.5 bg-warning bg-opacity-20 text-warning rounded" title="Medium confidence: URL match + 60-120 min from session start">🟡</span>',
                                    'low': '<span class="text-xs px-1.5 py-0.5 bg-error bg-opacity-20 text-error rounded" title="Low confidence: No URL match, time proximity only">🔴</span>',
                                    'none': '<span class="text-xs px-1.5 py-0.5 bg-dark-border text-dark-muted rounded" title="No match found">⚫</span>'
                                };
                                const confidenceBadge = confidenceBadges[confidence] || confidenceBadges['none'];

                                eventDiv.className = `flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors bg-${color} bg-opacity-10 border-l-2 border-${color}`;
                                eventDiv.innerHTML = `
                                    <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-center space-x-2">
                                            <span class="text-xs">💬</span>
                                            <a href="#" class="text-${color} hover:underline truncate blog-event-link" data-post-id="${comment.post_id}" data-comment-id="${comment.comment_id}">${label} commented</a>
                                            ${confidenceBadge}
                                        </div>
                                        <div class="text-dark-muted text-xs truncate">${escapeHtml(preview)}</div>
                                    </div>
                                `;
                            }

                            eventsList.appendChild(eventDiv);
                        });

                        // Add click handlers for blog links
                        eventsList.querySelectorAll('.blog-event-link').forEach(link => {
                            link.addEventListener('click', (e) => {
                                e.preventDefault();
                                const postId = link.dataset.postId;
                                const commentId = link.dataset.commentId;
                                navigateToBlogPost(postId, commentId);
                            });
                        });
                    });
            });

        // Initially render just the page visits (blog data will load async)
        sessionEvents.forEach((event, index) => {
            const eventDiv = document.createElement('div');
            const time = formatTimezone ? formatTimezone(event.timestamp, timezone, 'time') : new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            // Extract comment ID from URL if present
            const commentId = extractCommentIdFromUrl(event.landed_url);
            const targetComment = commentId ? allCommentsForPreview.find(c => c.comment_id === commentId) : null;

            // Referral logic
            let referralText = 'Direct';
            let referralClass = '';
            if (event.referral_url) {
                try {
                    const url = new URL(event.referral_url);
                    if (url.hostname.includes('secretblog.shubadub.com')) {
                        referralText = url.pathname || '/';
                    } else {
                        // External referral - show hostname and highlight
                        referralText = url.hostname;
                        referralClass = 'bg-brand-blue bg-opacity-10 border-l-2 border-brand-blue';
                    }
                } catch (e) {
                    referralText = event.referral_url;
                }
            }

            // If navigating to specific comment, use special styling
            if (targetComment) {
                referralClass = 'bg-warning bg-opacity-10 border-l-2 border-warning';
            }

            // Title: show "Post Title → Comment #62" if comment navigation
            let displayTitle = event.landed_title || event.landed_url;
            if (targetComment) {
                const postTitle = event.landed_title || 'Post';
                displayTitle = `${postTitle} → Comment #${commentId}`;
            }

            eventDiv.className = `flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors ${referralClass}`;

            // Build HTML with comment preview if present
            let innerHTML = `
                <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                <div class="flex-1 min-w-0">
                    <div class="text-white truncate">${escapeHtml(displayTitle)}</div>
                    <div class="text-dark-muted text-xs truncate">← ${escapeHtml(referralText)}</div>
            `;

            // Add comment preview if navigating to specific comment
            if (targetComment) {
                const authorBadgeColor = targetComment.is_frank ? 'brand-blue' :
                                         targetComment.is_maki ? 'brand-purple' : 'dark-muted';
                const authorLabel = targetComment.is_frank ? 'Frank' :
                                   targetComment.is_maki ? 'Maki' : targetComment.author_name;

                // Truncate to 100 words (preserve HTML)
                const words = targetComment.comment_text.split(/\s+/);
                const truncated = words.slice(0, 100).join(' ') + (words.length > 100 ? '...' : '');

                innerHTML += `
                    <div class="mt-2 p-2 bg-dark-surface rounded border border-dark-border">
                        <div class="flex items-center space-x-2 mb-1">
                            <span class="text-xs px-1.5 py-0.5 bg-${authorBadgeColor} bg-opacity-20 text-${authorBadgeColor} rounded">${authorLabel}</span>
                        </div>
                        <div class="text-xs text-dark-muted leading-relaxed">${truncated}</div>
                    </div>
                `;
            }

            innerHTML += `</div>`;
            eventDiv.innerHTML = innerHTML;

            eventsList.appendChild(eventDiv);
        });

        content.appendChild(eventsList);

        // Toggle functionality
        header.addEventListener('click', () => {
            const isHidden = content.classList.contains('hidden');
            content.classList.toggle('hidden');
            const chevron = header.querySelector('.session-chevron');
            if (chevron) {
                chevron.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
            }
        });

        sessionDiv.appendChild(header);
        sessionDiv.appendChild(content);
        listContainer.appendChild(sessionDiv);
    });

    container.classList.remove('hidden');

    // ========================================================================
    // PHASE 3 VALIDATION: Show confidence breakdown for Frank comment assignments
    // ========================================================================
    const frankComments = comments.filter(c => c.is_frank === true);

    // Count by confidence level
    const confidenceCounts = {
        high: 0,
        medium: 0,
        low: 0,
        none: 0
    };

    frankComments.forEach(c => {
        const confidence = c.assignment_confidence || 'none';
        if (confidenceCounts[confidence] !== undefined) {
            confidenceCounts[confidence]++;
        }
    });

    // Always show confidence summary
    const summaryDiv = document.createElement('div');
    summaryDiv.className = 'p-4 bg-dark-elevated border border-dark-border rounded-lg mb-4';
    summaryDiv.innerHTML = `
        <p class="text-white font-medium mb-2">📊 Frank Comment Assignment Summary</p>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div class="text-center">
                <div class="text-success text-2xl">🟢</div>
                <div class="text-white font-medium">${confidenceCounts.high}</div>
                <div class="text-xs text-dark-muted">High</div>
            </div>
            <div class="text-center">
                <div class="text-warning text-2xl">🟡</div>
                <div class="text-white font-medium">${confidenceCounts.medium}</div>
                <div class="text-xs text-dark-muted">Medium</div>
            </div>
            <div class="text-center">
                <div class="text-error text-2xl">🔴</div>
                <div class="text-white font-medium">${confidenceCounts.low}</div>
                <div class="text-xs text-dark-muted">Low</div>
            </div>
            <div class="text-center">
                <div class="text-dark-muted text-2xl">⚫</div>
                <div class="text-white font-medium">${confidenceCounts.none}</div>
                <div class="text-xs text-dark-muted">No Match</div>
            </div>
        </div>
        <p class="text-xs text-dark-muted mt-3">
            Total: ${frankComments.length} Frank comments •
            ${confidenceCounts.high + confidenceCounts.medium + confidenceCounts.low} assigned to sessions
        </p>
    `;
    listContainer.prepend(summaryDiv);

    // Log results
    console.log('📊 Frank comment assignment confidence:', confidenceCounts);
    if (confidenceCounts.none > 0) {
        const unmatchedComments = frankComments.filter(c => c.assignment_confidence === 'none');
        console.warn(`⚠️ ${confidenceCounts.none} Frank comment(s) with no session match:`, unmatchedComments);
    } else {
        console.log('✅ All Frank comments assigned to sessions');
    }
}

/**
 * Render events table
 * @param {Array} events - Visitor log events
 * @param {object} state - Module state
 * @param {function} navigateToBlogPost - Function to navigate to blog post details
 * @param {string} timezone - Selected timezone ('CT' or 'PT')
 * @param {function} formatTimezone - Timezone formatting function
 */
export async function renderEventsTable(events, state, navigateToBlogPost, timezone = 'CT', formatTimezone = null) {
    const container = document.getElementById('all-events-container');
    const tbody = document.getElementById('events-table-body');
    const searchInput = document.getElementById('events-search');

    if (!container || !tbody) return;

    // Fetch blog posts and comments
    const { data: blogPosts } = await state.supabase
        .from('blog_posts')
        .select('post_id, title, url, published_at');

    const { data: blogComments } = await state.supabase
        .from('blog_comments')
        .select('comment_id, post_id, post_url, author_name, comment_text, comment_date, is_maki, is_frank')
        .or('is_maki.eq.true,is_frank.eq.true');

    // Create unified event array
    const allEvents = [];

    // Add visitor events
    events.forEach(event => {
        allEvents.push({
            timestamp: new Date(event.timestamp),
            type: 'page_visit',
            title: event.landed_title || 'Untitled',
            url: event.landed_url,
            referral: event.referral_url,
            session: event.session_number,
            data: event
        });
    });

    // Add blog posts
    if (blogPosts) {
        blogPosts.forEach(post => {
            allEvents.push({
                timestamp: new Date(post.published_at),
                type: 'blog_post',
                title: post.title,
                url: post.url,
                postId: post.post_id,
                session: '-',
                data: post
            });
        });
    }

    // Add blog comments
    if (blogComments) {
        blogComments.forEach(comment => {
            allEvents.push({
                timestamp: new Date(comment.comment_date),
                type: comment.is_maki ? 'maki_comment' : 'frank_comment',
                title: comment.comment_text.substring(0, 100) + (comment.comment_text.length > 100 ? '...' : ''),
                url: comment.post_url,
                postId: comment.post_id,
                commentId: comment.comment_id,
                session: '-',
                data: comment
            });
        });
    }

    // Sort by timestamp (descending - latest first)
    allEvents.sort((a, b) => b.timestamp - a.timestamp);

    // Store all events for filtering and pagination
    let filteredEvents = [...allEvents];
    let currentPage = 0;
    const itemsPerPage = 20;
    let currentSort = { column: 'timestamp', direction: 'desc' };

    // Render function with pagination
    function render(eventsToRender, append = false) {
        if (!append) {
            tbody.innerHTML = '';
            currentPage = 0;
        }

        const startIdx = append ? currentPage * itemsPerPage : 0;
        const endIdx = startIdx + itemsPerPage;
        const eventsToShow = eventsToRender.slice(startIdx, endIdx);

        eventsToShow.forEach(event => {
            const row = document.createElement('tr');
            let rowClass = 'border-b border-dark-border hover:bg-dark-elevated transition-colors';

            // Different styling for different event types
            if (event.type === 'blog_post') rowClass += ' bg-success bg-opacity-5';
            if (event.type === 'maki_comment') rowClass += ' bg-brand-purple bg-opacity-5';
            if (event.type === 'frank_comment') rowClass += ' bg-brand-blue bg-opacity-5';

            row.className = rowClass;

            const timestamp = formatTimezone ? formatTimezone(event.timestamp, timezone, 'datetime') : event.timestamp.toLocaleString();
            let eventTypeBadge = '';

            switch(event.type) {
                case 'page_visit':
                    eventTypeBadge = '<span class="px-2 py-1 bg-dark-elevated text-dark-text text-xs rounded">Page Visit</span>';
                    break;
                case 'blog_post':
                    eventTypeBadge = '<span class="px-2 py-1 bg-success text-white text-xs rounded">📝 Blog Post</span>';
                    break;
                case 'maki_comment':
                    eventTypeBadge = '<span class="px-2 py-1 bg-brand-purple text-white text-xs rounded">💬 Maki</span>';
                    break;
                case 'frank_comment':
                    eventTypeBadge = '<span class="px-2 py-1 bg-brand-blue text-white text-xs rounded">💬 Frank</span>';
                    break;
            }

            const referral = event.referral ? (new URL(event.referral).hostname) : '-';
            const title = event.title || 'Untitled';
            const url = event.url || '-';

            // Make title clickable if it's a blog event
            let titleHtml = escapeHtml(title);
            if (event.type !== 'page_visit' && event.postId) {
                titleHtml = `<a href="#" class="blog-event-link text-brand-blue hover:underline" data-post-id="${event.postId}" data-comment-id="${event.commentId || ''}">${escapeHtml(title)}</a>`;
            }

            row.innerHTML = `
                <td class="px-4 py-3 text-sm">${escapeHtml(timestamp)}</td>
                <td class="px-4 py-3 text-sm">${eventTypeBadge}</td>
                <td class="px-4 py-3 text-sm truncate max-w-xs">${titleHtml}</td>
                <td class="px-4 py-3 text-sm truncate max-w-xs">${escapeHtml(url)}</td>
                <td class="px-4 py-3 text-sm truncate">${escapeHtml(referral)}</td>
                <td class="px-4 py-3 text-sm text-center">${event.session}</td>
            `;

            tbody.appendChild(row);
        });

        // Add click handlers for blog event links
        tbody.querySelectorAll('.blog-event-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const postId = link.dataset.postId;
                const commentId = link.dataset.commentId;
                navigateToBlogPost(postId, commentId);
            });
        });

        // Update or add Load More button
        updateLoadMoreButton();
    }

    // Update Load More button visibility
    function updateLoadMoreButton() {
        let loadMoreBtn = document.getElementById('events-load-more-btn');

        if (!loadMoreBtn) {
            // Create Load More button if it doesn't exist
            loadMoreBtn = document.createElement('button');
            loadMoreBtn.id = 'events-load-more-btn';
            loadMoreBtn.className = 'mt-4 w-full px-4 py-2 bg-brand-blue hover:bg-opacity-80 text-white rounded-lg transition-colors';
            loadMoreBtn.textContent = 'Load More';
            loadMoreBtn.addEventListener('click', () => {
                currentPage++;
                render(filteredEvents, true);
            });
            container.querySelector('.overflow-x-auto').after(loadMoreBtn);
        }

        // Show/hide based on whether there are more events
        const totalShown = (currentPage + 1) * itemsPerPage;
        if (totalShown >= filteredEvents.length) {
            loadMoreBtn.classList.add('hidden');
        } else {
            loadMoreBtn.classList.remove('hidden');
            loadMoreBtn.textContent = `Load More (${Math.min(itemsPerPage, filteredEvents.length - totalShown)} of ${filteredEvents.length - totalShown} remaining)`;
        }
    }

    // Sorting function
    function sortEvents(column) {
        if (currentSort.column === column) {
            currentSort.direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
            currentSort.column = column;
            currentSort.direction = 'desc';
        }

        filteredEvents.sort((a, b) => {
            let aVal, bVal;

            switch(column) {
                case 'timestamp':
                    aVal = a.timestamp.getTime();
                    bVal = b.timestamp.getTime();
                    break;
                case 'type':
                    aVal = a.type;
                    bVal = b.type;
                    break;
                case 'title':
                    aVal = a.title?.toLowerCase() || '';
                    bVal = b.title?.toLowerCase() || '';
                    break;
                case 'url':
                    aVal = a.url?.toLowerCase() || '';
                    bVal = b.url?.toLowerCase() || '';
                    break;
                case 'session':
                    aVal = a.session === '-' ? -1 : parseInt(a.session);
                    bVal = b.session === '-' ? -1 : parseInt(b.session);
                    break;
                default:
                    return 0;
            }

            if (currentSort.direction === 'asc') {
                return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
            } else {
                return aVal < bVal ? 1 : aVal > bVal ? -1 : 0;
            }
        });

        render(filteredEvents);
    }

    // Add click handlers to table headers for sorting
    const headers = container.querySelectorAll('th');
    const columnMap = ['timestamp', 'type', 'title', 'url', 'referral', 'session'];

    headers.forEach((header, index) => {
        if (columnMap[index] && columnMap[index] !== 'referral') { // Skip referral column
            header.addEventListener('click', () => {
                sortEvents(columnMap[index]);
            });
        }
    });

    // Initial render
    render(filteredEvents);

    // Search functionality
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            filteredEvents = allEvents.filter(event => {
                return (event.title?.toLowerCase().includes(query)) ||
                       (event.url?.toLowerCase().includes(query));
            });
            render(filteredEvents);
        });
    }

    container.classList.remove('hidden');
}

