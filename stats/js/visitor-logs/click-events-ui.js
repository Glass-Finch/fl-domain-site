// Click Events UI Module
// Handles rendering of session-based, quote metrics, iframe activity, and redirect log views

import {
    groupEventsBySession,
    analyzeQuoteInteractions,
    getQuoteMetrics,
    analyzeIframeInteractions,
    getIframeStats,
    getEventBadgeColor,
    getEventDisplayName,
    parseEventData,
    getQuoteDisplay,
    getQuote
} from './click-events-analysis.js';
import { formatTimezone } from './blog-content.js';
import { DOMUtils } from '../../../shared/utils.js';
import { loadIframeRedirects, renderRedirectTable } from '../iframe-redirects.js';

const escapeHtml = DOMUtils.escapeHtml;

// Current view state
let currentView = 'aggregated';
let allEvents = [];

// Display counts for progressive loading
let sessionsDisplayCount = 20;
let iframeDisplayCount = 20;

/**
 * Initialize click events with data
 * @param {Array} events - All click events
 */
export function initializeClickEventsData(events) {
    allEvents = events;
}

/**
 * Switch between interaction views
 * @param {string} view - View name: 'aggregated', 'sessions', 'quotes', 'iframe', 'redirects'
 */
export function switchView(view) {
    currentView = view;

    // Reset display counts when switching views
    sessionsDisplayCount = 20;
    iframeDisplayCount = 20;

    // Hide all views
    document.querySelectorAll('.interactions-view').forEach(el => {
        el.classList.add('hidden');
    });

    // Update button states
    const buttons = {
        'aggregated': document.getElementById('view-aggregated-btn'),
        'sessions': document.getElementById('view-sessions-btn'),
        'quotes': document.getElementById('view-quotes-btn'),
        'iframe': document.getElementById('view-iframe-btn'),
        'redirects': document.getElementById('view-redirects-btn')
    };

    Object.entries(buttons).forEach(([viewName, button]) => {
        if (button) {
            if (viewName === view) {
                button.className = 'px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-brand-purple text-white';
            } else {
                button.className = 'px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-dark-elevated text-dark-text hover:bg-dark-border';
            }
        }
    });

    // Show selected view
    const viewElement = document.getElementById(`${view}-view`);
    if (viewElement) {
        viewElement.classList.remove('hidden');
    }

    // Render content for the selected view
    switch (view) {
        case 'sessions':
            renderSessionsView();
            break;
        case 'quotes':
            renderQuotesView();
            break;
        case 'iframe':
            renderIframeView();
            break;
        case 'redirects':
            renderRedirectsView();
            break;
        // 'aggregated' is handled by existing table code
    }
}

/**
 * Render redirects view - shows where each device was redirected to
 */
async function renderRedirectsView() {
    const container = document.getElementById('redirectsViewContainer');
    if (!container) {
        console.error('Redirects view container not found');
        return;
    }

    // Show loading state
    container.innerHTML = '<div class="text-center py-8 text-dark-muted">Loading redirect data...</div>';

    try {
        const redirects = await loadIframeRedirects();
        renderRedirectTable('redirectsViewContainer', redirects);
    } catch (error) {
        console.error('Error loading redirects:', error);
        container.innerHTML = '<div class="text-center py-8 text-red-400">Error loading redirect data</div>';
    }
}

/**
 * Render session-based view with expandable event timeline
 */
function renderSessionsView() {
    const container = document.getElementById('sessionsViewContainer');
    if (!container) return;

    const sessionGroups = groupEventsBySession(allEvents);
    const allSessions = Object.entries(sessionGroups)
        .map(([sessionId, events]) => ({
            sessionId,
            events,
            eventCount: events.length,
            firstEvent: events[0],
            lastEvent: events[events.length - 1]
        }))
        .sort((a, b) => new Date(b.firstEvent.timestamp) - new Date(a.firstEvent.timestamp));

    if (allSessions.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8 text-dark-muted">
                No session data found
            </div>
        `;
        return;
    }

    // Get sessions to display based on current count
    const sessionsToShow = allSessions.slice(0, sessionsDisplayCount);
    const remaining = allSessions.length - sessionsDisplayCount;
    const hasMore = remaining > 0;

    let html = sessionsToShow.map(session => {
        // Format session date and time range
        const firstTimestamp = session.firstEvent.timestamp;
        const lastTimestamp = session.lastEvent.timestamp;

        // Get date (use CT for date)
        const sessionDate = formatTimezone(firstTimestamp, 'CT', 'date');

        // Get time ranges for both CT and PT
        const startTimeCT = formatTimezone(firstTimestamp, 'CT', 'time');
        const endTimeCT = formatTimezone(lastTimestamp, 'CT', 'time');
        const startTimePT = formatTimezone(firstTimestamp, 'PT', 'time');
        const endTimePT = formatTimezone(lastTimestamp, 'PT', 'time');

        const sessionTitle = `${sessionDate} from ${startTimeCT}-${endTimeCT} CT (${startTimePT}-${endTimePT} PT)`;

        return `
        <div class="bg-dark-elevated border border-dark-border rounded-lg p-4">
            <!-- Session Header -->
            <div class="mb-3">
                <div class="font-medium text-white mb-1">
                    ${sessionTitle}
                </div>
                <div class="text-xs text-dark-muted">
                    ${session.eventCount} event${session.eventCount !== 1 ? 's' : ''}
                </div>
            </div>

            <!-- Session Events (Always Visible) -->
            <div class="space-y-2">
                ${session.events.map((event, idx) => {
                    const eventData = parseEventData(event.element_url);
                    const eventType = event.element_text || event.element_type;
                    const badgeColor = getEventBadgeColor(eventType);
                    const displayName = getEventDisplayName(eventType);

                    return `
                        <div class="flex items-start gap-3 p-2 rounded hover:bg-dark-surface">
                            <div class="flex-shrink-0 w-6 h-6 rounded-full ${badgeColor} bg-opacity-20 flex items-center justify-center">
                                <span class="text-xs font-bold text-white">${idx + 1}</span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2 mb-1">
                                    <span class="px-2 py-0.5 text-xs ${badgeColor} text-white rounded">
                                        ${displayName}
                                    </span>
                                    <span class="text-xs text-dark-muted">
                                        ${formatTimezone(event.timestamp, 'CT', 'time')}
                                    </span>
                                </div>
                                ${eventData && eventData.quote_id ? `
                                    <div class="text-xs text-dark-text" title="${escapeHtml(getQuote(eventData.quote_id)?.text || '')}">
                                        ${escapeHtml(getQuoteDisplay(eventData.quote_id, 50))}
                                    </div>
                                ` : ''}
                                ${eventData && eventData.iframe_src ? `
                                    <div class="text-xs text-dark-text truncate">
                                        Iframe: ${escapeHtml(eventData.iframe_src)}
                                    </div>
                                ` : ''}
                                ${eventData && eventData.post_title ? `
                                    <div class="text-xs text-dark-text truncate">
                                        "${escapeHtml(eventData.post_title)}"
                                    </div>
                                ` : ''}
                                ${eventData && eventData.from_mode ? `
                                    <div class="text-xs text-dark-text">
                                        ${eventData.from_mode === 'maqqi' ? 'Maqqi' : 'Maki'} → ${eventData.to_mode === 'maqqi' ? 'Maqqi' : 'Maki'} Mode
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
        `;
    }).join('');

    // Add Load More button if there are more sessions
    if (hasMore) {
        html += `
            <div class="text-center py-4">
                <button onclick="loadMoreSessions()"
                        class="px-6 py-3 bg-brand-purple hover:bg-opacity-80 text-white rounded-lg transition-colors font-medium">
                    Load More (${remaining} remaining)
                </button>
            </div>
        `;
    } else if (allSessions.length > 20) {
        html += `
            <div class="text-center py-4 text-dark-muted text-sm">
                All ${allSessions.length} sessions loaded
            </div>
        `;
    }

    container.innerHTML = html;
}

/**
 * Render quote metrics view
 */
function renderQuotesView() {
    const container = document.getElementById('quotesViewContainer');
    if (!container) return;

    const interactions = analyzeQuoteInteractions(allEvents);
    const metrics = getQuoteMetrics(interactions);

    if (metrics.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8 text-dark-muted">
                No quote interaction data found
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="overflow-x-auto">
            <table class="w-full">
                <thead class="analytics-table-header">
                    <tr>
                        <th class="analytics-table-th text-left" style="min-width: 250px;">Quote</th>
                        <th class="analytics-table-th text-center">Type</th>
                        <th class="analytics-table-th text-center">Opens</th>
                        <th class="analytics-table-th text-center">Closed</th>
                        <th class="analytics-table-th text-center">Close Rate</th>
                        <th class="analytics-table-th text-center">Avg Duration</th>
                        <th class="analytics-table-th text-center">Sessions</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-dark-border">
                    ${metrics.map(quote => {
                        const fullQuote = getQuote(quote.quoteId);
                        const fullText = fullQuote?.text || '';
                        return `
                        <tr class="hover:bg-dark-elevated transition-colors">
                            <td class="px-4 py-3 text-sm text-dark-text" title="${escapeHtml(fullText)}">
                                <div class="truncate max-w-xs">
                                    ${escapeHtml(getQuoteDisplay(quote.quoteId, 80))}
                                </div>
                            </td>
                            <td class="px-4 py-3 text-center">
                                <span class="px-2 py-1 text-xs ${quote.quoteType === 'notification' ? 'bg-brand-orange' : 'bg-brand-purple'} bg-opacity-20 ${quote.quoteType === 'notification' ? 'text-brand-orange' : 'text-brand-purple'} rounded capitalize">
                                    ${quote.quoteType || 'quote'}
                                </span>
                            </td>
                            <td class="px-4 py-3 text-sm text-center font-bold text-brand-pink">
                                ${quote.openCount}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-dark-text">
                                ${quote.closedCount}
                            </td>
                            <td class="px-4 py-3 text-sm text-center ${quote.closeRate >= 80 ? 'text-brand-green' : quote.closeRate >= 50 ? 'text-brand-yellow' : 'text-brand-orange'}">
                                ${quote.closeRate}%
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-dark-text">
                                ${quote.avgDurationDisplay}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-dark-text">
                                ${quote.sessions}
                            </td>
                        </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

/**
 * Render iframe activity view
 */
function renderIframeView() {
    const statsContainer = document.getElementById('iframeStatsCards');
    const detailsContainer = document.getElementById('iframeViewContainer');
    if (!statsContainer || !detailsContainer) return;

    const sessionAnalysis = analyzeIframeInteractions(allEvents);
    const stats = getIframeStats(sessionAnalysis);

    // Render stats cards
    statsContainer.innerHTML = `
        <div class="bg-dark-elevated border border-dark-border rounded-lg p-4">
            <p class="text-dark-muted text-xs mb-1">Total Interactions</p>
            <p class="text-2xl font-bold text-brand-green">${stats.totalInteractions}</p>
        </div>
        <div class="bg-dark-elevated border border-dark-border rounded-lg p-4">
            <p class="text-dark-muted text-xs mb-1">Active Sessions</p>
            <p class="text-2xl font-bold text-brand-blue">${stats.totalSessions}</p>
        </div>
        <div class="bg-dark-elevated border border-dark-border rounded-lg p-4">
            <p class="text-dark-muted text-xs mb-1">Avg per Session</p>
            <p class="text-2xl font-bold text-brand-purple">${stats.avgInteractionsPerSession}</p>
        </div>
        <div class="bg-dark-elevated border border-dark-border rounded-lg p-4">
            <p class="text-dark-muted text-xs mb-1">Avg Interval</p>
            <p class="text-2xl font-bold text-brand-orange">${stats.avgIntervalDisplay}</p>
        </div>
    `;

    // Render session details
    if (sessionAnalysis.length === 0) {
        detailsContainer.innerHTML = `
            <div class="text-center py-8 text-dark-muted">
                No iframe interaction data found
            </div>
        `;
        return;
    }

    // Get sessions to display based on current count
    const sessionsToShow = sessionAnalysis.slice(0, iframeDisplayCount);
    const remaining = sessionAnalysis.length - iframeDisplayCount;
    const hasMore = remaining > 0;

    let html = `
        <div class="overflow-x-auto">
            <table class="w-full">
                <thead class="analytics-table-header">
                    <tr>
                        <th class="analytics-table-th text-left">Session ID</th>
                        <th class="analytics-table-th text-center">Interactions</th>
                        <th class="analytics-table-th text-center">First Interaction</th>
                        <th class="analytics-table-th text-center">Last Interaction</th>
                        <th class="analytics-table-th text-center">Avg Interval</th>
                        <th class="analytics-table-th text-center">Min/Max</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-dark-border">
                    ${sessionsToShow.map(session => `
                        <tr class="hover:bg-dark-elevated transition-colors">
                            <td class="px-4 py-3 text-sm font-mono text-brand-blue">
                                ${session.sessionId.substring(0, 20)}...
                            </td>
                            <td class="px-4 py-3 text-sm text-center font-bold text-brand-pink">
                                ${session.interactionCount}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-dark-text">
                                ${formatTimezone(session.firstInteraction, 'CT', 'time')}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-dark-text">
                                ${formatTimezone(session.lastInteraction, 'CT', 'time')}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-brand-green">
                                ${session.avgIntervalDisplay}
                            </td>
                            <td class="px-4 py-3 text-sm text-center text-dark-muted">
                                ${session.minInterval !== null ? `${session.minInterval}s / ${session.maxInterval}s` : 'N/A'}
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;

    // Add Load More button if there are more sessions
    if (hasMore) {
        html += `
            <div class="text-center py-4">
                <button onclick="loadMoreIframes()"
                        class="px-6 py-3 bg-brand-purple hover:bg-opacity-80 text-white rounded-lg transition-colors font-medium">
                    Load More (${remaining} remaining)
                </button>
            </div>
        `;
    } else if (sessionAnalysis.length > 20) {
        html += `
            <div class="text-center py-4 text-dark-muted text-sm">
                All ${sessionAnalysis.length} sessions loaded
            </div>
        `;
    }

    detailsContainer.innerHTML = html;
}

/**
 * Load more sessions in session view
 */
window.loadMoreSessions = function() {
    sessionsDisplayCount += 20;
    renderSessionsView();
};

/**
 * Load more iframe sessions in iframe view
 */
window.loadMoreIframes = function() {
    iframeDisplayCount += 20;
    renderIframeView();
};

/**
 * Global function to switch interaction views
 * @param {string} view - View name
 */
window.switchInteractionsView = function(view) {
    switchView(view);
};
