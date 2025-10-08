// Visitor Logs Module - MVP Core Functions
// Handles CSV upload, field mapping, session detection, and storage

import supabaseConfig from '../../js/supabase-config.js';
import { DateUtils } from '../../shared/utils.js';
import { state as globalState } from './utils.js';
import { autoSyncWordPressData as autoSyncWP } from './visitor-logs/wordpress-sync.js';
import { initializeBlogContent, loadBlogPosts, loadCommentsList, viewPostDetails } from './visitor-logs/blog-content.js';

console.log('Visitor Logs module loading...');

// Field patterns for auto-detection
const FIELD_PATTERNS = {
    timestamp: ['timestamp', 'time', 'datetime', 'date_time', '_ct', 'when'],
    referral_url: ['referral', 'ref', 'from', 'source', 'referrer', 'referral_url'],
    landed_title: ['title', 'page_title', 'landed_title', 'page', 'name'],
    landed_url: ['url', 'page_url', 'landed_url', 'link', 'href', 'page'],
    date: ['date', 'day']
};

// Session detection constants
const ENHANCED_SESSION_GAP_MINUTES = 60; // Session gap set to 60 minutes
const FRANKLISK_DOMAIN = 'franklisk.com';

// Module state
let state = {
    supabase: null,
    currentFile: null,
    parsedData: null,
    fieldMapping: null,
    currentSnapshotId: null,
    currentSnapshot: null
};

// Initialize the module
export async function initializeVisitorLogs() {
    console.log('=== Initializing Visitor Logs Module ===');

    // Get Supabase client
    console.log('Getting Supabase client...');
    state.supabase = await supabaseConfig.getClient();
    console.log('Supabase client initialized');

    // Set up event listeners
    setupEventListeners();

    // Load existing snapshots
    await loadSnapshots();

    // Load saved field mapping from localStorage
    loadSavedFieldMapping();

    // Initialize blog content module (handles comments and blog posts viewing)
    console.log('Initializing blog content module...');
    initializeBlogContent(state, escapeHtml, updateDataSourceStatus);

    // Initialize author mappings UI (still in this file)
    console.log('Initializing author mappings...');
    initializeAuthorMappings();

    // Expose blog functions globally for onclick handlers
    window.blogContent = { viewPostDetails, loadBlogPosts, loadCommentsList };

    // Initialize scraping UI
    console.log('Initializing scraping UI...');
    initializeScrapingUI();

    // Load data source statuses
    console.log('Loading data source statuses...');
    await loadDataSourceStatuses();

    // Load comment stats
    console.log('Loading comment stats...');
    await loadCommentStats();

    // Load unmatched authors
    console.log('Loading unmatched authors...');
    await loadUnmatchedAuthors();

    console.log('=== Visitor Logs Module Initialization Complete ===');
}

// ============================================================================
// DATA SOURCE STATUS TRACKING
// ============================================================================

// Load all data source statuses
async function loadDataSourceStatuses() {
    try {
        console.log('Fetching data source statuses from database...');
        const { data, error } = await state.supabase
            .from('data_source_updates')
            .select('*');

        if (error) {
            console.error('Error loading data source statuses:', error);
            return;
        }

        console.log('Data source statuses:', data);

        // Update each display
        data.forEach(source => {
            updateDataSourceDisplay(source.source_name, source);
        });

        // Check for staleness
        await checkDataStaleness(data);

    } catch (err) {
        console.error('Error in loadDataSourceStatuses:', err);
    }
}

// Update individual data source display
function updateDataSourceDisplay(sourceName, sourceData) {
    const idPrefix = sourceName.replace('_', '-');

    // Update last updated time
    const lastUpdatedEl = document.getElementById(`${idPrefix}-last-updated`);
    if (lastUpdatedEl && sourceData.last_updated) {
        const date = new Date(sourceData.last_updated);
        lastUpdatedEl.textContent = date.toLocaleString();
    } else if (lastUpdatedEl) {
        lastUpdatedEl.textContent = 'Never';
    }

    // Update count/status
    const statusText = getStatusText(sourceName, sourceData);

    switch(sourceName) {
        case 'blog_posts':
            const postsCount = document.getElementById('blog-posts-count');
            if (postsCount) postsCount.textContent = statusText;
            break;
        case 'blog_comments':
            const commentsSum = document.getElementById('blog-comments-summary');
            if (commentsSum) commentsSum.textContent = statusText;
            break;
        case 'frank_comments':
            const frankCount = document.getElementById('frank-comments-count-display');
            if (frankCount) frankCount.textContent = statusText;
            break;
        case 'visitor_logs':
            const logsCount = document.getElementById('visitor-logs-count');
            if (logsCount) logsCount.textContent = statusText;
            break;
    }
}

// Get status text for each source
function getStatusText(sourceName, data) {
    const count = data.record_count || 0;
    switch(sourceName) {
        case 'blog_posts':
            return `${count} posts loaded`;
        case 'blog_comments':
            return `${count} comments`;
        case 'frank_comments':
            return `${count} timestamps`;
        case 'visitor_logs':
            return `${count} snapshots`;
        default:
            return data.status || 'Unknown';
    }
}

// Check for data staleness
async function checkDataStaleness(sources) {
    if (!sources) return;

    const postsUpdate = sources.find(s => s.source_name === 'blog_posts');
    const commentsUpdate = sources.find(s => s.source_name === 'blog_comments');

    if (postsUpdate && commentsUpdate && postsUpdate.last_updated && commentsUpdate.last_updated) {
        const postsTime = new Date(postsUpdate.last_updated);
        const commentsTime = new Date(commentsUpdate.last_updated);

        if (postsTime > commentsTime) {
            // Show staleness warning on blog comments
            const stalenessEl = document.getElementById('blog-comments-staleness');
            if (stalenessEl) {
                stalenessEl.classList.remove('hidden');
                console.log('⚠️ Blog comments are stale - posts updated more recently');
            }
        }
    }
}

// Update data source status after operation
async function updateDataSourceStatus(sourceName, recordCount, status) {
    try {
        console.log(`Updating ${sourceName}: ${recordCount} records, status: ${status}`);

        const { error } = await state.supabase
            .from('data_source_updates')
            .upsert({
                source_name: sourceName,
                last_updated: new Date().toISOString(),
                record_count: recordCount,
                status: status
            }, {
                onConflict: 'source_name'
            });

        if (error) {
            console.error('Error updating data source status:', error);
            return;
        }

        // Reload all displays
        await loadDataSourceStatuses();

    } catch (err) {
        console.error('Error in updateDataSourceStatus:', err);
    }
}

// Set up all event listeners
function setupEventListeners() {
    // File input
    const fileInput = document.getElementById('log-file-input');
    if (fileInput) {
        fileInput.addEventListener('change', handleFileSelect);
    }

    // Upload button
    const uploadBtn = document.getElementById('upload-log-btn');
    if (uploadBtn) {
        uploadBtn.addEventListener('click', handleUploadClick);
    }

    // Field mapping modal buttons
    const cancelMappingBtn = document.getElementById('cancel-mapping-btn');
    if (cancelMappingBtn) {
        cancelMappingBtn.addEventListener('click', closeMappingModal);
    }

    const confirmMappingBtn = document.getElementById('confirm-mapping-btn');
    if (confirmMappingBtn) {
        confirmMappingBtn.addEventListener('click', confirmMapping);
    }

    // Snapshot selector
    const snapshotSelector = document.getElementById('snapshot-selector');
    if (snapshotSelector) {
        snapshotSelector.addEventListener('change', handleSnapshotSelect);
    }


    // Delete snapshot button
    const deleteBtn = document.getElementById('delete-snapshot-btn');
    if (deleteBtn) {
        deleteBtn.addEventListener('click', handleDeleteSnapshot);
    }

    // Refresh snapshots button
    const refreshBtn = document.getElementById('refresh-snapshots-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', loadSnapshots);
    }

    // Calculate Analysis button
    const calculateBtn = document.getElementById('calculate-analysis-btn');
    if (calculateBtn) {
        calculateBtn.addEventListener('click', handleCalculateAnalysis);
    }

    // Upload Another CSV button
    const uploadAnotherBtn = document.getElementById('upload-another-btn');
    if (uploadAnotherBtn) {
        uploadAnotherBtn.addEventListener('click', () => {
            // Show upload interface again
            const uploadInterface = document.getElementById('csv-upload-interface');
            const inlineResults = document.getElementById('upload-results-inline');

            if (uploadInterface) uploadInterface.classList.remove('hidden');
            if (inlineResults) inlineResults.classList.add('hidden');

            // Reset file input
            const fileInput = document.getElementById('log-file-input');
            if (fileInput) fileInput.value = '';

            // Disable upload button
            const uploadBtn = document.getElementById('upload-log-btn');
            if (uploadBtn) uploadBtn.disabled = true;
        });
    }

    // Sync WordPress & Recalculate button
    const syncRecalculateBtn = document.getElementById('sync-recalculate-btn');
    if (syncRecalculateBtn) {
        syncRecalculateBtn.addEventListener('click', async () => {
            if (!state.currentSnapshotId) {
                alert('Please select a snapshot first');
                return;
            }
            await autoSyncWordPressData(state.currentSnapshotId);
        });
    }
}

// Handle Calculate Analysis button
async function handleCalculateAnalysis() {
    const analysisResults = document.getElementById('analysis-results');
    const warningsDiv = document.getElementById('analysis-warnings');
    const startDate = document.getElementById('analysis-start-date');
    const endDate = document.getElementById('analysis-end-date');

    // Validate that a snapshot is selected (from main selector)
    if (!state.currentSnapshotId) {
        if (warningsDiv) {
            warningsDiv.classList.remove('hidden');
            warningsDiv.innerHTML = `
                <div class="p-3 bg-warning/20 border border-warning rounded-lg">
                    <p class="text-warning text-sm">⚠️ Please select a snapshot to analyze</p>
                </div>
            `;
        }
        return;
    }

    // Load the selected snapshot
    await loadSnapshotData(state.currentSnapshotId);

    // Show the analysis results
    if (analysisResults) {
        analysisResults.classList.remove('hidden');
        // Scroll to analysis results
        analysisResults.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // Hide warnings
    if (warningsDiv) {
        warningsDiv.classList.add('hidden');
    }

    console.log('Analysis calculated for snapshot:', snapshotSelector.value);
    if (startDate?.value) console.log('Start date:', startDate.value);
    if (endDate?.value) console.log('End date:', endDate.value);
}

// Handle file selection
function handleFileSelect(event) {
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
async function handleUploadClick() {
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

// Parse CSV file
function parseCSV(file) {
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
function parseCSVLine(line) {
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
function autoDetectFields(headers) {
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
function showMappingModal(headers, autoMapping) {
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
function closeMappingModal() {
    const modal = document.getElementById('field-mapping-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// Confirm field mapping and process upload
async function confirmMapping() {
    try {
        // Get field mapping from UI
        const container = document.getElementById('field-mapping-container');
        const selects = container.querySelectorAll('select');

        const mapping = {};
        let isValid = true;

        selects.forEach(select => {
            const field = select.dataset.field;
            const value = select.value;
            mapping[field] = value || null;

            // Check required fields
            if ((field === 'timestamp' || field === 'landed_url') && !value) {
                isValid = false;
            }
        });

        // Get timezone
        const timezoneSelect = document.getElementById('csv-timezone-selector');
        const timezone = timezoneSelect ? timezoneSelect.value : 'America/Chicago';

        if (!isValid) {
            alert('Please map required fields: Timestamp and Landed URL');
            return;
        }

        state.fieldMapping = mapping;
        state.csvTimezone = timezone;

        // Save mapping to localStorage
        localStorage.setItem('visitorLogsFieldMapping', JSON.stringify(mapping));

        // Close modal
        closeMappingModal();

        // Process and upload data
        await processAndUpload();

    } catch (error) {
        console.error('Error confirming mapping:', error);
        alert('Error processing upload: ' + error.message);
    }
}

// Process data and upload to Supabase
async function processAndUpload() {
    try {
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

        // Map data fields
        const mappedData = state.parsedData.map(row => ({
            timestamp: parseTimestampWithTimezone(row[state.fieldMapping.timestamp], state.csvTimezone || 'America/Chicago'),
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
        const { data: snapshot, error: snapshotError } = await state.supabase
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
        const { data: insertedEvents, error: insertError } = await state.supabase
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
        await state.supabase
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
        const { data: snapshots } = await state.supabase
            .from('visitor_log_snapshots')
            .select('*', { count: 'exact' });
        await updateDataSourceStatus('visitor_logs', snapshots?.length || 0, 'Uploaded');

        // Auto-sync WordPress data and recalculate sessions
        console.log('Starting automatic WordPress sync and session recalculation...');
        await autoSyncWordPressData(snapshot.id);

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

// Detect sessions from events
// Enhanced session detection with franklisk.com referral and 10min gap
function detectSessions(events, comments = []) {
    if (events.length === 0 && comments.length === 0) return { events: [], comments: [] };

    // Merge events and comments into a unified timeline
    const allActivity = [];

    // Add visitor log events
    events.forEach(event => {
        allActivity.push({
            timestamp: new Date(event.timestamp),
            type: 'page_visit',
            referral_url: event.referral_url,
            data: event
        });
    });

    // Add Frank comments
    comments.forEach(comment => {
        allActivity.push({
            timestamp: new Date(comment.comment_timestamp),
            type: 'comment',
            referral_url: null, // Comments don't have referrals
            data: comment
        });
    });

    // Sort all activity by timestamp
    allActivity.sort((a, b) => a.timestamp - b.timestamp);

    let sessionNumber = 1;
    let lastActivityTime = null;

    allActivity.forEach(activity => {
        const currentTime = activity.timestamp;

        if (lastActivityTime) {
            const minutesSinceLastActivity = (currentTime - lastActivityTime) / (1000 * 60);

            // Start new session if:
            // 1. Referral is from franklisk.com (external - indicates return visit) OR
            // 2. Gap > 60 minutes
            if (activity.referral_url) {
                const referralDomain = extractDomain(activity.referral_url);
                if (referralDomain && referralDomain.includes(FRANKLISK_DOMAIN)) {
                    sessionNumber++;
                }
            } else if (minutesSinceLastActivity > ENHANCED_SESSION_GAP_MINUTES) {
                sessionNumber++;
            }
        }

        activity.data.session_number = sessionNumber;
        lastActivityTime = currentTime;
    });

    // Separate back into events and comments
    const sessionizedEvents = allActivity
        .filter(a => a.type === 'page_visit')
        .map(a => a.data);

    const sessionizedComments = allActivity
        .filter(a => a.type === 'comment')
        .map(a => a.data);

    return { events: sessionizedEvents, comments: sessionizedComments };
}

// Recalculate sessions for a snapshot with current comment data
async function recalculateSessionsForSnapshot(snapshotId) {
    if (!snapshotId) {
        console.error('No snapshot ID provided for recalculation');
        return;
    }

    console.log(`Recalculating sessions for snapshot: ${snapshotId}`);

    try {
        // Fetch all events for this snapshot
        const { data: events, error: eventsError } = await state.supabase
            .from('visitor_log_events')
            .select('*')
            .eq('snapshot_id', snapshotId)
            .order('timestamp', { ascending: true });

        if (eventsError) throw eventsError;

        // Fetch all Frank comments from blog_comments
        const { data: blogComments, error: commentsError } = await state.supabase
            .from('blog_comments')
            .select('comment_id, comment_date, post_url, comment_text, author_name')
            .eq('is_frank', true)
            .order('comment_date', { ascending: true });

        if (commentsError) throw commentsError;

        // Map blog_comments to expected format for detectSessions
        const comments = (blogComments || []).map(c => ({
            id: c.comment_id,
            comment_timestamp: c.comment_date,
            post_url: c.post_url,
            comment_text: c.comment_text,
            author_name: c.author_name
        }));

        console.log(`Recalculating with ${events.length} events and ${comments.length} comments`);

        // Run session detection with comments
        const { events: sessionizedEvents } = detectSessions(events, comments || []);

        // Bulk update all events with new session numbers using upsert
        const updates = sessionizedEvents.map(event => ({
            id: event.id,
            session_number: event.session_number
        }));

        // Update in batches of 100 to avoid payload limits
        const batchSize = 100;
        const totalBatches = Math.ceil(updates.length / batchSize);
        console.log(`Updating ${updates.length} events in ${totalBatches} batches...`);

        for (let i = 0; i < updates.length; i += batchSize) {
            const batch = updates.slice(i, i + batchSize);
            const batchNum = Math.floor(i / batchSize) + 1;

            console.log(`Processing batch ${batchNum}/${totalBatches} (${batch.length} events)`);

            // Update progress bar (90% base + up to 10% for batch progress)
            const batchProgress = (batchNum / totalBatches) * 10;
            const progressBar = document.getElementById('wp-sync-progress-bar');
            const statusText = document.getElementById('wp-sync-status');
            if (progressBar) progressBar.style.width = `${90 + batchProgress}%`;
            if (statusText) statusText.textContent = `Updating sessions... batch ${batchNum}/${totalBatches}`;

            // Update each event in the batch
            // Note: Supabase doesn't support bulk UPDATE with different values per row,
            // so we need to update individually within the batch
            for (const update of batch) {
                const { error } = await state.supabase
                    .from('visitor_log_events')
                    .update({ session_number: update.session_number })
                    .eq('id', update.id);

                if (error) {
                    console.error(`Error updating event ${update.id}:`, error);
                }
            }
        }

        console.log('✅ All events updated with new session numbers');

        // Update snapshot metadata with new session count
        const maxSessionNumber = Math.max(...sessionizedEvents.map(e => e.session_number));
        await state.supabase
            .from('visitor_log_snapshots')
            .update({ session_count: maxSessionNumber })
            .eq('id', snapshotId);

        console.log(`✅ Recalculated sessions: ${maxSessionNumber} total sessions`);

        // Reload visualizations if this is the current snapshot
        if (state.currentSnapshotId === snapshotId) {
            await loadSnapshotData(snapshotId);
        }

        return { success: true, sessionCount: maxSessionNumber };

    } catch (error) {
        console.error('Error recalculating sessions:', error);
        return { success: false, error: error.message };
    }
}

// Show upload results
function showUploadResults(total, added, skipped, sessions) {
    // Hide upload interface
    const uploadInterface = document.getElementById('csv-upload-interface');
    if (uploadInterface) uploadInterface.classList.add('hidden');

    // Show inline results in card #1
    const inlineResults = document.getElementById('upload-results-inline');
    if (inlineResults) {
        const addedEl = document.getElementById('result-events-added-inline');
        const sessionsEl = document.getElementById('result-sessions-inline');

        if (addedEl) addedEl.textContent = added;
        if (sessionsEl) sessionsEl.textContent = sessions;

        inlineResults.classList.remove('hidden');
    }

    // Also update old results div if it exists (for backwards compatibility)
    const resultsDiv = document.getElementById('upload-results');
    if (resultsDiv) {
        const oldTotalEl = document.getElementById('result-total-rows');
        const oldAddedEl = document.getElementById('result-events-added');
        const oldSkippedEl = document.getElementById('result-events-skipped');
        const oldSessionsEl = document.getElementById('result-sessions');

        if (oldTotalEl) oldTotalEl.textContent = total;
        if (oldAddedEl) oldAddedEl.textContent = added;
        if (oldSkippedEl) oldSkippedEl.textContent = skipped;
        if (oldSessionsEl) oldSessionsEl.textContent = sessions;

        resultsDiv.classList.remove('hidden');
    }
}

// Load snapshots from database
async function loadSnapshots() {
    try {
        console.log('Loading snapshots from database...');
        const { data, error } = await state.supabase
            .from('visitor_log_snapshots')
            .select('*')
            .order('uploaded_at', { ascending: false });

        if (error) throw error;
        console.log(`Loaded ${data?.length || 0} snapshots`);

        // Update dropdown
        const selector = document.getElementById('snapshot-selector');

        // Track duplicate names and append (1), (2), etc.
        const nameCounts = new Map();
        const nameIndices = new Map();

        // Build options
        const options = [];
        data.forEach(snapshot => {
            const date = new Date(snapshot.latest_activity_timestamp).toLocaleDateString();
            const baseName = snapshot.snapshot_name || snapshot.file_name;

            // Track duplicates
            const count = nameCounts.get(baseName) || 0;
            nameCounts.set(baseName, count + 1);
            nameIndices.set(snapshot.id, count);

            // Append (1), (2), etc. to duplicates
            let displayName = baseName;
            if (count > 0) {
                displayName = `${baseName} (${count})`;
            }

            options.push({
                value: snapshot.id,
                text: `${displayName} (${date}) - ${snapshot.total_events} events, ${snapshot.session_count} sessions`
            });
        });

        // Populate main snapshot selector
        if (selector) {
            selector.innerHTML = '<option value="">Select a snapshot...</option>';
            options.forEach(opt => {
                const option = document.createElement('option');
                option.value = opt.value;
                option.textContent = opt.text;
                selector.appendChild(option);
            });

            // Auto-select the most recent (first) snapshot if none selected
            if (!state.currentSnapshotId && data.length > 0) {
                const latestSnapshot = data[0];
                selector.value = latestSnapshot.id;
                state.currentSnapshotId = latestSnapshot.id;
                state.currentSnapshot = latestSnapshot;

                const baseName = latestSnapshot.snapshot_name || latestSnapshot.file_name;
                console.log(`Auto-selected latest snapshot: ${baseName} (ID: ${latestSnapshot.id})`);

                // Enable delete button
                const deleteBtn = document.getElementById('delete-snapshot-btn');
                if (deleteBtn) deleteBtn.disabled = false;

                // Update active dataset card
                updateActiveDatasetCard(latestSnapshot);

                // Load snapshot data
                await loadSnapshotData(latestSnapshot.id);
            }
        }

    } catch (error) {
        console.error('Error loading snapshots:', error);
    }
}

// Handle snapshot selection
async function handleSnapshotSelect(event) {
    const snapshotId = event.target.value;

    if (!snapshotId) {
        // Clear state
        state.currentSnapshotId = null;
        state.currentSnapshot = null;
        // Hide all visualization containers
        hideAllVisualizations();
        // Disable delete button
        document.getElementById('delete-snapshot-btn').disabled = true;
        // Update active dataset card
        updateActiveDatasetCard(null);
        return;
    }

    // Fetch snapshot
    const { data: snapshot } = await state.supabase
        .from('visitor_log_snapshots')
        .select('*')
        .eq('id', snapshotId)
        .single();

    if (snapshot) {
        // Update state
        state.currentSnapshotId = snapshotId;
        state.currentSnapshot = snapshot;

        // Enable delete button
        document.getElementById('delete-snapshot-btn').disabled = false;

        // Update active dataset card
        updateActiveDatasetCard(snapshot);

        // Load snapshot data
        await loadSnapshotData(snapshotId);
    }
}

// Update active dataset card
function updateActiveDatasetCard(snapshot) {
    const card = document.getElementById('active-dataset-card');
    const icon = document.getElementById('dataset-icon');
    const name = document.getElementById('dataset-name');
    const syncBtn = document.getElementById('sync-recalculate-btn');

    if (!snapshot) {
        // No dataset loaded state
        if (icon) {
            icon.classList.remove('text-success');
            icon.classList.add('text-dark-muted');
        }
        if (name) {
            name.textContent = 'No dataset loaded';
            name.classList.remove('text-white');
            name.classList.add('text-dark-muted');
        }
        if (syncBtn) {
            syncBtn.disabled = true;
        }
        return;
    }

    // Dataset loaded state
    if (icon) {
        icon.classList.remove('text-dark-muted');
        icon.classList.add('text-success');
    }

    if (name) {
        const baseName = snapshot.snapshot_name || snapshot.file_name;
        const date = new Date(snapshot.latest_activity_timestamp).toLocaleDateString();
        name.textContent = `${baseName} • ${date} • ${snapshot.total_events} events, ${snapshot.session_count} sessions`;
        name.classList.remove('text-dark-muted');
        name.classList.add('text-white');
    }

    if (syncBtn) {
        syncBtn.disabled = false;
    }
}

// Hide all visualization containers
function hideAllVisualizations() {
    const containers = [
        'snapshot-overview',
        'sessions-navigator',
        'activity-timeline-container',
        'all-events-container'
    ];

    containers.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
}

// Load snapshot data and show visualizations
async function loadSnapshotData(snapshotId) {
    try {
        // Fetch snapshot metadata
        const { data: snapshot, error: snapshotError } = await state.supabase
            .from('visitor_log_snapshots')
            .select('*')
            .eq('id', snapshotId)
            .single();

        if (snapshotError) throw snapshotError;

        // Update current snapshot display in card #1
        const currentSnapshotEl = document.getElementById('visitor-logs-current-snapshot');
        if (currentSnapshotEl) {
            const snapshotName = snapshot.snapshot_name || snapshot.file_name;
            const date = new Date(snapshot.latest_activity_timestamp).toLocaleDateString();
            currentSnapshotEl.textContent = `${snapshotName} (${date})`;
        }

        // Fetch events
        const { data: events, error: eventsError } = await state.supabase
            .from('visitor_log_events')
            .select('*')
            .eq('snapshot_id', snapshotId)
            .order('timestamp', { ascending: true });

        if (eventsError) throw eventsError;

        // Show overview
        showOverview(snapshot);

        // Render visualizations
        renderSessionNavigator(events);
        renderEventsTable(events);
        // Simple bar chart showing events and sessions per day
        renderTimeline(events);

    } catch (error) {
        console.error('Error loading snapshot data:', error);
        alert('Error loading snapshot: ' + error.message);
    }
}

// Show overview metrics
function showOverview(snapshot) {
    const container = document.getElementById('snapshot-overview');
    if (!container) return;

    document.getElementById('overview-total-events').textContent = snapshot.total_events;
    document.getElementById('overview-date-range').textContent =
        `${new Date(snapshot.date_range_start).toLocaleDateString()} - ${new Date(snapshot.date_range_end).toLocaleDateString()}`;
    document.getElementById('overview-unique-pages').textContent = snapshot.unique_pages;
    document.getElementById('overview-sessions').textContent = snapshot.session_count;

    container.classList.remove('hidden');
}

// Handle delete snapshot
async function handleDeleteSnapshot() {
    if (!state.currentSnapshotId) return;

    const snapshotName = state.currentSnapshot?.snapshot_name || state.currentSnapshot?.file_name || 'this snapshot';

    if (!confirm(`Are you sure you want to delete "${snapshotName}"? This will also delete all associated events.`)) {
        return;
    }

    try {
        const { error } = await state.supabase
            .from('visitor_log_snapshots')
            .delete()
            .eq('id', state.currentSnapshotId);

        if (error) throw error;

        // Reset state
        state.currentSnapshotId = null;
        state.currentSnapshot = null;

        // Clear dropdown selection
        const selector = document.getElementById('snapshot-selector');
        if (selector) selector.value = '';

        // Disable delete button
        document.getElementById('delete-snapshot-btn').disabled = true;

        // Update active dataset card
        updateActiveDatasetCard(null);

        // Hide visualizations
        hideAllVisualizations();

        // Reload snapshots list
        await loadSnapshots();

        // Show success message (could be replaced with toast notification)
        console.log(`✅ Snapshot "${snapshotName}" deleted successfully`);

    } catch (error) {
        console.error('Error deleting snapshot:', error);
        alert('Error deleting snapshot: ' + error.message);
    }
}

// Load saved field mapping from localStorage
function loadSavedFieldMapping() {
    try {
        const saved = localStorage.getItem('visitorLogsFieldMapping');
        if (saved) {
            state.fieldMapping = JSON.parse(saved);
        }
    } catch (error) {
        console.error('Error loading saved mapping:', error);
    }
}

// ============================================================================
// VISUALIZATION FUNCTIONS
// ============================================================================

// Render session navigator
async function renderSessionNavigator(events) {
    const container = document.getElementById('sessions-navigator');
    const listContainer = document.getElementById('sessions-list');

    if (!container || !listContainer) return;

    // Load ALL comments (Frank + Maki) from blog_comments
    let comments = [];
    try {
        const { data, error } = await state.supabase
            .from('blog_comments')
            .select('comment_id, comment_date, post_url, comment_text, author_name, is_frank, is_maki')
            .or('is_frank.eq.true,is_maki.eq.true')
            .order('comment_date', { ascending: true });
        if (!error && data) {
            comments = data;
        }
    } catch (err) {
        console.error('Error loading comments for navigator:', err);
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
            const gapFromLastEvent = (commentTime - sessionEndTime) / (1000 * 60);

            // Include comment if it's within 60 minutes after the last event
            if (gapFromLastEvent >= 0 && gapFromLastEvent <= 60) {
                allActivity.push({
                    time: commentTime,
                    type: 'comment',
                    data: c
                });
                // Mark as assigned
                assignedComments.add(c.comment_id);
            }
        });

        // Sort by time
        allActivity.sort((a, b) => a.time - b.time);

        // Calculate duration using ONLY Frank's activities (events + Frank's comments)
        // This excludes Maki's comments from time calculations
        const frankActivity = allActivity.filter(a =>
            a.type === 'event' || (a.type === 'comment' && a.data.is_frank === true)
        );

        const startTime = frankActivity[0].time;
        const endTime = frankActivity[frankActivity.length - 1].time;
        const durationMinutes = Math.max(1, Math.round((endTime - startTime) / (1000 * 60)));

        // Check if session has comments
        const hasComment = allActivity.some(a => a.type === 'comment');

        // Get entry referral
        const entryReferral = firstEvent.referral_url || 'Direct';
        const entryDomain = entryReferral !== 'Direct' ? new URL(entryReferral).hostname : 'Direct';

        // Create session header
        const sessionDiv = document.createElement('div');
        sessionDiv.className = 'border border-dark-border rounded-lg overflow-hidden';

        const header = document.createElement('div');
        header.className = 'bg-dark-elevated p-3 cursor-pointer hover:bg-dark-border transition-colors flex items-center justify-between';
        header.innerHTML = `
            <div class="flex-1">
                <span class="text-white font-medium">Session ${sessionNum}</span>
                ${hasComment ? '<span class="ml-2">💬</span>' : ''}
                <span class="text-dark-muted text-sm ml-2">
                    ${new Date(firstEvent.timestamp).toLocaleString()}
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

        // Fetch blog posts and comments for this session's time range (async)
        const sessionStart = startTime.getTime();
        const sessionEnd = endTime.getTime() + (60 * 60 * 1000); // +1 hour buffer

        state.supabase
            .from('blog_posts')
            .select('post_id, title, url, published_at')
            .gte('published_at', new Date(sessionStart).toISOString())
            .lte('published_at', new Date(sessionEnd).toISOString())
            .then(({ data: blogPosts }) => {
                state.supabase
                    .from('blog_comments')
                    .select('comment_id, post_id, post_url, author_name, comment_text, comment_date, is_maki, is_frank')
                    .or('is_maki.eq.true,is_frank.eq.true')
                    .gte('comment_date', new Date(sessionStart).toISOString())
                    .lte('comment_date', new Date(sessionEnd).toISOString())
                    .then(({ data: blogComments }) => {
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

                        // Add blog comments - only ones that were assigned to this session
                        // Extract comment IDs from allActivity (which respects assignment tracking)
                        const assignedCommentIds = new Set(
                            allActivity
                                .filter(a => a.type === 'comment')
                                .map(a => a.data.comment_id)
                        );

                        if (blogComments) {
                            blogComments.forEach(comment => {
                                // Only include if this comment was assigned to this session
                                if (assignedCommentIds.has(comment.comment_id)) {
                                    allSessionEvents.push({
                                        timestamp: new Date(comment.comment_date),
                                        type: comment.is_maki ? 'maki_comment' : 'frank_comment',
                                        data: comment
                                    });
                                }
                            });
                        }

                        // Sort by timestamp
                        allSessionEvents.sort((a, b) => a.timestamp - b.timestamp);

                        // Clear and re-render
                        eventsList.innerHTML = '';

                        allSessionEvents.forEach(item => {
                            const eventDiv = document.createElement('div');
                            const time = item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                            if (item.type === 'page_visit') {
                                const event = item.data;
                                eventDiv.className = 'flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors';
                                let referralText = 'Direct';
                                if (event.referral_url) {
                                    try {
                                        referralText = new URL(event.referral_url).pathname;
                                    } catch (e) {
                                        referralText = event.referral_url;
                                    }
                                }
                                const title = event.landed_title || event.landed_url;

                                eventDiv.innerHTML = `
                                    <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                                    <div class="flex-1 min-w-0">
                                        <div class="text-white truncate">${escapeHtml(title)}</div>
                                        <div class="text-dark-muted text-xs truncate">← ${escapeHtml(referralText)}</div>
                                    </div>
                                `;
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

                                eventDiv.className = `flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors bg-${color} bg-opacity-10 border-l-2 border-${color}`;
                                eventDiv.innerHTML = `
                                    <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-center space-x-2">
                                            <span class="text-xs">💬</span>
                                            <a href="#" class="text-${color} hover:underline truncate blog-event-link" data-post-id="${comment.post_id}" data-comment-id="${comment.comment_id}">${label} commented</a>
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
            eventDiv.className = 'flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors';

            const time = new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            let referralText = 'Direct';
            if (event.referral_url) {
                try {
                    referralText = new URL(event.referral_url).pathname;
                } catch (e) {
                    referralText = event.referral_url;
                }
            }
            const title = event.landed_title || event.landed_url;

            eventDiv.innerHTML = `
                <span class="text-dark-muted w-16 flex-shrink-0">${time}</span>
                <div class="flex-1 min-w-0">
                    <div class="text-white truncate">${escapeHtml(title)}</div>
                    <div class="text-dark-muted text-xs truncate">← ${escapeHtml(referralText)}</div>
                </div>
            `;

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
}

// Render events table (with blog posts/comments merged)
async function renderEventsTable(events) {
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

            const timestamp = event.timestamp.toLocaleString();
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

// Render simple bar chart: events and sessions per day
function renderTimeline(events) {
    const container = document.getElementById('activity-timeline-container');
    const canvas = document.getElementById('timeline-chart');

    if (!container || !canvas) return;

    // Group events by day
    const dailyStats = {};

    events.forEach(event => {
        const date = event.date || new Date(event.timestamp).toISOString().split('T')[0];

        if (!dailyStats[date]) {
            dailyStats[date] = {
                events: 0,
                sessions: new Set()
            };
        }

        dailyStats[date].events++;
        if (event.session_number) {
            dailyStats[date].sessions.add(event.session_number);
        }
    });

    // Sort dates and prepare chart data
    const sortedDates = Object.keys(dailyStats).sort();
    const labels = sortedDates.map(date => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    const eventsData = sortedDates.map(date => dailyStats[date].events);
    const sessionsData = sortedDates.map(date => dailyStats[date].sessions.size);

    // Destroy existing chart if any
    if (canvas.chart) {
        canvas.chart.destroy();
    }

    // Create new bar chart
    const ctx = canvas.getContext('2d');
    canvas.chart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Events',
                    data: eventsData,
                    backgroundColor: '#66D9EF',
                    borderColor: '#66D9EF',
                    borderWidth: 1
                },
                {
                    label: 'Sessions',
                    data: sessionsData,
                    backgroundColor: '#F92672',
                    borderColor: '#F92672',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    labels: {
                        color: '#CCCCCC',
                        font: { size: 12 }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${context.parsed.y}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: 'Date',
                        color: '#858585'
                    },
                    ticks: {
                        color: '#858585'
                    },
                    grid: {
                        color: '#4A4A4F'
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Count',
                        color: '#858585'
                    },
                    ticks: {
                        color: '#858585',
                        stepSize: 5
                    },
                    grid: {
                        color: '#4A4A4F'
                    },
                    beginAtZero: true
                }
            }
        }
    });

    // Set canvas height
    canvas.style.height = '300px';

    container.classList.remove('hidden');
}

// Render daily time spent chart
// DISABLED: renderDailyTimeSpent - was broken and too large
// async function renderDailyTimeSpent(events) { ... }

// Escape HTML to prevent XSS
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Parse timestamp with timezone awareness (proper IANA timezone support)
function parseTimestampWithTimezone(timestampStr, timezone = 'America/Chicago') {
    if (!timestampStr) return timestampStr;

    // If timestamp already has timezone info (Z, +, or T with offset), return as-is
    if (timestampStr.includes('Z') || (timestampStr.includes('T') && (timestampStr.includes('+') || timestampStr.includes('-')))) {
        return timestampStr;
    }

    try {
        // Handle various CSV timestamp formats:
        // "YYYY-MM-DD HH:MM:SS"
        // "YYYY-MM-DD HH:MM"
        // "MM/DD/YYYY HH:MM:SS"
        // "MM/DD/YYYY HH:MM"

        let normalized = timestampStr.trim();

        // Normalize date separators to dashes
        normalized = normalized.replace(/\//g, '-');

        // Check if we have seconds or not
        const hasSeconds = (normalized.match(/:/g) || []).length === 2;

        // Parse the timestamp string
        let dateTimeParts;
        if (normalized.includes(' ')) {
            dateTimeParts = normalized.split(' ');
        } else {
            // No space separator, try to split on T
            dateTimeParts = normalized.split('T');
        }

        if (dateTimeParts.length !== 2) {
            console.warn(`Unexpected timestamp format: ${timestampStr}`);
            return timestampStr;
        }

        let [datePart, timePart] = dateTimeParts;

        // Ensure we have seconds
        if (!hasSeconds) {
            timePart += ':00';
        }

        // Convert MM-DD-YYYY to YYYY-MM-DD if needed
        const dateParts = datePart.split('-');
        if (dateParts.length === 3 && dateParts[0].length <= 2) {
            // MM-DD-YYYY format
            datePart = `${dateParts[2]}-${dateParts[0].padStart(2, '0')}-${dateParts[1].padStart(2, '0')}`;
        }

        // Create an ISO-like string
        const isoLike = `${datePart}T${timePart}`;

        // Parse the date assuming it's in the specified timezone
        // Create a formatter for the timezone
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });

        // Parse the timestamp as if it's in the local timezone
        const localDate = new Date(isoLike);

        if (isNaN(localDate.getTime())) {
            console.warn(`Invalid timestamp format: ${timestampStr}`);
            return timestampStr;
        }

        // Get the offset for the specified timezone at this date
        // This properly handles DST
        const utcDate = new Date(localDate.toLocaleString('en-US', { timeZone: 'UTC' }));
        const tzDate = new Date(localDate.toLocaleString('en-US', { timeZone: timezone }));
        const offset = utcDate.getTime() - tzDate.getTime();

        // Apply the offset to get the correct UTC time
        const correctedDate = new Date(localDate.getTime() - offset);

        return correctedDate.toISOString();
    } catch (error) {
        console.error(`Error parsing timestamp "${timestampStr}" with timezone "${timezone}":`, error);
        return timestampStr;
    }
}

// ============================================================================
// FRANK COMMENTS TRACKING
// ============================================================================

// ============================================================================
// TIME ESTIMATION HELPERS
// ============================================================================

// Extract domain from URL
function extractDomain(url) {
    try {
        const urlObj = new URL(url);
        return urlObj.hostname;
    } catch {
        return null;
    }
}

// Get last page type for time adjustment
function getLastPageType(url) {
    if (!url) return 'unknown';

    const urlLower = url.toLowerCase();

    // Home or category pages
    if (urlLower.includes('/category/') ||
        urlLower.endsWith('.com/') ||
        urlLower.endsWith('.com')) {
        return 'home-category';
    }

    // Static pages
    if (urlLower.includes('/about') ||
        urlLower.includes('/media')) {
        return 'static';
    }

    // Latest comments page
    if (urlLower.includes('/latest-comments')) {
        return 'latest-comments';
    }

    // Individual post/comment
    if (urlLower.includes('/comment-') ||
        urlLower.match(/\/\d{4}\/\d{2}\//)) {
        return 'post-comment';
    }

    return 'unknown';
}

// Get time adjustment for last page
function getLastPageAdjustment(pageType) {
    const adjustments = {
        'home-category': 0,
        'static': 1,
        'latest-comments': 2,
        'post-comment': 5,
        'unknown': 0
    };
    return adjustments[pageType] || 0;
}

// Calculate daily time summary with enhanced algorithm
async function calculateDailySummary() {
    if (!state.currentSnapshotId) {
        alert('Please select a snapshot first');
        return;
    }

    const summaryContainer = document.getElementById('daily-summary-container');
    const tbody = document.getElementById('daily-summary-body');

    if (!tbody) return;

    try {
        // Load all events for current snapshot
        const { data: events, error: eventsError } = await state.supabase
            .from('visitor_log_events')
            .select('*')
            .eq('snapshot_id', state.currentSnapshotId)
            .order('timestamp', { ascending: true });

        if (eventsError) throw eventsError;

        // Load all Frank comments
        const { data: comments, error: commentsError } = await state.supabase
            .from('frank_comments')
            .select('*')
            .order('comment_timestamp', { ascending: true });

        if (commentsError) throw commentsError;

        // Enhanced sessionization with comments
        const { events: sessionizedEvents, comments: sessionizedComments } = detectSessions(events, comments);

        // Merge all sessionized activity for session grouping
        const allSessionActivity = [
            ...sessionizedEvents.map(e => ({ ...e, type: 'page_visit', timestamp: e.timestamp })),
            ...sessionizedComments.map(c => ({ ...c, type: 'comment', timestamp: c.comment_timestamp }))
        ].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        // Group all activity by session
        const sessions = {};
        allSessionActivity.forEach(activity => {
            const sessionNum = activity.session_number;
            if (!sessions[sessionNum]) {
                sessions[sessionNum] = [];
            }
            sessions[sessionNum].push(activity);
        });

        // Calculate time for each session
        const dailyData = {};

        Object.values(sessions).forEach(sessionActivities => {
            if (sessionActivities.length === 0) return;

            const firstActivity = sessionActivities[0];
            const lastActivity = sessionActivities[sessionActivities.length - 1];

            // Get date from first activity (handle both page_visit and comment)
            const dateKey = firstActivity.date || firstActivity.comment_timestamp?.split('T')[0] ||
                           new Date(firstActivity.timestamp).toISOString().split('T')[0];

            if (!dailyData[dateKey]) {
                dailyData[dateKey] = {
                    sessions: 0,
                    comments: 0,
                    totalMinutes: 0,
                    pageViews: 0
                };
            }

            dailyData[dateKey].sessions++;

            // Count page views and comments
            const pageViews = sessionActivities.filter(a => a.type === 'page_visit').length;
            const commentCount = sessionActivities.filter(a => a.type === 'comment').length;

            dailyData[dateKey].pageViews += pageViews;
            dailyData[dateKey].comments += commentCount;

            // Calculate session time from first to last activity
            const startTime = new Date(firstActivity.timestamp);
            const endTime = new Date(lastActivity.timestamp);
            let sessionMinutes = (endTime - startTime) / (1000 * 60);

            // If session ends with a page visit (not a comment), add last-page adjustment
            if (lastActivity.type === 'page_visit') {
                const lastPageType = getLastPageType(lastActivity.landed_url);
                const adjustment = getLastPageAdjustment(lastPageType);
                sessionMinutes += adjustment;
            }

            dailyData[dateKey].totalMinutes += Math.max(0, sessionMinutes);
        });

        // Format output
        const sortedDates = Object.keys(dailyData).sort().reverse();

        if (sortedDates.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="analytics-table-td text-center text-dark-muted">No data available</td></tr>';
            summaryContainer.classList.remove('hidden');
            return;
        }

        tbody.innerHTML = sortedDates.map(date => {
            const data = dailyData[date];
            const hours = Math.floor(data.totalMinutes / 60);
            const minutes = Math.round(data.totalMinutes % 60);
            const timeDisplay = hours > 0
                ? `${hours}h ${minutes}m`
                : `${minutes}m`;

            return `
                <tr>
                    <td class="analytics-table-td">${date}</td>
                    <td class="analytics-table-td-center">${data.sessions}</td>
                    <td class="analytics-table-td-center">${data.comments > 0 ? '💬 ' : ''}${data.comments}</td>
                    <td class="analytics-table-td-center font-medium text-brand-green">${timeDisplay}</td>
                    <td class="analytics-table-td-center">${data.pageViews}</td>
                </tr>
            `;
        }).join('');

        summaryContainer.classList.remove('hidden');
    } catch (err) {
        console.error('Error calculating daily summary:', err);
        tbody.innerHTML = '<tr><td colspan="5" class="analytics-table-td text-center text-error">Error calculating summary</td></tr>';
        summaryContainer.classList.remove('hidden');
    }
}

// ============================================================================
// BLOG POSTS
// ============================================================================

// Blog posts and comment functions moved to ./visitor-logs/blog-content.js

// ============================================================================
// AUTHOR NAME MAPPINGS
// ============================================================================

// Load author name mappings
async function loadAuthorMappings() {
    try {
        const { data, error } = await state.supabase
            .from('author_name_mappings')
            .select('*')
            .order('person_type', { ascending: true });

        if (error) throw error;

        const makiNames = data?.filter(m => m.person_type === 'maki') || [];
        const frankNames = data?.filter(m => m.person_type === 'frank') || [];

        // Update data source card count
        const countDisplay = document.getElementById('author-mappings-count');
        if (countDisplay) {
            const total = data?.length || 0;
            countDisplay.textContent = `${total} names mapped (${makiNames.length} Maki, ${frankNames.length} Frank)`;
        }

        renderAuthorNames('maki-names-list', makiNames);
        renderAuthorNames('frank-names-list', frankNames);
    } catch (err) {
        console.error('Error loading author mappings:', err);
    }
}

// Render author names list
function renderAuthorNames(containerId, names) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (names.length === 0) {
        container.innerHTML = '<p class="text-dark-muted text-sm">No names mapped yet</p>';
        return;
    }

    container.innerHTML = names.map(mapping => `
        <div class="flex items-center justify-between bg-dark-elevated px-3 py-2 rounded-lg">
            <span class="text-white text-sm">${escapeHtml(mapping.author_name)}</span>
            <button onclick="deleteAuthorMapping('${mapping.id}')" class="text-error hover:text-red-400 transition-colors">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
            </button>
        </div>
    `).join('');
}

// Add author name mapping
async function addAuthorMapping(name, personType) {
    if (!name || !name.trim()) {
        alert('Please enter a name');
        return;
    }

    try {
        const { error } = await state.supabase
            .from('author_name_mappings')
            .insert({
                author_name: name.trim(),
                person_type: personType,
            });

        if (error) {
            if (error.code === '23505') {
                alert('This name is already mapped');
            } else {
                throw error;
            }
            return;
        }

        // Reload mappings
        await loadAuthorMappings();

        // Re-process any existing comments with this name
        await reprocessCommentsByAuthor(name.trim(), personType);

        console.log('Author mapping added successfully');
    } catch (err) {
        console.error('Error adding author mapping:', err);
        alert('Error adding mapping: ' + err.message);
    }
}

// Delete author mapping (exposed globally)
window.deleteAuthorMapping = async function(mappingId) {
    if (!confirm('Remove this name mapping?')) return;

    try {
        const { error } = await state.supabase
            .from('author_name_mappings')
            .delete()
            .eq('id', mappingId);

        if (error) throw error;

        await loadAuthorMappings();
    } catch (err) {
        console.error('Error deleting mapping:', err);
        alert('Error deleting mapping');
    }
};

// Re-process blog comments for a specific author
async function reprocessCommentsByAuthor(authorName, personType) {
    try {
        const updateData = {
            is_maki: personType === 'maki',
            is_frank: personType === 'frank',
        };

        await state.supabase
            .from('blog_comments')
            .update(updateData)
            .ilike('author_name', authorName);

        console.log(`Re-processed comments for ${authorName}`);
    } catch (err) {
        console.error('Error re-processing comments:', err);
    }
}

// Initialize author mapping UI
function initializeAuthorMappings() {
    // Author mappings are now inline in card #5 - no scrolling needed

    const addMakiBtn = document.getElementById('add-maki-name-btn');
    const addFrankBtn = document.getElementById('add-frank-name-btn');
    const makiInput = document.getElementById('new-maki-name');
    const frankInput = document.getElementById('new-frank-name');

    if (addMakiBtn && makiInput) {
        addMakiBtn.addEventListener('click', async () => {
            await addAuthorMapping(makiInput.value, 'maki');
            makiInput.value = '';
        });
        makiInput.addEventListener('keypress', async (e) => {
            if (e.key === 'Enter') {
                await addAuthorMapping(makiInput.value, 'maki');
                makiInput.value = '';
            }
        });
    }

    if (addFrankBtn && frankInput) {
        addFrankBtn.addEventListener('click', async () => {
            await addAuthorMapping(frankInput.value, 'frank');
            frankInput.value = '';
        });
        frankInput.addEventListener('keypress', async (e) => {
            if (e.key === 'Enter') {
                await addAuthorMapping(frankInput.value, 'frank');
                frankInput.value = '';
            }
        });
    }

    // Load initial mappings
    loadAuthorMappings();
}

// ============================================================================
// COMMENT SCRAPING
// ============================================================================

let wpCommentsPollInterval = null;

// WordPress sync functions moved to ./visitor-logs/wordpress-sync.js

// Load comment statistics
async function loadCommentStats() {
    try {
        const { data, error } = await state.supabase
            .from('blog_comments')
            .select('is_maki, is_frank');

        if (error) throw error;

        const total = data?.length || 0;
        const maki = data?.filter(c => c.is_maki).length || 0;
        const frank = data?.filter(c => c.is_frank).length || 0;
        const unmatched = data?.filter(c => !c.is_maki && !c.is_frank).length || 0;

        // Update card #3 display elements
        const makiDisplay = document.getElementById('maki-comments-display');
        const frankDisplay = document.getElementById('frank-comments-display');
        const unmatchedDisplay = document.getElementById('unmatched-authors-display');

        if (makiDisplay) makiDisplay.textContent = `${maki} Maki`;
        if (frankDisplay) frankDisplay.textContent = `${frank} Frank`;
        if (unmatchedDisplay) unmatchedDisplay.textContent = `${unmatched} Unmatched`;

        // Also update old IDs if they exist (for backwards compatibility)
        const oldComments = document.getElementById('comments-found');
        const oldMaki = document.getElementById('maki-comments-count');
        const oldFrank = document.getElementById('frank-comments-count');
        const oldUnmatched = document.getElementById('unmatched-authors-count');

        if (oldComments) oldComments.textContent = total;
        if (oldMaki) oldMaki.textContent = maki;
        if (oldFrank) oldFrank.textContent = frank;
        if (oldUnmatched) oldUnmatched.textContent = unmatched;
    } catch (err) {
        console.error('Error loading comment stats:', err);
    }
}

// Load unmatched authors
async function loadUnmatchedAuthors() {
    try {
        const { data, error } = await state.supabase
            .from('blog_comments')
            .select('author_name')
            .eq('is_maki', false)
            .eq('is_frank', false);

        if (error) throw error;

        // Count occurrences
        const authorCounts = {};
        data?.forEach(comment => {
            const name = comment.author_name;
            authorCounts[name] = (authorCounts[name] || 0) + 1;
        });

        const unmatchedList = document.getElementById('unmatched-authors-list-new');
        const unmatchedPanel = document.getElementById('unmatched-authors-panel-new');

        if (!unmatchedList || !unmatchedPanel) {
            console.log('Unmatched authors elements not found, skipping update');
            return;
        }

        if (Object.keys(authorCounts).length === 0) {
            unmatchedPanel.classList.add('hidden');
            return;
        }

        unmatchedPanel.classList.remove('hidden');

        unmatchedList.innerHTML = Object.entries(authorCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => `
                <div class="flex items-center justify-between bg-dark-surface px-3 py-2 rounded-lg border border-dark-border">
                    <div>
                        <span class="text-white font-medium">${escapeHtml(name)}</span>
                        <span class="text-dark-muted text-sm ml-2">(${count} comment${count > 1 ? 's' : ''})</span>
                    </div>
                    <div class="flex space-x-2">
                        <button data-author="${escapeHtml(name)}" class="map-to-maki-btn px-3 py-1 bg-brand-purple hover:bg-purple-600 text-white text-xs rounded transition-colors">
                            Map to Maki
                        </button>
                        <button data-author="${escapeHtml(name)}" class="map-to-frank-btn px-3 py-1 bg-brand-blue hover:bg-blue-600 text-white text-xs rounded transition-colors">
                            Map to Frank
                        </button>
                    </div>
                </div>
            `).join('');
    } catch (err) {
        console.error('Error loading unmatched authors:', err);
    }
}

// Map author to Maki (exposed globally)
window.mapToMaki = async function(authorName) {
    await addAuthorMapping(authorName, 'maki');
    await loadUnmatchedAuthors();
    await loadCommentStats();
};

// Map author to Frank (exposed globally)
window.mapToFrank = async function(authorName) {
    await addAuthorMapping(authorName, 'frank');
    await loadUnmatchedAuthors();
    await loadCommentStats();
};

// ============================================================================
// WORDPRESS POSTS SYNC (Edge Function via REST API)
// ============================================================================

let wpPostsPollInterval = null;


// Initialize scraping UI
function initializeScrapingUI() {
    console.log('Setting up scraping button event listeners...');

    // View blog data button
    const viewBlogDataBtn = document.getElementById('view-blog-data-btn');
    if (viewBlogDataBtn) {
        viewBlogDataBtn.addEventListener('click', toggleBlogDataView);
        console.log('View blog data button wired');
    }

    // Timezone toggle buttons
    const tzPtBtn = document.getElementById('blog-tz-pt');
    const tzCtBtn = document.getElementById('blog-tz-ct');
    if (tzPtBtn && tzCtBtn) {
        tzPtBtn.addEventListener('click', () => setBlogTimezone('America/Los_Angeles', tzPtBtn, tzCtBtn));
        tzCtBtn.addEventListener('click', () => setBlogTimezone('America/Chicago', tzCtBtn, tzPtBtn));
        console.log('Blog timezone toggle buttons wired');
    }

    // Unmatched authors - use event delegation instead of inline onclick
    document.addEventListener('click', async (e) => {
        if (e.target.closest('.map-to-maki-btn')) {
            const authorName = e.target.closest('.map-to-maki-btn').dataset.author;
            await mapToMaki(authorName);
        } else if (e.target.closest('.map-to-frank-btn')) {
            const authorName = e.target.closest('.map-to-frank-btn').dataset.author;
            await mapToFrank(authorName);
        }
    });
}

// Set blog timezone and refresh display
function setBlogTimezone(timezone, activeBtn, inactiveBtn) {
    // Update global state
    globalState.selectedTimezone = timezone;

    // Update button styles
    activeBtn.classList.add('bg-brand-blue', 'text-white');
    activeBtn.classList.remove('text-dark-text');
    inactiveBtn.classList.remove('bg-brand-blue', 'text-white');
    inactiveBtn.classList.add('text-dark-text');

    // Reload posts with comments if visible
    const viewDiv = document.getElementById('blog-data-view');
    if (viewDiv && !viewDiv.classList.contains('hidden')) {
        loadPostsWithComments();
    }
}

// Navigate to blog post/comment in accordion
async function navigateToBlogPost(postId, commentId = null) {
    // Switch to data collection section
    const dataCollectionSection = document.querySelector('[id*="data-collection"]') || document.querySelector('section:has(#blog-data-view)');
    if (dataCollectionSection) {
        // Hide all sections
        document.querySelectorAll('section[id$="-section"]').forEach(s => s.classList.add('hidden'));
        // Show data collection section (find parent section)
        const section = document.getElementById('data-collection-section');
        if (section) section.classList.remove('hidden');
    }

    // Ensure blog data view is visible
    const viewDiv = document.getElementById('blog-data-view');
    const viewBtn = document.getElementById('view-blog-data-btn');

    if (viewDiv && viewDiv.classList.contains('hidden')) {
        // Load and show the view
        viewDiv.classList.remove('hidden');
        if (viewBtn) {
            viewBtn.querySelector('span').textContent = 'Hide Posts & Comments';
        }
        await loadPostsWithComments();
    }

    // Find and expand the accordion for this post
    setTimeout(() => {
        const postAccordion = document.querySelector(`[data-post-id="${postId}"]`);
        if (postAccordion) {
            // Expand if not already expanded
            const contentContainer = postAccordion.nextElementSibling;
            if (contentContainer && contentContainer.classList.contains('hidden')) {
                postAccordion.click();
            }

            // Scroll to the post
            postAccordion.scrollIntoView({ behavior: 'smooth', block: 'center' });

            // If commentId provided, scroll to that comment after content loads
            if (commentId) {
                setTimeout(() => {
                    // Find comment by looking for the comment text/author
                    // This is a simplified approach - could be enhanced
                    contentContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 500);
            }
        }
    }, 300);
}
// ============================================================================
// COMBINED BLOG DATA SYNC & VIEW
// ============================================================================

// Wrapper for WordPress sync - delegates to wordpress-sync.js module
async function autoSyncWordPressData(snapshotId) {
    return await autoSyncWP(snapshotId, recalculateSessionsForSnapshot, loadBlogPosts);
}
// Toggle blog data view
async function toggleBlogDataView() {
    const viewDiv = document.getElementById('blog-data-view');
    const btn = document.getElementById('view-blog-data-btn');

    if (!viewDiv) return;

    if (viewDiv.classList.contains('hidden')) {
        // Show and load data
        viewDiv.classList.remove('hidden');
        btn.querySelector('span').textContent = 'Hide Posts & Comments';
        await loadPostsWithComments();
    } else {
        // Hide
        viewDiv.classList.add('hidden');
        btn.querySelector('span').textContent = 'View Posts & Comments';
    }
}

// Load posts with comments (accordion view)
async function loadPostsWithComments() {
    const container = document.getElementById('posts-with-comments-list');
    if (!container) return;

    try {
        // Fetch all blog posts with comment counts
        const { data: posts, error: postsError } = await state.supabase
            .from('blog_posts')
            .select('*')
            .order('published_at', { ascending: false });

        if (postsError) throw postsError;

        if (!posts || posts.length === 0) {
            container.innerHTML = '<p class="text-dark-muted text-sm">No blog posts found. Sync blog data first.</p>';
            return;
        }

        // Render posts as accordion
        container.innerHTML = posts.map(post => {
            const contentDiv = document.createElement('div');
            contentDiv.innerHTML = post.content || '';
            const postContentEncoded = btoa(unescape(encodeURIComponent(post.content || '')));

            return `
            <div class="border border-dark-border rounded-lg overflow-hidden">
                <button class="post-accordion-btn w-full text-left px-4 py-3 bg-dark-surface hover:bg-dark-elevated transition-colors flex items-center justify-between" data-post-id="${post.post_id}" data-content="${postContentEncoded}">
                    <div class="flex-1">
                        <h5 class="text-white font-medium">${escapeHtml(post.title)}</h5>
                        <p class="text-dark-muted text-xs mt-1">
                            ${escapeHtml(post.author || 'Unknown')} • ${DateUtils.formatDateWithTimezone(post.published_at, globalState.selectedTimezone)} •
                            <span class="text-brand-blue">${post.comment_count || 0} comments</span>
                        </p>
                    </div>
                    <svg class="w-5 h-5 text-dark-muted transform transition-transform post-accordion-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                </button>
                <div class="post-content-container hidden px-4 py-3 bg-dark-elevated border-t border-dark-border">
                    <p class="text-dark-muted text-sm">Loading...</p>
                </div>
            </div>
            `;
        }).join('');

        // Add click handlers for accordion
        container.querySelectorAll('.post-accordion-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const postId = btn.dataset.postId;
                const postContentEncoded = btn.dataset.content;
                const postContent = decodeURIComponent(escape(atob(postContentEncoded)));
                const contentContainer = btn.nextElementSibling;
                const icon = btn.querySelector('.post-accordion-icon');

                if (contentContainer.classList.contains('hidden')) {
                    // Expand and load post content + comments
                    contentContainer.classList.remove('hidden');
                    icon.style.transform = 'rotate(180deg)';
                    await loadPostContentAndComments(postId, postContent, contentContainer);
                } else {
                    // Collapse
                    contentContainer.classList.add('hidden');
                    icon.style.transform = 'rotate(0deg)';
                }
            });
        });

    } catch (err) {
        console.error('Error loading posts with comments:', err);
        container.innerHTML = '<p class="text-error text-sm">Error loading data</p>';
    }
}

// Load post content and comments
async function loadPostContentAndComments(postId, postContent, container) {
    try {
        // Display full post content with HTML formatting
        let html = '<div class="space-y-4">';

        if (postContent) {
            html += `
                <div class="bg-dark-surface p-4 rounded-lg border border-dark-border">
                    <h4 class="text-white font-medium mb-3">Post Content</h4>
                    <div class="text-dark-text prose prose-invert max-w-none blog-post-content">${postContent}</div>
                </div>
            `;
        }

        // Load comments
        const { data: comments, error } = await state.supabase
            .from('blog_comments')
            .select('*')
            .eq('post_id', postId)
            .order('comment_date', { ascending: true });

        if (error) throw error;

        html += '<div class="bg-dark-surface p-4 rounded-lg border border-dark-border">';
        html += `<h4 class="text-white font-medium mb-3">Comments (${comments?.length || 0})</h4>`;

        if (!comments || comments.length === 0) {
            html += '<p class="text-dark-muted text-sm">No comments yet</p>';
        } else {
            html += '<div class="space-y-3">' + comments.map(comment => {
                const badge = comment.is_maki ? '<span class="px-2 py-0.5 bg-brand-purple text-white text-xs rounded">Maki</span>' :
                             comment.is_frank ? '<span class="px-2 py-0.5 bg-brand-blue text-white text-xs rounded">Frank</span>' :
                             '<span class="px-2 py-0.5 bg-warning text-black text-xs rounded">Unmatched</span>';

                const parentIndicator = comment.parent_comment_id ? '<span class="text-dark-muted text-xs">↳ Reply</span>' : '';

                return `
                    <div class="pl-${comment.parent_comment_id ? '6' : '0'} border-l-2 ${comment.parent_comment_id ? 'border-dark-border' : 'border-transparent'}">
                        <div class="bg-dark-bg p-3 rounded-lg">
                            <div class="flex items-center justify-between mb-2">
                                <div class="flex items-center space-x-2">
                                    ${badge}
                                    <span class="text-white text-sm font-medium">${escapeHtml(comment.author_name)}</span>
                                    ${parentIndicator}
                                </div>
                                <span class="text-dark-muted text-xs">${DateUtils.formatDateWithTimezone(comment.comment_date, globalState.selectedTimezone)}</span>
                            </div>
                            <div class="text-dark-text text-sm prose prose-invert max-w-none blog-comment-content">${comment.comment_text}</div>
                        </div>
                    </div>
            `;
        }).join('') + '</div>';
        }

        html += '</div>'; // Close comments container
        html += '</div>'; // Close main container

        container.innerHTML = html;

    } catch (err) {
        console.error('Error loading post content and comments:', err);
        container.innerHTML = '<p class="text-error text-sm">Error loading content</p>';
    }
}
