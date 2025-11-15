// CSV Export Module
// Exports all snapshot data to CSV including visitor logs, sessions, blog posts, and comments

import supabaseConfig from '../../../js/supabase-config.js';

/**
 * Extract comment ID from URL hash
 * (Copied from session-ui.js to avoid circular dependencies)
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
 * Escape CSV value (handle quotes, commas, newlines)
 * @param {string|number} value - Value to escape
 * @returns {string} Escaped value
 */
function escapeCSV(value) {
    if (value === null || value === undefined) return '';

    const str = String(value);

    // If contains quote, comma, or newline, wrap in quotes and escape internal quotes
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
        return '"' + str.replace(/"/g, '""') + '"';
    }

    return str;
}

/**
 * Export current snapshot to CSV with all combined data
 * @param {object} state - Module state
 * @param {function} formatTimezone - Timezone formatting function
 */
export async function exportSnapshotToCSV(state, formatTimezone) {
    if (!state.currentSnapshotId || !state.currentSnapshot) {
        alert('No snapshot selected');
        return;
    }

    try {
        console.log('Starting CSV export for snapshot:', state.currentSnapshotId);

        // Get Supabase client
        const supabase = await supabaseConfig.getClient();

        // Use cached events if available, otherwise fetch
        let events = state.currentEvents;
        if (!events) {
            const { data, error } = await supabase
                .from('visitor_log_events')
                .select('*')
                .eq('snapshot_id', state.currentSnapshotId)
                .order('timestamp', { ascending: true });

            if (error) throw error;
            events = data;
        }

        // Fetch blog posts WITH content
        const { data: blogPosts, error: postsError } = await supabase
            .from('blog_posts')
            .select('*')
            .order('published_at', { ascending: true });

        if (postsError) throw postsError;

        // Fetch ALL comments (Frank + Maki)
        const { data: allComments, error: commentsError } = await supabase
            .from('blog_comments')
            .select('*')
            .or('is_frank.eq.true,is_maki.eq.true')
            .order('comment_date', { ascending: true });

        if (commentsError) throw commentsError;

        // Fetch click events with IP addresses (join with visitor_sessions)
        // Filter by date range matching the snapshot
        const snapshotStartDate = state.currentSnapshot.date_range_start;
        const snapshotEndDate = state.currentSnapshot.date_range_end;

        const { data: clickEventsData, error: clicksError } = await supabase
            .from('click_events')
            .select(`
                *,
                visitor_sessions!inner(ip_address)
            `)
            .gte('timestamp', snapshotStartDate)
            .lte('timestamp', snapshotEndDate)
            .order('timestamp', { ascending: true });

        if (clicksError) throw clicksError;

        // Flatten the click events data
        const clickEvents = clickEventsData ? clickEventsData.map(ce => ({
            ...ce,
            ip_address: ce.visitor_sessions?.ip_address
        })) : [];

        console.log(`Loaded ${events.length} events, ${blogPosts.length} posts, ${allComments.length} comments, ${clickEvents.length} click events`);

        // Build session metadata (start/end/duration for each session)
        const sessionMetadata = {};
        const sessionsByNumber = {};

        events.forEach(event => {
            const sessionNum = event.session_number;
            if (!sessionsByNumber[sessionNum]) {
                sessionsByNumber[sessionNum] = [];
            }
            sessionsByNumber[sessionNum].push(event);
        });

        Object.entries(sessionsByNumber).forEach(([sessionNum, sessionEvents]) => {
            const firstEvent = sessionEvents[0];
            const lastEvent = sessionEvents[sessionEvents.length - 1];

            const startTime = new Date(firstEvent.timestamp);
            const endTime = new Date(lastEvent.timestamp);

            // Check if session has Frank comments that extend end time
            const frankComments = allComments.filter(c =>
                c.is_frank && c.session_number === parseInt(sessionNum)
            );

            let finalEndTime = endTime;
            if (frankComments.length > 0) {
                frankComments.forEach(comment => {
                    const commentTime = new Date(comment.comment_date);
                    const gapMinutes = (commentTime - endTime) / (1000 * 60);
                    // Extend session end if comment within 60 min
                    if (gapMinutes >= 0 && gapMinutes <= 60 && commentTime > finalEndTime) {
                        finalEndTime = commentTime;
                    }
                });
            }

            // Apply content-based extension (+60 min buffer for click events)
            const extendedEndTime = new Date(finalEndTime.getTime() + (60 * 60 * 1000));

            const durationMinutes = Math.max(1, Math.round((finalEndTime - startTime) / (1000 * 60)));

            sessionMetadata[sessionNum] = {
                start: startTime,
                end: finalEndTime,
                endWithBuffer: extendedEndTime, // For matching click events
                duration: durationMinutes,
                startFormatted: formatTimezone ? formatTimezone(startTime, state.selectedTimezone, 'datetime') : startTime.toLocaleString(),
                endFormatted: formatTimezone ? formatTimezone(finalEndTime, state.selectedTimezone, 'datetime') : finalEndTime.toLocaleString(),
                ipAddress: null,
                connectionLabel: null,
                matchedClicks: [] // Track clicks matched to this session
            };
        });

        // Match click events to sessions BEFORE building events array
        // This allows us to update session metadata with click timing
        const assignedClickEvents = new Set();
        const sortedSessionNumbers = Object.keys(sessionMetadata).sort((a, b) => Number(a) - Number(b));

        clickEvents.forEach(clickEvent => {
            const clickTime = new Date(clickEvent.timestamp);
            const clickKey = `${clickEvent.session_id}-${clickEvent.timestamp}`;

            if (assignedClickEvents.has(clickKey)) return;

            // Find matching session
            let matchedSessionNum = null;
            for (const sessionNum of sortedSessionNumbers) {
                const session = sessionMetadata[sessionNum];
                if (clickTime >= session.start && clickTime <= session.endWithBuffer) {
                    matchedSessionNum = sessionNum;
                    break;
                }
            }

            if (matchedSessionNum) {
                // Store matched click with session
                sessionMetadata[matchedSessionNum].matchedClicks.push({
                    ...clickEvent,
                    clickTime: clickTime
                });
                assignedClickEvents.add(clickKey);
            }
        });

        // Query visitor_sessions for connection labels
        const allMatchedIPs = new Set();
        Object.values(sessionMetadata).forEach(session => {
            session.matchedClicks.forEach(click => {
                if (click.ip_address) allMatchedIPs.add(click.ip_address);
            });
        });

        let ipConnectionLabels = {};
        if (allMatchedIPs.size > 0) {
            const { data: ipData, error: ipError } = await supabase
                .from('visitor_sessions')
                .select('ip_address, connection_label')
                .in('ip_address', Array.from(allMatchedIPs));

            if (!ipError && ipData) {
                // Build map: IP → connection_label (use most recent label)
                ipData.forEach(row => {
                    if (row.ip_address && row.connection_label) {
                        ipConnectionLabels[row.ip_address] = row.connection_label;
                    }
                });
            }
        }

        // Update session metadata with IPs, labels, and extended end times
        Object.entries(sessionMetadata).forEach(([sessionNum, session]) => {
            if (session.matchedClicks.length > 0) {
                // Get IP from first click (could also use most common)
                const firstClick = session.matchedClicks[0];
                session.ipAddress = firstClick.ip_address;
                session.connectionLabel = ipConnectionLabels[firstClick.ip_address] || null;

                // Check if any click extends session end time
                const lastClickTime = session.matchedClicks[session.matchedClicks.length - 1].clickTime;
                if (lastClickTime > session.end) {
                    session.end = lastClickTime;
                    session.duration = Math.max(1, Math.round((session.end - session.start) / (1000 * 60)));
                    session.endFormatted = formatTimezone
                        ? formatTimezone(session.end, state.selectedTimezone, 'datetime')
                        : session.end.toLocaleString();
                }
            }
        });

        // Build unified events array
        const allEvents = [];

        // Add page visit events with comment viewing detection
        events.forEach(event => {
            const commentId = extractCommentIdFromUrl(event.landed_url);
            const viewedComment = commentId ? allComments.find(c => c.comment_id === commentId) : null;

            const session = sessionMetadata[event.session_number];

            allEvents.push({
                timestamp: new Date(event.timestamp),
                type: 'page_visit',
                sessionNumber: event.session_number,
                title: event.landed_title || '',
                url: event.landed_url || '',
                referral: event.referral_url || '',
                postContent: '',
                commentText: '',
                commentAuthorName: '',
                commentPerson: '',
                viewedCommentId: viewedComment ? commentId : '',
                viewedCommentAuthor: viewedComment ? viewedComment.author_name : '',
                viewedCommentText: viewedComment ? viewedComment.comment_text : '',
                sessionStart: session ? session.startFormatted : '',
                sessionEnd: session ? session.endFormatted : '',
                sessionDuration: session ? session.duration : '',
                assignmentConfidence: '',
                ipAddress: session ? session.ipAddress : '',
                connectionLabel: session ? session.connectionLabel : ''
            });
        });

        // Add blog posts
        blogPosts.forEach(post => {
            allEvents.push({
                timestamp: new Date(post.published_at),
                type: 'blog_post',
                sessionNumber: '', // Blog posts don't belong to sessions
                title: post.title || '',
                url: post.url || '',
                referral: '',
                postContent: post.content || '',
                commentText: '',
                commentAuthorName: post.author || '',
                commentPerson: '',
                viewedCommentId: '',
                viewedCommentAuthor: '',
                viewedCommentText: '',
                sessionStart: '',
                sessionEnd: '',
                sessionDuration: '',
                assignmentConfidence: '',
                ipAddress: '',
                connectionLabel: ''
            });
        });

        // Add Frank comments (with session assignment)
        const frankComments = allComments.filter(c => c.is_frank);
        frankComments.forEach(comment => {
            const session = comment.session_number ? sessionMetadata[comment.session_number] : null;

            allEvents.push({
                timestamp: new Date(comment.comment_date),
                type: 'frank_comment',
                sessionNumber: comment.session_number || '', // Include Frank's session
                title: `Comment on: ${comment.post_url}`,
                url: comment.post_url || '',
                referral: '',
                postContent: '',
                commentText: comment.comment_text || '',
                commentAuthorName: comment.author_name || '',
                commentPerson: 'Frank',
                viewedCommentId: '',
                viewedCommentAuthor: '',
                viewedCommentText: '',
                sessionStart: session ? session.startFormatted : '',
                sessionEnd: session ? session.endFormatted : '',
                sessionDuration: session ? session.duration : '',
                assignmentConfidence: comment.assignment_confidence || '',
                ipAddress: session ? session.ipAddress : '',
                connectionLabel: session ? session.connectionLabel : ''
            });
        });

        // Add Maki comments (NO session assignment - not Frank's sessions)
        const makiComments = allComments.filter(c => c.is_maki);
        makiComments.forEach(comment => {
            allEvents.push({
                timestamp: new Date(comment.comment_date),
                type: 'maki_comment',
                sessionNumber: '', // Maki comments don't belong to Frank's sessions
                title: `Comment on: ${comment.post_url}`,
                url: comment.post_url || '',
                referral: '',
                postContent: '',
                commentText: comment.comment_text || '',
                commentAuthorName: comment.author_name || '',
                commentPerson: 'Maki',
                viewedCommentId: '',
                viewedCommentAuthor: '',
                viewedCommentText: '',
                sessionStart: '', // No session metadata for Maki
                sessionEnd: '',
                sessionDuration: '',
                assignmentConfidence: '',
                ipAddress: '',
                connectionLabel: ''
            });
        });

        // Add click events from matched clicks stored in sessionMetadata
        Object.entries(sessionMetadata).forEach(([sessionNum, session]) => {
            session.matchedClicks.forEach(clickEvent => {
                const elementDisplay = clickEvent.element_text || clickEvent.element_type || 'Unknown';

                allEvents.push({
                    timestamp: clickEvent.clickTime,
                    type: 'click_event',
                    sessionNumber: sessionNum,
                    title: `Click: ${elementDisplay}`,
                    url: clickEvent.element_url || '',
                    referral: clickEvent.ip_address || '',
                    postContent: '',
                    commentText: clickEvent.element_type || '',
                    commentAuthorName: clickEvent.element_text || '',
                    commentPerson: '',
                    viewedCommentId: '',
                    viewedCommentAuthor: '',
                    viewedCommentText: '',
                    sessionStart: session.startFormatted,
                    sessionEnd: session.endFormatted,
                    sessionDuration: session.duration,
                    assignmentConfidence: '',
                    ipAddress: session.ipAddress || '',
                    connectionLabel: session.connectionLabel || ''
                });
            });
        });

        // Sort by timestamp
        allEvents.sort((a, b) => a.timestamp - b.timestamp);

        console.log(`Built ${allEvents.length} total events for export`);

        // Generate CSV
        const headers = [
            'Timestamp',
            'Type',
            'Session_Number',
            'Title',
            'URL',
            'Referral',
            'Post_Content',
            'Comment_Text',
            'Comment_Author_Name',
            'Comment_Person',
            'Viewed_Comment_ID',
            'Viewed_Comment_Author',
            'Viewed_Comment_Text',
            'Session_Start',
            'Session_End',
            'Session_Duration_Min',
            'Assignment_Confidence',
            'IP_Address',
            'Connection_Label'
        ];

        let csvContent = headers.join(',') + '\n';

        allEvents.forEach(event => {
            const timestamp = formatTimezone
                ? formatTimezone(event.timestamp, state.selectedTimezone, 'datetime')
                : event.timestamp.toLocaleString();

            const row = [
                escapeCSV(timestamp),
                escapeCSV(event.type),
                escapeCSV(event.sessionNumber),
                escapeCSV(event.title),
                escapeCSV(event.url),
                escapeCSV(event.referral),
                escapeCSV(event.postContent),
                escapeCSV(event.commentText),
                escapeCSV(event.commentAuthorName),
                escapeCSV(event.commentPerson),
                escapeCSV(event.viewedCommentId),
                escapeCSV(event.viewedCommentAuthor),
                escapeCSV(event.viewedCommentText),
                escapeCSV(event.sessionStart),
                escapeCSV(event.sessionEnd),
                escapeCSV(event.sessionDuration),
                escapeCSV(event.assignmentConfidence),
                escapeCSV(event.ipAddress),
                escapeCSV(event.connectionLabel)
            ];

            csvContent += row.join(',') + '\n';
        });

        // Create download
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);

        // Generate filename
        const snapshotName = state.currentSnapshot.snapshot_name || state.currentSnapshot.file_name || 'snapshot';
        const date = new Date().toISOString().split('T')[0];
        const timezone = state.selectedTimezone || 'CT';
        const filename = `frank-activity-${snapshotName}-${date}-${timezone}.csv`;

        // Trigger download
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        console.log(`✅ CSV export complete: ${filename}`);
        console.log(`Exported ${allEvents.length} events`);

    } catch (error) {
        console.error('Error exporting CSV:', error);
        alert('Error exporting CSV: ' + error.message);
    }
}
