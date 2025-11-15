// CSV Upload Module
// Handles CSV file upload, parsing, field mapping, and data processing

import supabaseConfig from '../../../js/supabase-config.js';
import { detectSessions, normalizeTimestampWithTimezone } from './session-detection.js';

// Field patterns for auto-detection
export const FIELD_PATTERNS = {
    timestamp: ['timestamp', 'time', 'datetime', 'date_time', '_ct', 'when'],
    referral_url: ['referral', 'ref', 'from', 'source', 'referrer', 'referral_url'],
    landed_title: ['title', 'page_title', 'landed_title', 'page', 'name'],
    landed_url: ['url', 'page_url', 'landed_url', 'link', 'href', 'page'],
    date: ['date', 'day']
};

// Parse CSV file
export function parseCSV(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = function(e) {
            try {
                const text = e.target.result;
                const lines = text.split('\n').filter(line => line.trim());

                if (lines.length === 0) {
                    reject(new Error('Empty CSV file'));
                    return;
                }

                // Parse header
                const headers = lines[0].split(',').map(h => h.trim());

                // Parse rows
                const data = [];
                for (let i = 1; i < lines.length; i++) {
                    const values = parseCSVLine(lines[i]);
                    if (values.length === headers.length) {
                        const row = {};
                        headers.forEach((header, index) => {
                            row[header] = values[index];
                        });
                        data.push(row);
                    }
                }

                resolve(data);
            } catch (error) {
                reject(error);
            }
        };

        reader.onerror = function() {
            reject(new Error('Error reading file'));
        };

        reader.readAsText(file);
    });
}

// Parse a single CSV line (handles quoted values)
export function parseCSVLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            values.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }

    values.push(current.trim());
    return values;
}

// Auto-detect field mappings
export function autoDetectFields(headers) {
    const mapping = {
        timestamp: null,
        referral_url: null,
        landed_title: null,
        landed_url: null,
        date: null
    };

    // Try to match each field
    for (const [field, patterns] of Object.entries(FIELD_PATTERNS)) {
        for (const header of headers) {
            const headerLower = header.toLowerCase();

            // Check for exact match or contains pattern
            const matched = patterns.some(pattern => {
                return headerLower === pattern || headerLower.includes(pattern);
            });

            if (matched) {
                mapping[field] = header;
                break;
            }
        }
    }

    return mapping;
}

// Show field mapping modal
export function showMappingModal(headers, autoMapping) {
    const modal = document.getElementById('field-mapping-modal');
    const container = document.getElementById('field-mapping-container');

    if (!modal || !container) return;

    // Clear existing mappings
    container.innerHTML = '';

    // Create mapping UI for each field
    const fields = [
        { key: 'timestamp', label: 'Timestamp', required: true },
        { key: 'landed_url', label: 'Landed URL (Page URL)', required: true },
        { key: 'landed_title', label: 'Landed Title (Page Title)', required: false },
        { key: 'referral_url', label: 'Referral URL', required: false },
        { key: 'date', label: 'Date', required: false }
    ];

    fields.forEach(field => {
        const div = document.createElement('div');
        div.className = 'grid grid-cols-2 gap-3 items-center';

        const label = document.createElement('label');
        label.className = 'text-sm font-medium text-dark-text';
        label.textContent = field.label + (field.required ? ' *' : '');

        const select = document.createElement('select');
        select.className = 'px-3 py-2 bg-dark-elevated border border-dark-border rounded-lg text-dark-text';
        select.dataset.field = field.key;

        // Add options
        const emptyOption = document.createElement('option');
        emptyOption.value = '';
        emptyOption.textContent = '-- Select column --';
        select.appendChild(emptyOption);

        headers.forEach(header => {
            const option = document.createElement('option');
            option.value = header;
            option.textContent = header;
            if (autoMapping[field.key] === header) {
                option.selected = true;
            }
            select.appendChild(option);
        });

        div.appendChild(label);
        div.appendChild(select);
        container.appendChild(div);
    });

    // Add timezone selector
    const timezoneDiv = document.createElement('div');
    timezoneDiv.className = 'grid grid-cols-2 gap-3 items-center';

    const timezoneLabel = document.createElement('label');
    timezoneLabel.className = 'text-sm font-medium text-dark-text';
    timezoneLabel.textContent = 'Timestamp Timezone *';

    const timezoneSelect = document.createElement('select');
    timezoneSelect.className = 'px-3 py-2 bg-dark-elevated border border-dark-border rounded-lg text-dark-text';
    timezoneSelect.id = 'csv-timezone-selector';

    const timezones = [
        { value: 'America/Chicago', label: 'Central Time (CT)' },
        { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
        { value: 'America/New_York', label: 'Eastern Time (ET)' },
        { value: 'America/Denver', label: 'Mountain Time (MT)' },
        { value: 'UTC', label: 'UTC' }
    ];

    timezones.forEach(tz => {
        const option = document.createElement('option');
        option.value = tz.value;
        option.textContent = tz.label;
        if (tz.value === 'America/Chicago') option.selected = true; // Default to CT
        timezoneSelect.appendChild(option);
    });

    timezoneDiv.appendChild(timezoneLabel);
    timezoneDiv.appendChild(timezoneSelect);
    container.appendChild(timezoneDiv);

    // Show modal
    modal.classList.remove('hidden');
}

// Close mapping modal
export function closeMappingModal() {
    const modal = document.getElementById('field-mapping-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// Handle file selection
export function handleFileSelect(event, state) {
    const file = event.target.files[0];
    if (!file) return;

    state.currentFile = file;

    // Enable upload button
    const uploadBtn = document.getElementById('upload-log-btn');
    if (uploadBtn) {
        uploadBtn.disabled = false;
    }
}

// Handle upload button click
export async function handleUploadClick(state) {
    if (!state.currentFile) return;

    try {
        // Parse CSV
        const csvData = await parseCSV(state.currentFile);

        if (!csvData || csvData.length === 0) {
            alert('CSV file is empty or invalid');
            return;
        }

        state.parsedData = csvData;

        // Auto-detect field mapping
        const headers = Object.keys(csvData[0]);
        const autoMapping = autoDetectFields(headers);

        // Show field mapping modal
        showMappingModal(headers, autoMapping);

    } catch (error) {
        console.error('Error parsing CSV:', error);
        alert('Error parsing CSV file: ' + error.message);
    }
}

// Process data and upload to Supabase
// Follows wordpress-sync.js callback pattern
export async function processAndUpload(state, callbacks) {
    const {
        showUploadResults,
        updateActiveDatasetCard,
        loadSnapshots,
        updateDataSourceStatus,
        autoSyncWordPressData,
        disableCalculateButton
    } = callbacks;

    try {
        // Disable calculate analysis button during processing
        if (disableCalculateButton) disableCalculateButton();

        // Show loading state with spinner
        const uploadBtn = document.getElementById('upload-log-btn');
        if (uploadBtn) {
            uploadBtn.innerHTML = `
                <svg class="animate-spin h-5 w-5 inline-block mr-2" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Processing...
            `;
            uploadBtn.disabled = true;
        }

        // Get Supabase client
        const supabase = await supabaseConfig.getClient();

        // Map data fields and normalize timestamps to UTC
        const mappedData = state.parsedData.map(row => ({
            timestamp: normalizeTimestampWithTimezone(row[state.fieldMapping.timestamp], state.csvTimezone || 'America/Chicago'),
            referral_url: row[state.fieldMapping.referral_url] || null,
            landed_title: row[state.fieldMapping.landed_title] || null,
            landed_url: row[state.fieldMapping.landed_url],
            date: row[state.fieldMapping.date] || row[state.fieldMapping.timestamp].split(' ')[0]
        }));

        // Sort by timestamp
        mappedData.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        // Detect sessions (no comments passed for CSV upload)
        const { events: eventsWithSessions } = detectSessions(mappedData, []);

        // Generate unique snapshot name with timestamp
        const uploadTimestamp = new Date().toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
        const snapshotName = `${state.currentFile.name.replace('.csv', '')} - ${uploadTimestamp}`;

        // Calculate metadata
        const metadata = {
            file_name: state.currentFile.name,
            snapshot_name: snapshotName,
            total_events: eventsWithSessions.length,
            latest_activity_timestamp: eventsWithSessions[eventsWithSessions.length - 1].timestamp,
            date_range_start: eventsWithSessions[0].date,
            date_range_end: eventsWithSessions[eventsWithSessions.length - 1].date,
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
            ...event
        }));

        // Insert events with deduplication using upsert
        // ignoreDuplicates will silently skip conflicts
        const { data: insertedEvents, error: insertError } = await supabase
            .from('visitor_log_events')
            .upsert(eventsToInsert, {
                onConflict: 'snapshot_id,timestamp,landed_url',
                ignoreDuplicates: true
            })
            .select();

        if (insertError) {
            console.error('Error inserting events:', insertError);
        }

        // Calculate counts from upsert operation
        const added = insertedEvents ? insertedEvents.length : 0;
        const skippedDuringInsert = eventsToInsert.length - added;

        // Run automatic deduplication to clean up any existing duplicates
        const { data: dedupeCount, error: dedupeError } = await supabase
            .rpc('deduplicate_snapshot_events', { p_snapshot_id: snapshot.id });

        if (dedupeError) {
            console.error('Error deduplicating events:', dedupeError);
        }

        // Total skipped = duplicates ignored during insert + duplicates cleaned up
        const duplicatesRemoved = dedupeCount || 0;
        const totalSkipped = skippedDuringInsert + duplicatesRemoved;

        console.log(`Events processed: ${added} added, ${skippedDuringInsert} skipped during insert, ${duplicatesRemoved} duplicates removed`);

        // Update snapshot with actual counts
        await supabase
            .from('visitor_log_snapshots')
            .update({
                events_added: added,
                events_skipped: totalSkipped
            })
            .eq('id', snapshot.id);

        // Show results
        showUploadResults(metadata.total_events, added, totalSkipped, metadata.session_count);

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

        // Reset upload button
        if (uploadBtn) {
            uploadBtn.innerHTML = 'Upload & Process';
            uploadBtn.disabled = false;
        }

        // Clear file input
        const fileInput = document.getElementById('log-file-input');
        if (fileInput) {
            fileInput.value = '';
        }

    } catch (error) {
        console.error('Error uploading data:', error);
        alert('Error uploading data: ' + error.message);

        // Reset button
        const uploadBtn = document.getElementById('upload-log-btn');
        if (uploadBtn) {
            uploadBtn.innerHTML = 'Upload & Process';
            uploadBtn.disabled = false;
        }
    }
}
