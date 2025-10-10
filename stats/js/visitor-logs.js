// Visitor Logs Module - MVP Core Functions
// Handles CSV upload, field mapping, session detection, and storage

import supabaseConfig from '../../js/supabase-config.js';
import { DateUtils } from '../../shared/utils.js';
import { state as globalState } from './utils.js';
import { autoSyncWordPressData as autoSyncWP } from './visitor-logs/wordpress-sync.js';
import { initializeBlogContent, loadBlogPosts, loadCommentsList, viewPostDetails, initializeAuthorMappings, loadAuthorMappings, loadCommentStats, loadUnmatchedAuthors } from './visitor-logs/blog-content.js';
import { renderSessionNavigator, renderEventsTable, hideAllVisualizations, showOverview } from './visitor-logs/session-ui.js';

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
const ENHANCED_SESSION_GAP_MINUTES = 90; // Session gap set to 90 minutes (1.5 hours)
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

    // Expose blog functions globally for onclick handlers
    window.blogContent = { viewPostDetails, loadBlogPosts, loadCommentsList };

    // Load data source statuses
    console.log('Loading data source statuses...');
    await loadDataSourceStatuses();

    console.log('=== Visitor Logs Module Core Initialization Complete ===');

    // Defer UI initialization to ensure DOM is ready
    setTimeout(() => {
        // Initialize author mappings UI (from blog-content.js)
        console.log('Initializing author mappings...');
        initializeAuthorMappings();

        // Initialize scraping UI (toggleBlogDataView and timezone handlers)
        console.log('Initializing scraping UI...');
        initializeScrapingUI();

        // Load comment stats
        console.log('Loading comment stats...');
        loadCommentStats();

        // Load unmatched authors
        console.log('Loading unmatched authors...');
        loadUnmatchedAuthors();

        console.log('=== Visitor Logs Module Full Initialization Complete ===');
    }, 0);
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

            // Update all data source statuses after sync
            const { count: postsCount } = await state.supabase
                .from('blog_posts').select('*', { count: 'exact', head: true });
            await updateDataSourceStatus('blog_posts', postsCount || 0, 'Synced');

            const { count: commentsCount } = await state.supabase
                .from('blog_comments').select('*', { count: 'exact', head: true });
            await updateDataSourceStatus('blog_comments', commentsCount || 0, 'Synced');

            const { count: frankCount } = await state.supabase
                .from('blog_comments').select('*', { count: 'exact', head: true })
                .eq('is_frank', true);
            await updateDataSourceStatus('frank_comments', frankCount || 0, 'Synced');

            // Reload snapshots dropdown to refresh session counts
            await loadSnapshots();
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

    console.log('Analysis calculated for snapshot:', state.currentSnapshotId);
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

        // Update all data source statuses after sync
        const { count: postsCount } = await state.supabase
            .from('blog_posts').select('*', { count: 'exact', head: true });
        await updateDataSourceStatus('blog_posts', postsCount || 0, 'Synced');

        const { count: commentsCount } = await state.supabase
            .from('blog_comments').select('*', { count: 'exact', head: true });
        await updateDataSourceStatus('blog_comments', commentsCount || 0, 'Synced');

        const { count: frankCount } = await state.supabase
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

// ============================================================================
// SESSION DETECTION HELPERS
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

// Normalize timestamp from CSV and convert to UTC for consistent storage
// Handles various CSV formats (MM/DD/YYYY or YYYY-MM-DD, with/without seconds)
// Converts from source timezone (CT/PT/ET/MT) to UTC for database consistency
// NOTE: Uses standard time offsets (CST/PST/EST/MST) - does NOT handle DST automatically
// For DST periods, times may be off by 1 hour. For precise DST handling, use a library like date-fns-tz
function normalizeTimestampWithTimezone(timestampStr, sourceTimezone = 'America/Chicago') {
    if (!timestampStr) return timestampStr;

    // If already ISO format with timezone, return as-is
    if (timestampStr.includes('Z') || (timestampStr.includes('T') && timestampStr.match(/[+-]\d{2}:\d{2}$/))) {
        return timestampStr;
    }

    try {
        let normalized = timestampStr.trim();

        // Normalize date separators: MM/DD/YYYY → MM-DD-YYYY
        normalized = normalized.replace(/\//g, '-');

        // Check if we have seconds
        const hasSeconds = (normalized.match(/:/g) || []).length === 2;

        // Split date and time parts
        let dateTimeParts;
        if (normalized.includes(' ')) {
            dateTimeParts = normalized.split(' ');
        } else if (normalized.includes('T')) {
            dateTimeParts = normalized.split('T');
        } else {
            console.warn(`Unexpected timestamp format: ${timestampStr}`);
            return timestampStr;
        }

        if (dateTimeParts.length !== 2) {
            console.warn(`Cannot parse timestamp: ${timestampStr}`);
            return timestampStr;
        }

        let [datePart, timePart] = dateTimeParts;

        // Add seconds if missing
        if (!hasSeconds) {
            timePart += ':00';
        }

        // Convert MM-DD-YYYY to YYYY-MM-DD if needed
        const dateParts = datePart.split('-');
        if (dateParts.length === 3 && dateParts[0].length <= 2) {
            // MM-DD-YYYY format, convert to YYYY-MM-DD
            datePart = `${dateParts[2]}-${dateParts[0].padStart(2, '0')}-${dateParts[1].padStart(2, '0')}`;
        } else if (dateParts.length === 3) {
            // Already YYYY-MM-DD, ensure zero-padding
            datePart = `${dateParts[0]}-${dateParts[1].padStart(2, '0')}-${dateParts[2].padStart(2, '0')}`;
        }

        // Create a local datetime string (not yet timezone-aware)
        const localDateTime = `${datePart}T${timePart}`;

        // If source is already UTC, we're done
        if (sourceTimezone === 'UTC') {
            return `${localDateTime}.000Z`;
        }

        // Parse as local time in the source timezone and convert to UTC
        // Use a trick: create date assuming UTC, then adjust for timezone offset
        const date = new Date(localDateTime + 'Z'); // Temporarily treat as UTC

        // Get the offset for the source timezone at this date
        // Note: This is an approximation - for precise handling we'd need a library
        const timezoneOffsets = {
            'America/Chicago': -6,    // CT (CST) - NOTE: This doesn't handle DST!
            'America/Los_Angeles': -8, // PT (PST)
            'America/New_York': -5,    // ET (EST)
            'America/Denver': -7       // MT (MST)
        };

        const offset = timezoneOffsets[sourceTimezone];
        if (offset === undefined) {
            console.warn(`Unknown timezone: ${sourceTimezone}, treating as UTC`);
            return `${localDateTime}.000Z`;
        }

        // Adjust: if local time is 14:00 CT (UTC-6), UTC time is 20:00
        // So we ADD the offset hours (since offset is negative)
        date.setHours(date.getHours() - offset);

        return date.toISOString();

    } catch (error) {
        console.error(`Error normalizing timestamp "${timestampStr}":`, error);
        return timestampStr; // Return original on error
    }
}

// Extract post slug from URL for matching comments to posts
// Example: https://secretblog.shubadub.com/2025/09/02/life-update-for-august/comment-page-1/
//       -> "life-update-for-august"
// Handles URL encoding and emoji normalization
function extractPostSlug(url) {
    if (!url) return null;
    const match = url.match(/\/(\d{4})\/(\d{2})\/(\d{2})\/([^\/]+)/);
    if (!match) return null;

    let slug = match[4];

    // Decode URL encoding (handles %f0%9f%8e%89 -> emoji)
    try {
        slug = decodeURIComponent(slug);
    } catch (e) {
        // If decode fails, use as-is
    }

    // Normalize: remove emojis and special chars, keep only alphanumeric and hyphens
    slug = slug.replace(/[^\w-]/g, '-');

    // Collapse multiple hyphens into one
    slug = slug.replace(/-+/g, '-');

    // Trim hyphens from start/end
    slug = slug.replace(/^-+|-+$/g, '');

    return slug.toLowerCase();
}

// Detect sessions from events
// Enhanced session detection with franklisk.com referral, 60min gap, and tiered comment assignment
function detectSessions(events, comments = []) {
    if (events.length === 0 && comments.length === 0) return { events: [], comments: [] };

    // STEP 1: Session detection for page visit events only
    const sessionizedEvents = [];
    let sessionNumber = 1;
    let lastEventTime = null;

    // Sort events by timestamp
    const sortedEvents = [...events].sort((a, b) =>
        new Date(a.timestamp) - new Date(b.timestamp)
    );

    sortedEvents.forEach(event => {
        const currentTime = new Date(event.timestamp);

        if (lastEventTime) {
            const minutesSinceLastEvent = (currentTime - lastEventTime) / (1000 * 60);

            // Start new session if:
            // 1. Gap > 90 minutes (checked first to fix bug with internal referrals), OR
            // 2. Referral is from franklisk.com (external - indicates return visit)
            if (minutesSinceLastEvent > ENHANCED_SESSION_GAP_MINUTES) {
                sessionNumber++;
            } else if (event.referral_url) {
                const referralDomain = extractDomain(event.referral_url);
                if (referralDomain && referralDomain.includes(FRANKLISK_DOMAIN)) {
                    sessionNumber++;
                }
            }
        }

        sessionizedEvents.push({
            ...event,
            session_number: sessionNumber
        });
        lastEventTime = currentTime;
    });

    // STEP 2: Tiered confidence comment assignment
    // Group events by session for easier matching
    const sessionsByNumber = {};
    sessionizedEvents.forEach(event => {
        const sn = event.session_number;
        if (!sessionsByNumber[sn]) {
            sessionsByNumber[sn] = [];
        }
        sessionsByNumber[sn].push(event);
    });

    // Assign each comment with confidence scoring
    const sessionizedComments = comments.map((comment, idx) => {
        const commentTime = new Date(comment.comment_timestamp);
        const commentUrl = comment.post_url;

        let bestMatch = null;
        let bestConfidence = 'none';
        let bestGapMinutes = Infinity;
        let debugInfo = {
            commentUrl,
            commentTime: commentTime.toISOString(),
            totalSessions: Object.keys(sessionsByNumber).length,
            sessionChecks: []
        };

        // OPTIMIZATION: Extract comment slug ONCE before looping through sessions
        // This handles cases where comment URL is /post-slug/comment-page-1/ vs visited URL /post-slug/
        const commentSlug = extractPostSlug(commentUrl);

        // DEBUG: Log slug extraction for problem comments (ONCE per comment, not per session)
        if (idx < 5 || commentSlug === null) {
            console.log(`[Comment #${idx + 1}] commentUrl: ${commentUrl}`);
            console.log(`[Comment #${idx + 1}] extracted commentSlug: "${commentSlug}"`);
        }

        // Search through all sessions to find the best match
        Object.keys(sessionsByNumber).forEach(sn => {
            const sessionEvents = sessionsByNumber[sn];
            const sessionStart = new Date(sessionEvents[0].timestamp);
            const sessionEnd = new Date(sessionEvents[sessionEvents.length - 1].timestamp);

            // Calculate time gap first (cheap operation)
            const gapMinutes = (commentTime - sessionEnd) / (1000 * 60);

            // EARLY EXIT #1: Skip sessions way in the future (comment before session started)
            // If comment is more than 90 minutes before session, skip entirely
            if (gapMinutes < -90) {
                return;
            }

            // Now calculate URL match (expensive operation - loops through all session events)
            const urlMatch = commentSlug && sessionEvents.some(e => {
                const visitedSlug = extractPostSlug(e.landed_url);
                const match = visitedSlug === commentSlug;

                // DEBUG: Log each comparison for first few comments
                if (idx < 5 && visitedSlug) {
                    console.log(`  [Session ${sn}] "${visitedSlug}" === "${commentSlug}" ? ${match}`);
                }

                return match;
            });

            // EARLY EXIT #2: Skip sessions outside 60-minute window
            // Comments can only be 0-60 min after session end, regardless of URL match
            if (gapMinutes > 60 || gapMinutes < -90) {
                return; // Skip this session entirely
            }

            // Also calculate if comment is WITHIN the session
            const gapFromStart = (commentTime - sessionStart) / (1000 * 60);
            const isWithinSession = commentTime >= sessionStart && commentTime <= sessionEnd;

            // DEBUG: Log confidence calculation for every 4th comment
            if (idx % 4 === 0) {
                console.log(`[Comment #${idx + 1}] [Session ${sn}] urlMatch=${urlMatch}, gapMinutes=${Math.round(gapMinutes)}min, isWithinSession=${isWithinSession}`);
            }

            // Determine confidence level
            let confidence = 'none';

            // HIGH confidence: URL match (regardless of time gap within 90-minute window)
            // If we have a URL match, we KNOW the comment is about a post they visited
            if (urlMatch) {
                confidence = 'high';
            // LOW confidence: No URL match but close time proximity
            // Comments must be within session OR 0-60 min AFTER session end (never before session start)
            } else if (!urlMatch && (isWithinSession || (gapMinutes >= 0 && gapMinutes <= 60))) {
                confidence = 'low';
            }

            // DEBUG: Log confidence result for every 4th comment
            if (idx % 4 === 0) {
                console.log(`[Comment #${idx + 1}] [Session ${sn}] → confidence="${confidence}"`);
            }

            // Store debug info for this session check
            debugInfo.sessionChecks.push({
                session: sn,
                sessionStart: sessionStart.toISOString(),
                sessionEnd: sessionEnd.toISOString(),
                urlMatch,
                visitedUrls: sessionEvents.map(e => e.landed_url).filter(Boolean),
                gapMinutes: Math.round(gapMinutes),
                gapFromStart: Math.round(gapFromStart),
                isWithinSession,
                confidence
            });

            // Update best match based on confidence priority, then timestamp
            const confidenceRank = { high: 3, medium: 2, low: 1, none: 0 };
            const currentRank = confidenceRank[confidence];
            const bestRank = confidenceRank[bestConfidence];

            // Better match if:
            // 1. Higher confidence rank, OR
            // 2. Same confidence → prefer closest to session end (smallest absolute gap)
            if (currentRank > bestRank) {
                bestMatch = sn;
                bestConfidence = confidence;
                bestGapMinutes = gapMinutes;
                // DEBUG: Log selection updates for every 4th comment
                if (idx % 4 === 0) {
                    console.log(`[Comment #${idx + 1}] [Session ${sn}] ✓ NEW BEST (higher rank): bestConfidence="${bestConfidence}", bestMatch=${bestMatch}`);
                }
            } else if (currentRank === bestRank && currentRank > 0) {
                // For same confidence: choose closest to session end (smallest absolute gap)
                if (Math.abs(gapMinutes) < Math.abs(bestGapMinutes)) {
                    bestMatch = sn;
                    bestConfidence = confidence;
                    bestGapMinutes = gapMinutes;
                    // DEBUG: Log selection updates for every 4th comment
                    if (idx % 4 === 0) {
                        console.log(`[Comment #${idx + 1}] [Session ${sn}] ✓ NEW BEST (closer gap): bestConfidence="${bestConfidence}", bestMatch=${bestMatch}`);
                    }
                }
            }
        });

        // DEBUG: Log final assignment for every 4th comment
        if (idx % 4 === 0) {
            console.log(`[Comment #${idx + 1}] FINAL ASSIGNMENT: bestConfidence="${bestConfidence}", bestMatch=${bestMatch}, bestGap=${Math.round(bestGapMinutes)}min`);
        }

        // Log detailed info for unmatched or low-confidence comments
        if (bestConfidence === 'none' || bestConfidence === 'low') {
            console.group(`🔍 Comment #${idx + 1} - Confidence: ${bestConfidence}`);
            console.log('Comment URL:', commentUrl);
            console.log('Comment Time:', commentTime.toLocaleString());
            console.log('Comment Text:', comment.comment_text?.substring(0, 100));
            console.log('Best Match:', bestMatch ? `Session ${bestMatch}` : 'NONE');
            console.log('Best Gap:', bestGapMinutes !== Infinity ? `${Math.round(bestGapMinutes)}min` : 'N/A');

            // Show top 3 closest sessions by time
            const sortedByTime = [...debugInfo.sessionChecks]
                .sort((a, b) => Math.abs(a.gapMinutes) - Math.abs(b.gapMinutes))
                .slice(0, 3);
            console.log('Closest sessions by time:');
            sortedByTime.forEach(s => {
                console.log(`  Session ${s.session}: ${s.gapMinutes}min gap, URL match: ${s.urlMatch}, within: ${s.isWithinSession}`);
                console.log(`    Visited URLs:`, s.visitedUrls);
            });
            console.groupEnd();
        }

        return {
            ...comment,
            session_number: bestMatch ? parseInt(bestMatch) : null,
            assignment_confidence: bestConfidence,
            assignment_gap_minutes: bestMatch ? Math.round(bestGapMinutes) : null
        };
    });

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
            comment_id: c.comment_id,
            id: c.comment_id,
            comment_timestamp: c.comment_date,
            post_url: c.post_url,
            comment_text: c.comment_text,
            author_name: c.author_name
        }));

        console.log(`Recalculating with ${events.length} events and ${comments.length} comments`);

        // Run session detection with comments
        const { events: sessionizedEvents, comments: sessionizedComments } = detectSessions(events, comments || []);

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

        // Update comments with session assignments
        if (sessionizedComments && sessionizedComments.length > 0) {
            console.log(`Updating ${sessionizedComments.length} comments with session assignments...`);
            for (const comment of sessionizedComments) {
                const { error } = await state.supabase
                    .from('blog_comments')
                    .update({
                        session_number: comment.session_number,
                        assignment_confidence: comment.assignment_confidence,
                        assignment_gap_minutes: comment.assignment_gap_minutes
                    })
                    .eq('comment_id', comment.comment_id);

                if (error) console.error(`Error updating comment ${comment.id}:`, error);
            }
            console.log('✅ All comments updated with session assignments');
        }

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

// Load snapshot data and show visualizations
async function loadSnapshotData(snapshotId) {
    try {
        // Fetch snapshot metadata
        const { data: snapshot, error: snapshotError } = await state.supabase
            .from('visitor_log_snapshots')
            .select('*')
            .eq('id', snapshotId)
            .single();

        if (snapshotError) {
            console.error('Error fetching snapshot:', snapshotError);
            throw new Error(`Snapshot not found or inaccessible: ${snapshotError.message}`);
        }

        if (!snapshot) {
            throw new Error('Snapshot not found');
        }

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
        await renderSessionNavigator(events, state);
        await renderEventsTable(events, state, navigateToBlogPost);

    } catch (error) {
        console.error('Error loading snapshot data:', error);
        alert('Error loading snapshot: ' + error.message);
    }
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
// Note: Session rendering functions (renderSessionNavigator, renderEventsTable)
// hideAllVisualizations(), and showOverview() are now in visitor-logs/session-ui.js

// Escape HTML to prevent XSS - keeping this here as it's used elsewhere
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ============================================================================
// BLOG POST NAVIGATION
// ============================================================================
// TODO: Consider moving this to blog-content.js in future refactor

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

// ============================================================================
// BLOG DATA VIEW & SCRAPING UI
// ============================================================================

// Initialize scraping UI (View Posts button, timezone toggles, author mapping buttons)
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
            await window.mapToMaki(authorName);
        } else if (e.target.closest('.map-to-frank-btn')) {
            const authorName = e.target.closest('.map-to-frank-btn').dataset.author;
            await window.mapToFrank(authorName);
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
