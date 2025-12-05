// Events Table Module
// Handles the events table rendering with sorting, filtering, and pagination

import { getValidFilteredIPs } from '../../utils.js';
import {
    escapeHtml,
    getEventTypeBadge,
    getDeviceLabelBadge
} from './session-helpers.js';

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
            deviceLabel: event.device_label || null,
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

    // Add click events with proper IP filtering
    try {
        const snapshotStartDate = state.currentSnapshot?.date_range_start;
        const snapshotEndDate = state.currentSnapshot?.date_range_end;

        if (snapshotStartDate && snapshotEndDate) {
            let clickSessionQuery = state.supabase
                .from('visitor_sessions')
                .select('session_id, ip_address, connection_label')
                .gte('session_start', snapshotStartDate)
                .lte('session_start', snapshotEndDate);

            const validFilteredIPs = getValidFilteredIPs();
            if (validFilteredIPs.length > 0) {
                clickSessionQuery = clickSessionQuery.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
            }

            const { data: visitorSessions, error: sessionsError } = await clickSessionQuery;

            if (!sessionsError && visitorSessions && visitorSessions.length > 0) {
                const sessionIds = visitorSessions.map(s => s.session_id);

                const sessionIPMap = {};
                visitorSessions.forEach(vs => {
                    sessionIPMap[vs.session_id] = {
                        ip: vs.ip_address,
                        label: vs.connection_label
                    };
                });

                const { data: clickEvents, error: eventsError } = await state.supabase
                    .from('click_events')
                    .select('session_id, element_type, element_text, element_url, timestamp')
                    .in('session_id', sessionIds)
                    .gte('timestamp', snapshotStartDate)
                    .lte('timestamp', snapshotEndDate)
                    .order('timestamp', { ascending: false });

                if (!eventsError && clickEvents) {
                    clickEvents.forEach(clickEvent => {
                        const eventType = clickEvent.element_text || clickEvent.element_type || 'Click';
                        const sessionInfo = sessionIPMap[clickEvent.session_id] || {};

                        allEvents.push({
                            timestamp: new Date(clickEvent.timestamp),
                            type: 'click_event',
                            title: eventType,
                            url: clickEvent.element_url || '-',
                            session: '-',
                            ipAddress: sessionInfo.ip || '',
                            connectionLabel: sessionInfo.label || '',
                            data: clickEvent
                        });
                    });
                }
            }
        }
    } catch (err) {
        console.error('Error loading click events for events table:', err);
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

            if (event.type === 'blog_post') rowClass += ' bg-success bg-opacity-5';
            if (event.type === 'maki_comment') rowClass += ' bg-brand-purple bg-opacity-5';
            if (event.type === 'frank_comment') rowClass += ' bg-brand-blue bg-opacity-5';
            if (event.type === 'click_event') rowClass += ' bg-brand-green bg-opacity-5';

            row.className = rowClass;

            const timestamp = formatTimezone ? formatTimezone(event.timestamp, timezone, 'datetime') : event.timestamp.toLocaleString();
            const eventTypeBadge = getEventTypeBadge(event.type);

            // For click events, show IP/label instead of referral
            let referralDisplay;
            if (event.type === 'click_event' && event.ipAddress) {
                referralDisplay = event.connectionLabel
                    ? `${event.ipAddress} (${event.connectionLabel})`
                    : event.ipAddress;
            } else {
                if (event.referral) {
                    try {
                        referralDisplay = new URL(event.referral).hostname;
                    } catch (e) {
                        referralDisplay = event.referral;
                    }
                } else {
                    referralDisplay = '-';
                }
            }

            const title = event.title || 'Untitled';
            const url = event.url || '-';

            // Make title clickable if it's a blog event
            let titleHtml = escapeHtml(title);
            if (event.type !== 'page_visit' && event.postId) {
                titleHtml = `<a href="#" class="blog-event-link text-brand-blue hover:underline" data-post-id="${event.postId}" data-comment-id="${event.commentId || ''}">${escapeHtml(title)}</a>`;
            }

            // Device label badge (only for page visits)
            const deviceLabelHtml = event.type === 'page_visit' ? getDeviceLabelBadge(event.deviceLabel) : '-';

            row.innerHTML = `
                <td class="px-4 py-3 text-sm">${escapeHtml(timestamp)}</td>
                <td class="px-4 py-3 text-sm">${eventTypeBadge}</td>
                <td class="px-4 py-3 text-sm truncate max-w-xs">${titleHtml}</td>
                <td class="px-4 py-3 text-sm truncate max-w-xs">${escapeHtml(url)}</td>
                <td class="px-4 py-3 text-sm truncate">${escapeHtml(referralDisplay)}</td>
                <td class="px-4 py-3 text-sm text-center">${event.session}</td>
                <td class="px-4 py-3 text-sm text-center">${deviceLabelHtml}</td>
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
        if (columnMap[index] && columnMap[index] !== 'referral') {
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
