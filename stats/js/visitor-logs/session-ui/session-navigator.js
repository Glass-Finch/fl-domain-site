// Session Navigator Module
// Handles session accordion UI rendering

import { getValidFilteredIPs } from '../../utils.js';
import { getQuoteDisplay, parseEventData, getEventBadgeColor, getEventDisplayName } from '../click-events-analysis.js';
import {
    escapeHtml,
    extractCommentIdFromUrl,
    extractDomain,
    calculateSessionExtension,
    getConfidenceBadge
} from './session-helpers.js';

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

    // Load ALL visitor_sessions with IP and connection_label for the snapshot date range
    let visitorSessionsByIP = {};
    let visitorSessionsByTime = [];
    let clickEventsBySessionId = {};

    try {
        // Get snapshot date range
        const snapshotStartDate = state.currentSnapshot?.date_range_start;
        const snapshotEndDate = state.currentSnapshot?.date_range_end;

        if (snapshotStartDate && snapshotEndDate) {
            // Apply IP filtering to exclude filtered IPs
            const validFilteredIPs = getValidFilteredIPs();
            let query = state.supabase
                .from('visitor_sessions')
                .select('session_id, ip_address, connection_label, session_start')
                .gte('session_start', snapshotStartDate)
                .lte('session_start', snapshotEndDate)
                .order('session_start', { ascending: true });

            // Filter out excluded IPs if any exist
            if (validFilteredIPs.length > 0) {
                query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
            }

            const { data: allVisitorSessions, error: sessionsError } = await query;

            if (!sessionsError && allVisitorSessions) {
                // Group by IP for lookup
                allVisitorSessions.forEach(vs => {
                    if (vs.ip_address) {
                        if (!visitorSessionsByIP[vs.ip_address]) {
                            visitorSessionsByIP[vs.ip_address] = [];
                        }
                        visitorSessionsByIP[vs.ip_address].push(vs);
                    }
                });

                // Store all for time-based matching
                visitorSessionsByTime = allVisitorSessions;

                console.log(`Loaded ${allVisitorSessions.length} visitor sessions for IP matching`);
            }
        }

        // Load click events from visitor_sessions with proper IP filtering
        // Build query with date range filtering
        let clickSessionQuery = state.supabase
            .from('visitor_sessions')
            .select('session_id, ip_address')
            .gte('session_start', snapshotStartDate)
            .lte('session_start', snapshotEndDate);

        // Apply IP filtering to exclude filtered IPs (if any)
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            clickSessionQuery = clickSessionQuery.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        const { data: visitorSessions, error: sessionsError2 } = await clickSessionQuery;

        if (!sessionsError2 && visitorSessions && visitorSessions.length > 0) {
            const sessionIds = visitorSessions.map(s => s.session_id);

            // Query click_events for those session_ids within the date range
            const { data: clickEvents, error: eventsError } = await state.supabase
                .from('click_events')
                .select('session_id, element_type, element_text, element_url, timestamp')
                .in('session_id', sessionIds)
                .gte('timestamp', snapshotStartDate)
                .lte('timestamp', snapshotEndDate)
                .order('timestamp', { ascending: true });

            if (!eventsError && clickEvents) {
                // Group click events by session_id for easy lookup
                clickEvents.forEach(event => {
                    if (!clickEventsBySessionId[event.session_id]) {
                        clickEventsBySessionId[event.session_id] = [];
                    }
                    clickEventsBySessionId[event.session_id].push(event);
                });

                console.log(`Loaded ${clickEvents.length} click events from ${Object.keys(clickEventsBySessionId).length} sessions`);
            }
        }
    } catch (err) {
        console.error('Error loading visitor sessions and click events:', err);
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

    // Clear existing content
    listContainer.innerHTML = '';

    // Track which comments and click events have been assigned to prevent duplicates
    const assignedComments = new Set();
    const assignedClickEvents = new Set();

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

        // Add click events from visitor_sessions that match this session's time window
        Object.entries(clickEventsBySessionId).forEach(([webSessionId, webClickEvents]) => {
            if (webClickEvents.length === 0) return;

            // Check if any click event in this web session falls within the visitor log session time window
            const windowStart = sessionStartTime;
            const windowEnd = new Date(sessionEndTime.getTime() + (60 * 60 * 1000));

            webClickEvents.forEach(clickEvent => {
                const clickKey = `${clickEvent.session_id}-${clickEvent.timestamp}`;
                if (assignedClickEvents.has(clickKey)) return;

                const clickTime = new Date(clickEvent.timestamp);

                if (clickTime >= windowStart && clickTime <= windowEnd) {
                    allActivity.push({
                        time: clickTime,
                        type: 'click_event',
                        data: clickEvent
                    });
                    assignedClickEvents.add(clickKey);
                }
            });
        });

        // Sort by time
        allActivity.sort((a, b) => a.time - b.time);

        // Calculate duration
        const startTime = new Date(firstEvent.timestamp);
        const lastEventTime = new Date(lastEvent.timestamp);
        const frankComments = allActivity.filter(a =>
            a.type === 'comment' && a.data.is_frank === true
        );

        let endTime = lastEventTime;
        if (frankComments.length > 0) {
            const lastComment = frankComments[frankComments.length - 1];
            const gapMinutes = (lastComment.time - lastEventTime) / (1000 * 60);
            if (gapMinutes >= 0 && gapMinutes <= 60) {
                endTime = lastComment.time;
            }
        }

        // Check if click events extend the session end time
        const clickActivitiesForTiming = allActivity.filter(a => a.type === 'click_event');
        if (clickActivitiesForTiming.length > 0) {
            const lastClickEvent = clickActivitiesForTiming[clickActivitiesForTiming.length - 1];
            if (lastClickEvent.time > endTime) {
                endTime = lastClickEvent.time;
            }
        }

        // Apply content-based time extension
        const extensionMinutes = calculateSessionExtension(lastEvent, frankComments, blogPosts);
        if (extensionMinutes > 0) {
            endTime = new Date(endTime.getTime() + (extensionMinutes * 60 * 1000));
        }

        const durationMinutes = Math.max(1, Math.round((endTime - startTime) / (1000 * 60)));

        // Count metrics
        const hasFrankComment = allActivity.some(a =>
            a.type === 'comment' && a.data.is_frank === true
        );
        const clickEventCount = allActivity.filter(a => a.type === 'click_event').length;

        // Match this visitor log session to an IP address
        let sessionIP = null;
        let connectionLabel = null;

        // Strategy 1: If session has click events, get IP from those
        const clickActivities = allActivity.filter(a => a.type === 'click_event');
        if (clickActivities.length > 0) {
            const firstClickEvent = clickActivities[0].data;
            for (const sessionId in clickEventsBySessionId) {
                const clicks = clickEventsBySessionId[sessionId];
                if (clicks.some(c => c.session_id === firstClickEvent.session_id && c.timestamp === firstClickEvent.timestamp)) {
                    const matchedVS = visitorSessionsByTime.find(vs => vs.session_id === sessionId);
                    if (matchedVS) {
                        sessionIP = matchedVS.ip_address;
                        connectionLabel = matchedVS.connection_label;
                        break;
                    }
                }
            }
        }

        // Strategy 2: If no click events, match by session start time (±5 min window)
        if (!sessionIP) {
            const sessionStartMs = startTime.getTime();
            const timeWindow = 5 * 60 * 1000;

            for (const vs of visitorSessionsByTime) {
                if (vs.session_start && vs.ip_address) {
                    const vsStartMs = new Date(vs.session_start).getTime();
                    const timeDiff = Math.abs(vsStartMs - sessionStartMs);

                    if (timeDiff <= timeWindow) {
                        sessionIP = vs.ip_address;
                        connectionLabel = vs.connection_label;
                        break;
                    }
                }
            }
        }

        // Get entry referral
        const entryReferral = firstEvent.referral_url || 'Direct';
        const entryDomain = extractDomain(entryReferral);

        // Create session header
        const sessionDiv = document.createElement('div');
        sessionDiv.className = 'border border-dark-border rounded-lg overflow-hidden';

        const header = document.createElement('div');
        header.className = 'bg-dark-elevated p-3 cursor-pointer hover:bg-dark-border transition-colors flex items-center justify-between';

        // Format timestamps with selected timezone
        const startTimeStr = formatTimezone ? formatTimezone(firstEvent.timestamp, timezone, 'datetime') : new Date(firstEvent.timestamp).toLocaleString();
        const endTimeStr = formatTimezone ? formatTimezone(endTime, timezone, 'time') : endTime.toLocaleTimeString();

        // Count Frank comments and viewed content
        const frankCommentCount = allActivity.filter(a => a.type === 'comment' && a.data.is_frank).length;
        const commentViewCount = sessionEvents.filter(e => extractCommentIdFromUrl(e.landed_url) !== null).length;
        const makiCommentCount = allActivity.filter(a => a.type === 'comment' && a.data.is_maki).length;
        const viewedCount = commentViewCount + makiCommentCount;

        // Format IP/connection label display
        const ipDisplay = sessionIP ?
            `<span class="text-xs px-2 py-1 bg-dark-border rounded">
                ${sessionIP}${connectionLabel ? ` • ${connectionLabel}` : ''}
            </span>` : '';

        header.innerHTML = `
            <div class="flex-1">
                <div class="flex items-center gap-2">
                    <span class="text-white font-medium">Session ${sessionNum}</span>
                    ${ipDisplay}
                </div>
                <div class="flex items-center gap-3 mt-1 text-xs text-dark-muted">
                    <span>${startTimeStr} - ${endTimeStr}</span>
                    <span>•</span>
                    <span>${durationMinutes} min</span>
                    <span>•</span>
                    <span>${sessionEvents.length} pages</span>
                    ${frankCommentCount > 0 ? `<span>•</span><span>💬 ${frankCommentCount} comment${frankCommentCount !== 1 ? 's' : ''}</span>` : ''}
                    ${viewedCount > 0 ? `<span>•</span><span title="Comments viewed + Maki comments">👁️ ${viewedCount} viewed</span>` : ''}
                    ${clickEventCount > 0 ? `<span>•</span><span title="${clickEventCount} click interaction${clickEventCount !== 1 ? 's' : ''}">🖱️ ${clickEventCount} click${clickEventCount !== 1 ? 's' : ''}</span>` : ''}
                </div>
            </div>
            <div class="flex items-center space-x-2">
                <span class="text-xs text-dark-muted max-w-[150px] truncate">${entryDomain}</span>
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
        const sessionEnd = endTime.getTime() + (60 * 60 * 1000);

        state.supabase
            .from('blog_posts')
            .select('post_id, title, url, published_at')
            .gte('published_at', new Date(sessionStart).toISOString())
            .lte('published_at', new Date(sessionEnd).toISOString())
            .then(({ data: blogPostsData }) => {
                const commentPromise = assignedCommentIds.size > 0
                    ? state.supabase
                        .from('blog_comments')
                        .select('comment_id, post_id, post_url, author_name, comment_text, comment_date, is_maki, is_frank')
                        .in('comment_id', Array.from(assignedCommentIds))
                    : Promise.resolve({ data: [] });

                commentPromise.then(({ data: blogCommentsData }) => {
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
                    if (blogPostsData) {
                        blogPostsData.forEach(post => {
                            allSessionEvents.push({
                                timestamp: new Date(post.published_at),
                                type: 'blog_post',
                                data: post
                            });
                        });
                    }

                    // Add blog comments
                    if (blogCommentsData) {
                        blogCommentsData.forEach(comment => {
                            allSessionEvents.push({
                                timestamp: new Date(comment.comment_date),
                                type: comment.is_maki ? 'maki_comment' : 'frank_comment',
                                data: comment
                            });
                        });
                    }

                    // Add click events
                    allActivity.forEach(activity => {
                        if (activity.type === 'click_event') {
                            allSessionEvents.push({
                                timestamp: activity.time,
                                type: 'click_event',
                                data: activity.data
                            });
                        }
                    });

                    // Sort by timestamp
                    allSessionEvents.sort((a, b) => a.timestamp - b.timestamp);

                    // Clear and re-render
                    eventsList.innerHTML = '';

                    allSessionEvents.forEach(item => {
                        const eventDiv = document.createElement('div');
                        const time = formatTimezone ? formatTimezone(item.timestamp, timezone, 'time') : item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                        if (item.type === 'page_visit') {
                            renderPageVisitEvent(eventDiv, item.data, time, allCommentsForPreview);
                        } else if (item.type === 'blog_post') {
                            renderBlogPostEvent(eventDiv, item.data, time);
                        } else if (item.type === 'maki_comment' || item.type === 'frank_comment') {
                            renderCommentEvent(eventDiv, item, time);
                        } else if (item.type === 'click_event') {
                            renderClickEvent(eventDiv, item.data, time);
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
        sessionEvents.forEach((event) => {
            const eventDiv = document.createElement('div');
            const time = formatTimezone ? formatTimezone(event.timestamp, timezone, 'time') : new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            renderPageVisitEvent(eventDiv, event, time, allCommentsForPreview);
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

    // Render confidence summary
    renderConfidenceSummary(comments, listContainer);
}

/**
 * Render a page visit event
 */
function renderPageVisitEvent(eventDiv, event, time, allCommentsForPreview) {
    const commentId = extractCommentIdFromUrl(event.landed_url);
    const targetComment = commentId ? allCommentsForPreview.find(c => c.comment_id === commentId) : null;

    let referralText = 'Direct';
    let referralClass = '';
    if (event.referral_url) {
        try {
            const url = new URL(event.referral_url);
            if (url.hostname.includes('franklisk.shubadub.com')) {
                referralText = url.pathname || '/';
            } else {
                referralText = url.hostname;
                referralClass = 'bg-brand-blue bg-opacity-10 border-l-2 border-brand-blue';
            }
        } catch (e) {
            referralText = event.referral_url;
        }
    }

    if (targetComment) {
        referralClass = 'bg-warning bg-opacity-10 border-l-2 border-warning';
    }

    let displayTitle = event.landed_title || event.landed_url;
    if (targetComment) {
        const postTitle = event.landed_title || 'Post';
        displayTitle = `${postTitle} → Comment #${commentId}`;
    }

    eventDiv.className = `flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors ${referralClass}`;

    let innerHTML = `
        <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
        <div class="flex-1 min-w-0">
            <div class="text-white truncate">${escapeHtml(displayTitle)}</div>
            <div class="text-dark-muted text-xs truncate">← ${escapeHtml(referralText)}</div>
    `;

    if (targetComment) {
        const authorBadgeColor = targetComment.is_frank ? 'brand-blue' :
                                 targetComment.is_maki ? 'brand-purple' : 'dark-muted';
        const authorLabel = targetComment.is_frank ? 'Frank' :
                           targetComment.is_maki ? 'Maki' : targetComment.author_name;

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
}

/**
 * Render a blog post event
 */
function renderBlogPostEvent(eventDiv, post, time) {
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
}

/**
 * Render a comment event (Frank or Maki)
 */
function renderCommentEvent(eventDiv, item, time) {
    const comment = item.data;
    const color = item.type === 'maki_comment' ? 'brand-purple' : 'brand-blue';
    const label = item.type === 'maki_comment' ? 'Maki' : 'Frank';
    const preview = comment.comment_text.substring(0, 60) + (comment.comment_text.length > 60 ? '...' : '');
    const confidence = comment.assignment_confidence || 'none';
    const confidenceBadge = getConfidenceBadge(confidence);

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

/**
 * Render a click event
 */
function renderClickEvent(eventDiv, clickEvent, time) {
    const eventType = clickEvent.element_text || clickEvent.element_type;
    const badgeColor = getEventBadgeColor(eventType);
    const displayName = getEventDisplayName(eventType);
    const eventData = parseEventData(clickEvent.element_url);

    eventDiv.className = `flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors bg-brand-green bg-opacity-10 border-l-2 border-brand-green`;

    let detailsHTML = '';
    if (eventData && eventData.quote_id) {
        const quoteText = getQuoteDisplay(eventData.quote_id, 60);
        detailsHTML = `<div class="text-dark-muted text-xs truncate" title="${escapeHtml(quoteText)}">${escapeHtml(quoteText)}</div>`;
    } else if (eventData && eventData.iframe_src) {
        detailsHTML = `<div class="text-dark-muted text-xs truncate">Iframe: ${escapeHtml(eventData.iframe_src)}</div>`;
    }

    eventDiv.innerHTML = `
        <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
        <div class="flex-1 min-w-0">
            <div class="flex items-center space-x-2">
                <span class="px-2 py-0.5 text-xs ${badgeColor} text-white rounded">
                    ${displayName}
                </span>
            </div>
            ${detailsHTML}
        </div>
    `;
}

/**
 * Render confidence summary for Frank comment assignments
 */
function renderConfidenceSummary(comments, listContainer) {
    const frankComments = comments.filter(c => c.is_frank === true);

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

    console.log('📊 Frank comment assignment confidence:', confidenceCounts);
    if (confidenceCounts.none > 0) {
        const unmatchedComments = frankComments.filter(c => c.assignment_confidence === 'none');
        console.warn(`⚠️ ${confidenceCounts.none} Frank comment(s) with no session match:`, unmatchedComments);
    } else {
        console.log('✅ All Frank comments assigned to sessions');
    }
}

// Navigation function placeholder - will be injected from parent
function navigateToBlogPost(postId, commentId) {
    // This will be replaced by the actual function when needed
    console.log('Navigate to blog post:', postId, commentId);
}
