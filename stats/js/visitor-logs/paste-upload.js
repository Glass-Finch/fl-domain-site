// Paste Upload Module
// Handles pasting visit logs, parsing, and uploading to database

import supabaseConfig from '../../../js/supabase-config.js';
import { detectSessions, normalizeTimestampWithTimezone } from './session-detection.js';

/**
 * Parse pasted visit logs text into structured events
 * @param {string} text - Raw pasted text
 * @returns {Array} Array of event objects
 */
export function parsePastedLogs(text) {
    if (!text || !text.trim()) {
        throw new Error('No text provided');
    }

    const events = [];

    // Split by "Add a note" or multiple newlines to separate entries
    const entries = text.split(/Add a note|(\n\s*\n\s*\n)/);

    for (const entry of entries) {
        if (!entry || !entry.trim()) continue;

        const lines = entry.split('\n').map(l => l.trim()).filter(l => l);
        if (lines.length === 0) continue;

        const event = parseEntry(lines);
        if (event && event.timestamp && event.landed_url) {
            events.push(event);
        }
    }

    console.log(`Parsed ${events.length} events from pasted text`);
    console.table(events);

    return events;
}

/**
 * Parse a single entry from lines array
 * @param {Array<string>} lines - Array of trimmed lines
 * @returns {Object|null} Event object or null if invalid
 */
function parseEntry(lines) {
    const event = {
        referral_url: null,
        landed_title: null,
        landed_url: null,
        timestamp: null
    };

    let state = 'START';
    let dateStr = null;
    let timeStr = null;

    for (const line of lines) {
        // Skip empty lines
        if (!line) continue;

        // Handle "From: <url>"
        if (line.startsWith('From:')) {
            event.referral_url = line.replace('From:', '').trim();
            state = 'GOT_FROM';
        }
        // Handle "External Referral"
        else if (line === 'External Referral') {
            state = 'EXTERNAL';
        }
        // After "External Referral", next line might be domain, then URL
        else if (state === 'EXTERNAL' && line.match(/^https?:\/\//)) {
            event.referral_url = line.trim();
            state = 'GOT_FROM';
        }
        // Handle "Landed: <title>"
        else if (line.startsWith('Landed:')) {
            let title = line.replace('Landed:', '').trim();
            // Remove common suffix like " – Letters from a Ghost"
            title = title.split(' – ')[0].trim();
            event.landed_title = title;
        }
        // Handle landed URL (indented https:// line)
        else if (line.match(/^\s*https:\/\/secretblog/)) {
            event.landed_url = line.trim();
        }
        // Skip "Record ID" line
        else if (line.startsWith('Record ID')) {
            continue;
        }
        // Skip relative timestamps like "10 hours, 55 min ago"
        else if (line.match(/^\d+ (hour|min|day|week)/)) {
            continue;
        }
        // Capture date: "October 09, 2025"
        else if (line.match(/^[A-Z][a-z]+ \d{1,2}, \d{4}$/)) {
            dateStr = line;
        }
        // Capture time: "YESTERDAY 09:58:22 PM" or "TODAY 09:58:22 PM" or just "09:58:22 PM"
        else if (line.match(/\d{1,2}:\d{2}:\d{2} (AM|PM)$/)) {
            // Strip YESTERDAY/TODAY prefix
            timeStr = line.replace(/^(YESTERDAY|TODAY)\s+/, '').trim();
        }
    }

    // Parse timestamp if we have both date and time
    if (dateStr && timeStr) {
        try {
            event.timestamp = parseAbsoluteTimestamp(dateStr, timeStr);
        } catch (error) {
            console.warn(`Failed to parse timestamp: ${dateStr} ${timeStr}`, error);
            return null;
        }
    }

    // Validate required fields
    if (!event.timestamp || !event.landed_url) {
        console.warn('Skipping entry - missing required fields:', event);
        return null;
    }

    return event;
}

/**
 * Parse absolute timestamp and convert from PT to UTC
 * @param {string} dateStr - Date string like "October 09, 2025"
 * @param {string} timeStr - Time string like "09:58:22 PM"
 * @returns {string} ISO timestamp in UTC
 */
function parseAbsoluteTimestamp(dateStr, timeStr) {
    // Parse date: "October 09, 2025"
    const dateParts = dateStr.match(/^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/);
    if (!dateParts) {
        throw new Error(`Invalid date format: ${dateStr}`);
    }

    const [, monthName, day, year] = dateParts;

    // Convert month name to number
    const monthMap = {
        'January': '01', 'February': '02', 'March': '03', 'April': '04',
        'May': '05', 'June': '06', 'July': '07', 'August': '08',
        'September': '09', 'October': '10', 'November': '11', 'December': '12'
    };
    const month = monthMap[monthName];
    if (!month) {
        throw new Error(`Invalid month: ${monthName}`);
    }

    // Parse time: "09:58:22 PM"
    const timeParts = timeStr.match(/^(\d{1,2}):(\d{2}):(\d{2}) (AM|PM)$/);
    if (!timeParts) {
        throw new Error(`Invalid time format: ${timeStr}`);
    }

    let [, hours, minutes, seconds, period] = timeParts;
    let hour = parseInt(hours);

    // Convert to 24-hour format
    if (period === 'PM' && hour !== 12) {
        hour += 12;
    } else if (period === 'AM' && hour === 12) {
        hour = 0;
    }

    // Build PT datetime string in format: YYYY-MM-DDTHH:MM:SS
    const paddedDay = day.padStart(2, '0');
    const paddedHour = hour.toString().padStart(2, '0');
    const ptDatetime = `${year}-${month}-${paddedDay}T${paddedHour}:${minutes}:${seconds}`;

    // Convert PT to UTC using existing function
    const utcTimestamp = normalizeTimestampWithTimezone(ptDatetime, 'America/Los_Angeles');

    return utcTimestamp;
}

/**
 * Process pasted logs and upload to database
 * Follows callback pattern like csv-upload.js
 * @param {Object} state - Application state
 * @param {Object} callbacks - Callback functions
 */
export async function processPastedUpload(state, callbacks) {
    const {
        showUploadResults,
        updateActiveDatasetCard,
        loadSnapshots,
        updateDataSourceStatus,
        autoSyncWordPressData
    } = callbacks;

    try {
        // Get textarea value
        const textarea = document.getElementById('paste-logs-input');
        const statusDiv = document.getElementById('paste-status');

        if (!textarea || !textarea.value.trim()) {
            if (statusDiv) {
                statusDiv.textContent = 'Please paste some visit logs first';
                statusDiv.className = 'mt-2 text-sm text-error';
            }
            return;
        }

        // Show loading state
        if (statusDiv) {
            statusDiv.textContent = 'Parsing...';
            statusDiv.className = 'mt-2 text-sm text-brand-blue';
        }

        // Parse logs
        let events;
        try {
            events = parsePastedLogs(textarea.value);
        } catch (error) {
            console.error('Parse error:', error);
            if (statusDiv) {
                statusDiv.textContent = `Parse error: ${error.message}`;
                statusDiv.className = 'mt-2 text-sm text-error';
            }
            return;
        }

        if (events.length === 0) {
            if (statusDiv) {
                statusDiv.textContent = 'No valid events found in pasted text';
                statusDiv.className = 'mt-2 text-sm text-error';
            }
            return;
        }

        if (statusDiv) {
            statusDiv.textContent = `Parsed ${events.length} events. Uploading...`;
            statusDiv.className = 'mt-2 text-sm text-brand-blue';
        }

        // Get Supabase client
        const supabase = await supabaseConfig.getClient();

        // Sort by timestamp (handle unordered input)
        events.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        // Detect sessions (no comments passed for paste upload)
        const { events: eventsWithSessions } = detectSessions(events, []);

        // Generate unique snapshot name with timestamp
        const uploadTimestamp = new Date().toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
        const snapshotName = `Pasted Logs - ${uploadTimestamp}`;

        // Calculate metadata
        const metadata = {
            file_name: 'pasted-logs',
            snapshot_name: snapshotName,
            total_events: eventsWithSessions.length,
            latest_activity_timestamp: eventsWithSessions[eventsWithSessions.length - 1].timestamp,
            date_range_start: eventsWithSessions[0].date || eventsWithSessions[0].timestamp.split('T')[0],
            date_range_end: eventsWithSessions[eventsWithSessions.length - 1].date || eventsWithSessions[eventsWithSessions.length - 1].timestamp.split('T')[0],
            unique_pages: new Set(eventsWithSessions.map(e => e.landed_url)).size,
            session_count: Math.max(...eventsWithSessions.map(e => e.session_number))
        };

        // Create snapshot record
        const { data: snapshot, error: snapshotError } = await supabase
            .from('visitor_log_snapshots')
            .insert({
                ...metadata,
                events_added: 0,
                events_skipped: 0
            })
            .select()
            .single();

        if (snapshotError) throw snapshotError;

        // Prepare events for insertion
        const eventsToInsert = eventsWithSessions.map(event => ({
            snapshot_id: snapshot.id,
            timestamp: event.timestamp,
            referral_url: event.referral_url,
            landed_title: event.landed_title,
            landed_url: event.landed_url,
            date: event.date || event.timestamp.split('T')[0],
            session_number: event.session_number
        }));

        // Insert events with deduplication using upsert
        // ignoreDuplicates will silently skip conflicts based on timestamp+landed_url
        const { data: insertedEvents, error: insertError } = await supabase
            .from('visitor_log_events')
            .upsert(eventsToInsert, {
                onConflict: 'timestamp,landed_url',
                ignoreDuplicates: true
            })
            .select();

        if (insertError) {
            console.error('Error inserting events:', insertError);
        }

        // Calculate actual counts
        const added = insertedEvents ? insertedEvents.length : 0;
        const skipped = eventsToInsert.length - added;

        // Update snapshot with actual counts
        await supabase
            .from('visitor_log_snapshots')
            .update({
                events_added: added,
                events_skipped: skipped
            })
            .eq('id', snapshot.id);

        // Show results
        showUploadResults(metadata.total_events, added, skipped, metadata.session_count);

        // Update state with new snapshot
        state.currentSnapshotId = snapshot.id;
        state.currentSnapshot = snapshot;

        // Update active dataset card
        updateActiveDatasetCard(snapshot);

        // Reload snapshots
        await loadSnapshots();

        // Update visitor logs data source status
        const { data: snapshots } = await supabase
            .from('visitor_log_snapshots')
            .select('*', { count: 'exact' });
        await updateDataSourceStatus('visitor_logs', snapshots?.length || 0, 'Uploaded');

        // Auto-sync WordPress data and recalculate sessions
        console.log('Starting automatic WordPress sync and session recalculation...');
        await autoSyncWordPressData(snapshot.id);

        // Update all data source statuses after sync
        const { count: postsCount } = await supabase
            .from('blog_posts').select('*', { count: 'exact', head: true });
        await updateDataSourceStatus('blog_posts', postsCount || 0, 'Synced');

        const { count: commentsCount } = await supabase
            .from('blog_comments').select('*', { count: 'exact', head: true });
        await updateDataSourceStatus('blog_comments', commentsCount || 0, 'Synced');

        const { count: frankCount } = await supabase
            .from('blog_comments').select('*', { count: 'exact', head: true })
            .eq('is_frank', true);
        await updateDataSourceStatus('frank_comments', frankCount || 0, 'Synced');

        // Reload snapshots dropdown to refresh session counts
        await loadSnapshots();

        // Clear textarea on success
        textarea.value = '';

        if (statusDiv) {
            statusDiv.textContent = `✅ Upload complete! ${added} events added, ${skipped} skipped (duplicates)`;
            statusDiv.className = 'mt-2 text-sm text-success';
        }

    } catch (error) {
        console.error('Error uploading pasted data:', error);
        const statusDiv = document.getElementById('paste-status');
        if (statusDiv) {
            statusDiv.textContent = `Error uploading data: ${error.message}`;
            statusDiv.className = 'mt-2 text-sm text-error';
        }
        alert('Error uploading data: ' + error.message);
    }
}
