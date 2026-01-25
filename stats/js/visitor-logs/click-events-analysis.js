// Click Events Analysis Module
// Processes click event data for session-based views, quote metrics, and iframe analysis

// Quote lookup cache
let quotesMap = {};
let quotesLoaded = false;

/**
 * Fetch all quotes from database and build lookup map
 * @param {Object} supabase - Supabase client
 * @returns {Promise<Object>} - Map of quote_id -> quote object
 */
export async function fetchQuotes(supabase) {
    if (quotesLoaded) {
        return quotesMap;
    }

    try {
        const { data: quotes, error } = await supabase
            .from('quotes')
            .select('id, text, author, type, active');

        if (error) {
            console.error('Error fetching quotes:', error);
            return {};
        }

        // Build lookup map
        quotesMap = {};
        quotes?.forEach(quote => {
            quotesMap[quote.id] = quote;
        });

        quotesLoaded = true;
        console.log(`Loaded ${Object.keys(quotesMap).length} quotes for lookup`);

        return quotesMap;
    } catch (error) {
        console.error('Error fetching quotes:', error);
        return {};
    }
}

/**
 * Get displayable quote text with author
 * @param {string} quoteId - Quote UUID
 * @param {number} maxLength - Max length for quote text (default 60)
 * @returns {string} - Formatted quote display
 */
export function getQuoteDisplay(quoteId, maxLength = 60) {
    if (!quoteId) {
        return 'Unknown Quote';
    }

    const quote = quotesMap[quoteId];

    if (!quote) {
        // Quote not found (deleted or not loaded)
        return `Quote ${quoteId.substring(0, 8)}... (deleted)`;
    }

    let display = '';

    // Truncate quote text
    if (quote.text) {
        const truncated = quote.text.length > maxLength
            ? quote.text.substring(0, maxLength) + '...'
            : quote.text;
        display = `"${truncated}"`;
    } else {
        display = '[No text]';
    }

    // Add author if available
    if (quote.author) {
        display += ` (by ${quote.author})`;
    }

    return display;
}

/**
 * Get full quote object from cache
 * @param {string} quoteId - Quote UUID
 * @returns {Object|null} - Quote object or null if not found
 */
export function getQuote(quoteId) {
    return quotesMap[quoteId] || null;
}

/**
 * Group click events by session
 * @param {Array} events - Array of click event objects
 * @returns {Object} - Object with session_id as keys, arrays of events as values
 */
export function groupEventsBySession(events) {
    const sessionGroups = {};

    events.forEach(event => {
        const sessionId = event.session_id;
        if (!sessionId) {return;}

        if (!sessionGroups[sessionId]) {
            sessionGroups[sessionId] = [];
        }

        sessionGroups[sessionId].push(event);
    });

    // Sort events within each session by timestamp
    Object.keys(sessionGroups).forEach(sessionId => {
        sessionGroups[sessionId].sort((a, b) =>
            new Date(a.timestamp) - new Date(b.timestamp)
        );
    });

    return sessionGroups;
}

/**
 * Parse JSON data from element_url field
 * @param {string} elementUrl - JSON string from element_url field
 * @returns {Object|null} - Parsed object or null if invalid
 */
export function parseEventData(elementUrl) {
    if (!elementUrl) {return null;}

    try {
        return JSON.parse(elementUrl);
    } catch {
        return null;
    }
}

/**
 * Find quote modal open/close pairs and calculate durations
 * @param {Array} events - Array of click event objects
 * @returns {Array} - Array of quote interaction objects with durations
 */
export function analyzeQuoteInteractions(events) {
    const quoteEvents = events.filter(e =>
        e.element_text === 'quote_modal_opened' ||
        e.element_text === 'quote_modal_closed'
    );

    const interactions = [];
    const openEvents = {};

    // Sort by timestamp
    quoteEvents.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    quoteEvents.forEach(event => {
        const eventData = parseEventData(event.element_url);
        if (!eventData || !eventData.quote_id) {return;}

        const quoteId = eventData.quote_id;
        const sessionId = event.session_id;
        const key = `${sessionId}_${quoteId}`;

        if (event.element_text === 'quote_modal_opened') {
            // Store open event
            openEvents[key] = {
                openEvent: event,
                openTime: new Date(event.timestamp),
                quoteId: quoteId,
                quoteType: eventData.type,
                sessionId: sessionId
            };
        } else if (event.element_text === 'quote_modal_closed') {
            // Find matching open event
            const openData = openEvents[key];
            if (openData) {
                const closeTime = new Date(event.timestamp);
                const durationMs = closeTime - openData.openTime;
                const durationSeconds = Math.round(durationMs / 1000);

                interactions.push({
                    quoteId: quoteId,
                    quoteType: openData.quoteType,
                    sessionId: sessionId,
                    openTime: openData.openTime.toISOString(),
                    closeTime: closeTime.toISOString(),
                    durationSeconds: durationSeconds,
                    durationDisplay: formatDuration(durationSeconds)
                });

                // Remove the open event as it's been paired
                delete openEvents[key];
            }
        }
    });

    // Handle unpaired open events (still open or no close tracked)
    Object.values(openEvents).forEach(openData => {
        interactions.push({
            quoteId: openData.quoteId,
            quoteType: openData.quoteType,
            sessionId: openData.sessionId,
            openTime: openData.openTime.toISOString(),
            closeTime: null,
            durationSeconds: null,
            durationDisplay: 'Not closed'
        });
    });

    return interactions;
}

/**
 * Get quote metrics grouped by quote_id
 * @param {Array} interactions - Array from analyzeQuoteInteractions
 * @returns {Array} - Array of quote metrics
 */
export function getQuoteMetrics(interactions) {
    const quoteStats = {};

    interactions.forEach(interaction => {
        const quoteId = interaction.quoteId;

        if (!quoteStats[quoteId]) {
            quoteStats[quoteId] = {
                quoteId: quoteId,
                quoteType: interaction.quoteType,
                openCount: 0,
                closedCount: 0,
                totalDurationSeconds: 0,
                durations: [],
                sessions: new Set()
            };
        }

        const stats = quoteStats[quoteId];
        stats.openCount++;
        stats.sessions.add(interaction.sessionId);

        if (interaction.durationSeconds !== null) {
            stats.closedCount++;
            stats.totalDurationSeconds += interaction.durationSeconds;
            stats.durations.push(interaction.durationSeconds);
        }
    });

    // Calculate averages and convert to array
    return Object.values(quoteStats).map(stats => {
        const avgDuration = stats.closedCount > 0
            ? Math.round(stats.totalDurationSeconds / stats.closedCount)
            : null;

        return {
            ...stats,
            sessions: stats.sessions.size,
            avgDurationSeconds: avgDuration,
            avgDurationDisplay: avgDuration !== null ? formatDuration(avgDuration) : 'N/A',
            closeRate: stats.openCount > 0
                ? Math.round((stats.closedCount / stats.openCount) * 100)
                : 0
        };
    }).sort((a, b) => b.openCount - a.openCount); // Sort by most opened
}

/**
 * Analyze iframe interaction intervals
 * @param {Array} events - Array of click event objects
 * @returns {Array} - Array of session iframe analysis objects
 */
export function analyzeIframeInteractions(events) {
    const iframeEvents = events.filter(e =>
        e.element_text === 'iframe_interaction'
    );

    // Group by session
    const sessionGroups = {};
    iframeEvents.forEach(event => {
        const sessionId = event.session_id;
        if (!sessionId) {return;}

        if (!sessionGroups[sessionId]) {
            sessionGroups[sessionId] = [];
        }

        sessionGroups[sessionId].push(event);
    });

    // Analyze each session
    const sessionAnalysis = [];

    Object.entries(sessionGroups).forEach(([sessionId, sessionEvents]) => {
        // Sort by timestamp
        sessionEvents.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        const intervals = [];
        let totalIntervalSeconds = 0;

        // Calculate intervals between consecutive interactions
        for (let i = 1; i < sessionEvents.length; i++) {
            const prevTime = new Date(sessionEvents[i - 1].timestamp);
            const currTime = new Date(sessionEvents[i].timestamp);
            const intervalSeconds = Math.round((currTime - prevTime) / 1000);

            intervals.push(intervalSeconds);
            totalIntervalSeconds += intervalSeconds;
        }

        const avgInterval = intervals.length > 0
            ? Math.round(totalIntervalSeconds / intervals.length)
            : null;

        sessionAnalysis.push({
            sessionId: sessionId,
            interactionCount: sessionEvents.length,
            firstInteraction: sessionEvents[0].timestamp,
            lastInteraction: sessionEvents[sessionEvents.length - 1].timestamp,
            intervals: intervals,
            avgIntervalSeconds: avgInterval,
            avgIntervalDisplay: avgInterval !== null ? formatDuration(avgInterval) : 'N/A',
            minInterval: intervals.length > 0 ? Math.min(...intervals) : null,
            maxInterval: intervals.length > 0 ? Math.max(...intervals) : null
        });
    });

    return sessionAnalysis.sort((a, b) => b.interactionCount - a.interactionCount);
}

/**
 * Get overall iframe interaction statistics
 * @param {Array} sessionAnalysis - Array from analyzeIframeInteractions
 * @returns {Object} - Overall statistics
 */
export function getIframeStats(sessionAnalysis) {
    const totalInteractions = sessionAnalysis.reduce((sum, s) => sum + s.interactionCount, 0);
    const totalSessions = sessionAnalysis.length;

    const allIntervals = sessionAnalysis.flatMap(s => s.intervals);
    const avgInterval = allIntervals.length > 0
        ? Math.round(allIntervals.reduce((sum, i) => sum + i, 0) / allIntervals.length)
        : 0;

    return {
        totalInteractions,
        totalSessions,
        avgInteractionsPerSession: totalSessions > 0
            ? (totalInteractions / totalSessions).toFixed(1)
            : 0,
        avgIntervalSeconds: avgInterval,
        avgIntervalDisplay: formatDuration(avgInterval),
        multiInteractionSessions: sessionAnalysis.filter(s => s.interactionCount > 1).length
    };
}

/**
 * Format duration in seconds to human-readable string
 * @param {number} seconds - Duration in seconds
 * @returns {string} - Formatted duration
 */
function formatDuration(seconds) {
    if (seconds === null || seconds === undefined) {return 'N/A';}

    if (seconds < 60) {
        return `${seconds}s`;
    } else if (seconds < 3600) {
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return secs > 0 ? `${minutes}m ${secs}s` : `${minutes}m`;
    } else {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    }
}

/**
 * Get event type badge color
 * @param {string} eventType - Event type or element_text
 * @returns {string} - Tailwind color class
 */
export function getEventBadgeColor(eventType) {
    const colorMap = {
        'quote_modal_opened': 'bg-brand-purple',
        'quote_modal_closed': 'bg-brand-purple',
        'quote_clicked': 'bg-brand-blue',
        'iframe_interaction': 'bg-brand-green',
        'edit_icon_clicked': 'bg-brand-orange',
        'daily_quote_refreshed': 'bg-brand-pink',
        'button': 'bg-dark-muted',
        // Blog events
        'blog_post_expand': 'bg-brand-blue',
        'blog_mode_toggle': 'bg-brand-purple',
        // Media events
        'img': 'bg-brand-yellow',
        // NotFrank events
        'notfrank_door_open': 'bg-brand-yellow',
        'notfrank_door_close': 'bg-brand-yellow',
        'notfrank_riddle_appear': 'bg-brand-purple',
        'notfrank_riddle_grow': 'bg-brand-pink',
        'notfrank_reset': 'bg-dark-muted',
        // Portfolio events
        'portfolio_menu_open': 'bg-brand-green',
        'portfolio_menu_close': 'bg-brand-green',
        'portfolio_social_click': 'bg-brand-blue'
    };

    return colorMap[eventType] || 'bg-dark-border';
}

/**
 * Get friendly event name
 * @param {string} eventType - Event type or element_text
 * @returns {string} - Friendly name
 */
export function getEventDisplayName(eventType) {
    const nameMap = {
        'quote_modal_opened': 'Quote Opened',
        'quote_modal_closed': 'Quote Closed',
        'quote_clicked': 'Quote Clicked',
        'iframe_interaction': 'Iframe Interaction',
        'edit_icon_clicked': 'Edit Clicked',
        'daily_quote_refreshed': 'Quote Refreshed',
        'button': 'Button Click',
        // Blog events
        'blog_post_expand': 'Post Expanded',
        'blog_mode_toggle': 'Mode Toggle',
        // Media events
        'img': 'Image Clicked',
        // NotFrank events
        'notfrank_door_open': 'Door Opened',
        'notfrank_door_close': 'Door Closed',
        'notfrank_riddle_appear': 'Riddle Appeared',
        'notfrank_riddle_grow': 'Riddle Grew',
        'notfrank_reset': 'Riddle Reset',
        // Portfolio events
        'portfolio_menu_open': 'Menu Opened',
        'portfolio_menu_close': 'Menu Closed',
        'portfolio_social_click': 'Social Click'
    };

    return nameMap[eventType] || eventType;
}
