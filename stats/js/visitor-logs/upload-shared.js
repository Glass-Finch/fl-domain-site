// Upload Shared Utilities
// Common functions shared between csv-upload.js and paste-upload.js

/**
 * Run deduplication RPC for a snapshot
 * @param {object} supabase - Supabase client
 * @param {string} snapshotId - Snapshot ID
 * @returns {number} Number of duplicates removed
 */
export async function runSnapshotDeduplication(supabase, snapshotId) {
    const { data: dedupeCount, error } = await supabase
        .rpc('deduplicate_snapshot_events', { p_snapshot_id: snapshotId });

    if (error) {
        console.error('Error deduplicating events:', error);
        return 0;
    }

    return dedupeCount || 0;
}

/**
 * Update data source statuses after upload
 * @param {object} supabase - Supabase client
 * @param {function} updateDataSourceStatus - Status update function
 */
export async function updateAllDataSourceStatuses(supabase, updateDataSourceStatus) {
    const { data: snapshots } = await supabase
        .from('visitor_log_snapshots')
        .select('*', { count: 'exact' });
    await updateDataSourceStatus('visitor_logs', snapshots?.length || 0, 'Uploaded');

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
}

/**
 * Calculate metadata from events
 * @param {Array} events - Array of event objects
 * @param {number} sessionCount - Number of sessions
 * @returns {object} Metadata object
 */
export function calculateSnapshotMetadata(events, sessionCount) {
    if (!events || events.length === 0) {
        return {
            total_events: 0,
            latest_activity_timestamp: new Date().toISOString(),
            date_range_start: null,
            date_range_end: null,
            unique_pages: 0,
            session_count: sessionCount || 0
        };
    }

    const sortedEvents = [...events].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    return {
        total_events: sortedEvents.length,
        latest_activity_timestamp: sortedEvents[sortedEvents.length - 1].timestamp,
        date_range_start: sortedEvents[0].date || sortedEvents[0].timestamp.split('T')[0],
        date_range_end: sortedEvents[sortedEvents.length - 1].date || sortedEvents[sortedEvents.length - 1].timestamp.split('T')[0],
        unique_pages: new Set(sortedEvents.map(e => e.landed_url)).size,
        session_count: sessionCount || 0
    };
}

/**
 * Upsert events with deduplication
 * @param {object} supabase - Supabase client
 * @param {Array} events - Events to insert
 * @param {string} snapshotId - Snapshot ID
 * @returns {object} Result with counts
 */
export async function upsertEventsWithDedup(supabase, events, snapshotId) {
    const { data: insertedEvents, error } = await supabase
        .from('visitor_log_events')
        .upsert(events, {
            onConflict: 'snapshot_id,timestamp,landed_url',
            ignoreDuplicates: true
        })
        .select();

    if (error) {
        console.error('Error inserting events:', error);
        return { inserted: 0, skipped: events.length, error };
    }

    const inserted = insertedEvents ? insertedEvents.length : 0;
    const skippedDuringInsert = events.length - inserted;

    // Run deduplication RPC
    const duplicatesRemoved = await runSnapshotDeduplication(supabase, snapshotId);

    return {
        inserted,
        skippedDuringInsert,
        duplicatesRemoved,
        totalSkipped: skippedDuringInsert + duplicatesRemoved
    };
}
