/**
 * Device Matching Module for Visitor Logs
 * Matches visitor log events to visitor sessions by timestamp proximity
 * to automatically detect Frank and Cat sessions in historical CSV data
 */

/**
 * Match visitor log events to visitor sessions by timestamp
 * @param {Object} supabase - Supabase client
 * @param {string} snapshotId - Optional: match only events from this snapshot
 * @param {number} timeWindowMinutes - Time window in minutes to consider a match (default: 5)
 * @returns {Promise<Object>} Matching results
 */
export async function matchVisitorLogsToSessions(supabase, snapshotId = null, timeWindowMinutes = 5) {
    try {
        let eventsQuery = supabase
            .from('visitor_log_events')
            .select('*')
            .order('timestamp', { ascending: true });

        if (snapshotId) {
            eventsQuery = eventsQuery.eq('snapshot_id', snapshotId);
        }

        const { data: logEvents, error: eventsError } = await eventsQuery;

        if (eventsError) {
            console.error('Error fetching visitor log events:', eventsError);
            return { error: eventsError.message };
        }

        const { data: sessions, error: sessionsError } = await supabase
            .from('visitor_sessions')
            .select('session_id, session_start, session_end, device_label, ip_address')
            .not('device_label', 'is', null)
            .order('session_start', { ascending: true });

        if (sessionsError) {
            console.error('Error fetching visitor sessions:', sessionsError);
            return { error: sessionsError.message };
        }

        const results = {
            total: logEvents.length,
            matched: 0,
            frank: 0,
            cat: 0,
            unmatched: 0,
            updates: []
        };

        // Track overlapping sessions
        results.overlapping = 0;

        // Match each log event to session(s)
        for (const event of logEvents) {
            const eventTime = new Date(event.timestamp);
            const matchingSessions = [];

            // Find all sessions that match this event
            for (const session of sessions) {
                const sessionStart = new Date(session.session_start);
                const sessionEnd = session.session_end ? new Date(session.session_end) : sessionStart;

                // Check if event is within session time range
                const isWithinSession = eventTime >= sessionStart && eventTime <= sessionEnd;

                // Calculate time difference
                const timeDiffStart = Math.abs(eventTime - sessionStart) / (1000 * 60); // minutes
                const timeDiffEnd = Math.abs(eventTime - sessionEnd) / (1000 * 60);
                const timeDiff = Math.min(timeDiffStart, timeDiffEnd);

                // Add to matching sessions if within time window
                if (isWithinSession || timeDiff <= timeWindowMinutes) {
                    matchingSessions.push({
                        session,
                        timeDiff
                    });
                }
            }

            // Determine device label based on matches
            let deviceLabel = null;
            let matchedSessionId = null;
            let timeDiffMinutes = null;

            if (matchingSessions.length === 0) {
                // No match found
                results.unmatched++;
            } else if (matchingSessions.length === 1) {
                // Single match - use that device label
                const match = matchingSessions[0];
                deviceLabel = match.session.device_label;
                matchedSessionId = match.session.session_id;
                timeDiffMinutes = match.timeDiff;
                results.matched++;
                if (deviceLabel === 'Frank') {results.frank++;}
                if (deviceLabel === 'Cat') {results.cat++;}
            } else {
                // Multiple matches - check if both Frank and Cat
                const labels = [...new Set(matchingSessions.map(m => m.session.device_label))];

                if (labels.length > 1 && labels.includes('Frank') && labels.includes('Cat')) {
                    // Both Frank and Cat were active - mark as overlapping
                    deviceLabel = 'Frank and Cat';
                    matchedSessionId = matchingSessions.map(m => m.session.session_id).join(',');
                    timeDiffMinutes = Math.min(...matchingSessions.map(m => m.timeDiff));
                    results.matched++;
                    results.overlapping++;
                } else {
                    // Multiple matches but same device - use that label
                    const match = matchingSessions.sort((a, b) => a.timeDiff - b.timeDiff)[0];
                    deviceLabel = match.session.device_label;
                    matchedSessionId = match.session.session_id;
                    timeDiffMinutes = match.timeDiff;
                    results.matched++;
                    if (deviceLabel === 'Frank') {results.frank++;}
                    if (deviceLabel === 'Cat') {results.cat++;}
                }
            }

            if (deviceLabel) {
                results.updates.push({
                    event_id: event.id,
                    device_label: deviceLabel,
                    matched_session_id: matchedSessionId,
                    time_diff_minutes: timeDiffMinutes.toFixed(1)
                });
            }
        }

        // Batch update events
        if (results.updates.length > 0) {
            const batchSize = 100;
            for (let i = 0; i < results.updates.length; i += batchSize) {
                const batch = results.updates.slice(i, i + batchSize);

                for (const update of batch) {
                    const { error } = await supabase
                        .from('visitor_log_events')
                        .update({
                            device_label: update.device_label,
                            matched_session_id: update.matched_session_id
                        })
                        .eq('id', update.event_id);

                    if (error) {
                        console.error(`Error updating event ${update.event_id}:`, error);
                    }
                }
            }
        }

        return results;

    } catch (error) {
        console.error('Error in device matching:', error);
        return { error: error.message };
    }
}

/**
 * Get matching statistics for a snapshot
 * @param {Object} supabase - Supabase client
 * @param {string} snapshotId - Snapshot ID
 * @returns {Promise<Object>} Statistics
 */
export async function getMatchingStats(supabase, snapshotId) {
    try {
        const { data, error } = await supabase
            .from('visitor_log_events')
            .select('device_label')
            .eq('snapshot_id', snapshotId);

        if (error) {return { error: error.message };}

        const stats = {
            total: data.length,
            frank: data.filter(e => e.device_label === 'Frank').length,
            cat: data.filter(e => e.device_label === 'Cat').length,
            both: data.filter(e => e.device_label === 'Frank and Cat').length,
            unlabeled: data.filter(e => !e.device_label).length
        };

        return stats;
    } catch (error) {
        console.error('Error getting matching stats:', error);
        return { error: error.message };
    }
}

/**
 * Clear device labels from visitor log events
 * @param {Object} supabase - Supabase client
 * @param {string} snapshotId - Optional: clear only this snapshot
 * @returns {Promise<Object>} Result
 */
export async function clearDeviceLabels(supabase, snapshotId = null) {
    try {
        let query = supabase
            .from('visitor_log_events')
            .update({ device_label: null, matched_session_id: null });

        if (snapshotId) {
            query = query.eq('snapshot_id', snapshotId);
        }

        const { error } = await query.not('device_label', 'is', null);

        if (error) {return { error: error.message };}

        return { success: true };
    } catch (error) {
        console.error('Error clearing device labels:', error);
        return { error: error.message };
    }
}

/**
 * Apply device filter to visitor log events query
 * Handles "Frank and Cat" overlapping sessions properly
 * @param {Object} query - Supabase query
 * @param {string} deviceFilter - Device filter value ('', 'Frank', 'Cat', 'Both')
 * @returns {Object} Filtered query
 */
export function applyVisitorLogsDeviceFilter(query, deviceFilter) {
    if (!deviceFilter) {
        return query; // Show all
    }

    if (deviceFilter === 'Both') {
        // Show Frank, Cat, and overlapping sessions
        return query.in('device_label', ['Frank', 'Cat', 'Frank and Cat']);
    } else if (deviceFilter === 'Frank') {
        // Show Frank and overlapping sessions
        return query.in('device_label', ['Frank', 'Frank and Cat']);
    } else if (deviceFilter === 'Cat') {
        // Show Cat and overlapping sessions
        return query.in('device_label', ['Cat', 'Frank and Cat']);
    } else {
        // Specific label (shouldn't happen, but handle it)
        return query.eq('device_label', deviceFilter);
    }
}

/**
 * Filter events array by device (for client-side filtering)
 * @param {Array} events - Events array
 * @param {string} deviceFilter - Device filter value
 * @returns {Array} Filtered events
 */
export function filterEventsByDevice(events, deviceFilter) {
    if (!deviceFilter) {
        return events; // Show all
    }

    if (deviceFilter === 'Both') {
        return events.filter(e =>
            e.device_label === 'Frank' ||
            e.device_label === 'Cat' ||
            e.device_label === 'Frank and Cat'
        );
    } else if (deviceFilter === 'Frank') {
        return events.filter(e =>
            e.device_label === 'Frank' ||
            e.device_label === 'Frank and Cat'
        );
    } else if (deviceFilter === 'Cat') {
        return events.filter(e =>
            e.device_label === 'Cat' ||
            e.device_label === 'Frank and Cat'
        );
    } else {
        return events.filter(e => e.device_label === deviceFilter);
    }
}
