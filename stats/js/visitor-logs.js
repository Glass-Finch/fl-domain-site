// Visitor Logs Module - MVP Core Functions
// Handles CSV upload, field mapping, session detection, and storage

import supabaseConfig from '../../js/supabase-config.js';
import { DateUtils } from '../../shared/utils.js';
import { state as globalState } from './utils.js';
import { autoSyncWordPressData as autoSyncWP } from './visitor-logs/wordpress-sync.js';
import { initializeBlogContent, loadBlogPosts, loadCommentsList, viewPostDetails, initializeAuthorMappings, loadAuthorMappings, loadCommentStats, loadUnmatchedAuthors, formatTimezone } from './visitor-logs/blog-content.js';
import { renderSessionNavigator, renderEventsTable, hideAllVisualizations, showOverview } from './visitor-logs/session-ui.js';
import { detectSessions, normalizeTimestampWithTimezone } from './visitor-logs/session-detection.js';
import { handleFileSelect, handleUploadClick, closeMappingModal, processAndUpload } from './visitor-logs/csv-upload.js';
import { processPastedUpload } from './visitor-logs/paste-upload.js';
import { exportSnapshotToCSV } from './visitor-logs/csv-export.js';
import { matchVisitorLogsToSessions, getMatchingStats, filterEventsByDevice } from './visitor-logs/device-matching.js';

console.log('Visitor Logs module loading...');

// Module state
let state = {
    supabase: null,
    currentFile: null,
    parsedData: null,
    fieldMapping: null,
    currentSnapshotId: null,
    currentSnapshot: null,
    currentEvents: null, // Cache events to avoid re-fetching
    selectedTimezone: 'CT', // Default to Central Time (Frank's timezone)
    visitorLogsDeviceFilter: '' // Device filter for visitor logs: '', 'Frank', 'Cat', 'Both'
};

// Helper functions for Calculate Analysis button state
function enableCalculateButton() {
    const btn = document.getElementById('calculate-analysis-btn');
    if (btn) btn.disabled = false;
}

function disableCalculateButton() {
    const btn = document.getElementById('calculate-analysis-btn');
    if (btn) btn.disabled = true;
}

// Helper functions for Export CSV button state
function enableExportButton() {
    const btn = document.getElementById('export-csv-btn');
    if (btn) btn.disabled = false;
}

function disableExportButton() {
    const btn = document.getElementById('export-csv-btn');
    if (btn) btn.disabled = true;
}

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
        fileInput.addEventListener('change', (event) => handleFileSelect(event, state));
    }

    // Upload button
    const uploadBtn = document.getElementById('upload-log-btn');
    if (uploadBtn) {
        uploadBtn.addEventListener('click', () => handleUploadClick(state));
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

    // Export CSV button
    const exportCsvBtn = document.getElementById('export-csv-btn');
    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', async () => {
            if (!state.currentSnapshotId) {
                alert('Please select a snapshot first');
                return;
            }
            await exportSnapshotToCSV(state, formatTimezone);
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

            // Disable calculate analysis and export buttons during sync
            disableCalculateButton();
            disableExportButton();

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

            // Re-enable calculate analysis and export buttons after sync completes
            enableCalculateButton();
            enableExportButton();
        });
    }

    // Paste upload buttons
    const uploadPasteBtn = document.getElementById('upload-paste-btn');
    if (uploadPasteBtn) {
        uploadPasteBtn.addEventListener('click', () => {
            processPastedUpload(state, {
                showUploadResults,
                updateActiveDatasetCard,
                loadSnapshots,
                updateDataSourceStatus,
                autoSyncWordPressData,
                recalculateSessionsForSnapshot,
                disableCalculateButton
            });
        });
    }

    const clearPasteBtn = document.getElementById('clear-paste-btn');
    if (clearPasteBtn) {
        clearPasteBtn.addEventListener('click', () => {
            const textarea = document.getElementById('paste-logs-input');
            const statusDiv = document.getElementById('paste-status');
            if (textarea) textarea.value = '';
            if (statusDiv) statusDiv.textContent = '';
        });
    }

    // Timezone toggle buttons (for session logs)
    const tzCtBtn = document.getElementById('tz-ct-btn');
    const tzPtBtn = document.getElementById('tz-pt-btn');
    if (tzCtBtn && tzPtBtn) {
        // Load saved timezone preference
        const savedTz = localStorage.getItem('sessionTimezone') || 'CT';
        state.selectedTimezone = savedTz;
        updateTimezoneButtons(savedTz, tzCtBtn, tzPtBtn);

        tzCtBtn.addEventListener('click', () => setSessionTimezone('CT', tzCtBtn, tzPtBtn));
        tzPtBtn.addEventListener('click', () => setSessionTimezone('PT', tzPtBtn, tzCtBtn));
    }

    // Match devices button (for visitor logs)
    const matchDevicesBtn = document.getElementById('match-devices-btn');
    if (matchDevicesBtn) {
        matchDevicesBtn.addEventListener('click', handleMatchDevices);
    }

    // Visitor logs device filter
    const visitorLogsDeviceFilter = document.getElementById('visitor-logs-device-filter');
    if (visitorLogsDeviceFilter) {
        visitorLogsDeviceFilter.addEventListener('change', handleVisitorLogsDeviceFilter);
    }
}

// Set session timezone and re-render sessions
async function setSessionTimezone(timezone, activeBtn, inactiveBtn) {
    try {
        console.log('🔄 Timezone toggle clicked:', timezone);
        state.selectedTimezone = timezone;
        localStorage.setItem('sessionTimezone', timezone);
        updateTimezoneButtons(timezone, activeBtn, inactiveBtn);

        // Re-render with cached data (no need to re-fetch)
        if (state.currentEvents && state.currentSnapshot) {
            console.log('📊 Re-rendering with', state.currentEvents.length, 'cached events');

            // Re-render overview
            showOverview(state.currentSnapshot, state.selectedTimezone, formatTimezone);

            // Re-calculate and render summary visuals with selected timezone
            const summaryStats = calculateSummaryStats(state.currentEvents, state.selectedTimezone, formatTimezone);
            renderSummaryVisuals(summaryStats);

            // Re-render sessions and events table
            await renderSessionNavigator(state.currentEvents, state, state.selectedTimezone, formatTimezone);
            await renderEventsTable(state.currentEvents, state, navigateToBlogPost, state.selectedTimezone, formatTimezone);

            console.log('✅ Timezone switch complete');
        } else {
            console.warn('⚠️ No cached events or snapshot available');
        }
    } catch (error) {
        console.error('❌ Error in setSessionTimezone:', error);
        console.error('Stack trace:', error.stack);
    }
}

// Update timezone button styles
function updateTimezoneButtons(timezone, activeBtn, inactiveBtn) {
    // Add blue styling to active button
    activeBtn.classList.add('bg-brand-blue', 'text-white');
    activeBtn.classList.remove('text-dark-text', 'hover:bg-dark-border');

    // Remove blue styling from inactive button
    inactiveBtn.classList.remove('bg-brand-blue', 'text-white');
    inactiveBtn.classList.add('text-dark-text', 'hover:bg-dark-border');
}

// Handle Match Devices button
async function handleMatchDevices() {
    if (!state.currentSnapshotId) {
        alert('Please select a snapshot first');
        return;
    }

    const btn = document.getElementById('match-devices-btn');
    const statusDiv = document.getElementById('match-devices-status');

    try {
        // Disable button and show status
        if (btn) btn.disabled = true;
        if (statusDiv) {
            statusDiv.classList.remove('hidden');
            statusDiv.innerHTML = '<div class="text-sm text-brand-blue">Matching devices...</div>';
        }

        // Run matching
        const results = await matchVisitorLogsToSessions(state.supabase, state.currentSnapshotId);

        // Show results
        if (results.error) {
            if (statusDiv) {
                statusDiv.innerHTML = `<div class="text-sm text-error">Error: ${results.error}</div>`;
            }
        } else {
            if (statusDiv) {
                statusDiv.innerHTML = `
                    <div class="text-sm text-success">
                        ✅ Matched ${results.matched} of ${results.total} events
                        (Frank: ${results.frank}, Cat: ${results.cat}, Overlapping: ${results.overlapping || 0}, Unmatched: ${results.unmatched})
                    </div>
                `;
            }

            // Reload snapshot data to show updated labels
            if (state.currentSnapshotId) {
                await loadSnapshotData(state.currentSnapshotId);
            }

            // Hide status after 5 seconds
            setTimeout(() => {
                if (statusDiv) statusDiv.classList.add('hidden');
            }, 5000);
        }
    } catch (error) {
        console.error('Error matching devices:', error);
        if (statusDiv) {
            statusDiv.innerHTML = `<div class="text-sm text-error">Error: ${error.message}</div>`;
        }
    } finally {
        // Re-enable button
        if (btn) btn.disabled = false;
    }
}

// Handle visitor logs device filter change
async function handleVisitorLogsDeviceFilter() {
    const filterValue = document.getElementById('visitor-logs-device-filter').value;
    state.visitorLogsDeviceFilter = filterValue;

    if (state.currentEvents && state.currentSnapshot) {
        const filteredEvents = filterEventsByDevice(state.currentEvents, filterValue);

        showOverview(state.currentSnapshot, state.selectedTimezone, formatTimezone);
        const summaryStats = calculateSummaryStats(filteredEvents, state.selectedTimezone, formatTimezone);
        renderSummaryVisuals(summaryStats);

        await renderSessionNavigator(filteredEvents, state, state.selectedTimezone, formatTimezone);
        await renderEventsTable(filteredEvents, state, navigateToBlogPost, state.selectedTimezone, formatTimezone);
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

    // Show the analysis results (data is already loaded from snapshot selection)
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

        // Process and upload data - call imported function with callbacks
        await processAndUpload(state, {
            showUploadResults,
            updateActiveDatasetCard,
            loadSnapshots,
            updateDataSourceStatus,
            autoSyncWordPressData,
            disableCalculateButton
        });

    } catch (error) {
        console.error('Error confirming mapping:', error);
        alert('Error processing upload: ' + error.message);
    }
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

    // Enable calculate analysis and export buttons now that data is processed
    enableCalculateButton();
    enableExportButton();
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

            // Truncate long names
            if (displayName.length > 40) {
                displayName = displayName.substring(0, 37) + '...';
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

                // Enable calculate analysis and export buttons
                enableCalculateButton();
                enableExportButton();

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
        state.currentEvents = null; // Clear cache
        // Hide all visualization containers
        hideAllVisualizations();
        // Disable delete button
        document.getElementById('delete-snapshot-btn').disabled = true;
        // Disable calculate analysis and export buttons
        disableCalculateButton();
        disableExportButton();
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
        // Update state (clear cache to force fresh fetch for new snapshot)
        if (state.currentSnapshotId !== snapshotId) {
            state.currentEvents = null;
        }
        state.currentSnapshotId = snapshotId;
        state.currentSnapshot = snapshot;

        // Enable delete button
        document.getElementById('delete-snapshot-btn').disabled = false;

        // Enable calculate analysis and export buttons
        enableCalculateButton();
        enableExportButton();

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
    const exportBtn = document.getElementById('export-csv-btn');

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
        if (exportBtn) {
            exportBtn.disabled = true;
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
    if (exportBtn) {
        exportBtn.disabled = false;
    }
}

// Calculate summary statistics from events
function calculateSummaryStats(events, timezone = 'CT', formatTimezone = null) {
    if (!events || events.length === 0) {
        return {
            totalTimeMinutes: 0,
            sessionsByHour: {},
            sessionsByDay: {},
            pageViewsByDay: {}
        };
    }

    // Helper to extract hour in selected timezone (handles DST correctly)
    const getHourInTimezone = (timestamp) => {
        const timezoneMap = {
            'CT': 'America/Chicago',
            'PT': 'America/Los_Angeles'
        };
        const ianaTimezone = timezoneMap[timezone] || 'America/Chicago';
        const dateObj = new Date(timestamp);
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: ianaTimezone,
            hour: 'numeric',
            hour12: false
        });
        const parts = formatter.formatToParts(dateObj);
        const hour = parseInt(parts.find(p => p.type === 'hour').value);
        return hour;
    };

    // Helper to extract date in selected timezone (handles DST correctly)
    const getDateInTimezone = (timestamp) => {
        const timezoneMap = {
            'CT': 'America/Chicago',
            'PT': 'America/Los_Angeles'
        };
        const ianaTimezone = timezoneMap[timezone] || 'America/Chicago';
        const dateObj = new Date(timestamp);
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: ianaTimezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        const parts = formatter.formatToParts(dateObj);
        const year = parts.find(p => p.type === 'year').value;
        const month = parts.find(p => p.type === 'month').value;
        const day = parts.find(p => p.type === 'day').value;
        return `${year}-${month}-${day}`;
    };

    // Group events by session
    const sessions = {};
    events.forEach(event => {
        const sn = event.session_number;
        if (!sessions[sn]) sessions[sn] = [];
        sessions[sn].push(event);
    });

    // Calculate total time (sum of session durations)
    let totalTimeMinutes = 0;
    Object.values(sessions).forEach(sessionEvents => {
        const start = new Date(sessionEvents[0].timestamp);
        const end = new Date(sessionEvents[sessionEvents.length - 1].timestamp);
        totalTimeMinutes += (end - start) / (1000 * 60);
    });

    // Sessions by hour (0-23) - using selected timezone
    const sessionsByHour = {};
    for (let h = 0; h < 24; h++) sessionsByHour[h] = 0;

    Object.values(sessions).forEach(sessionEvents => {
        const hour = getHourInTimezone(sessionEvents[0].timestamp);
        sessionsByHour[hour]++;
    });

    // Sessions per day - using selected timezone
    const sessionsByDay = {};
    Object.values(sessions).forEach(sessionEvents => {
        const date = getDateInTimezone(sessionEvents[0].timestamp);
        sessionsByDay[date] = (sessionsByDay[date] || 0) + 1;
    });

    // Page views per day - using selected timezone
    const pageViewsByDay = {};
    events.forEach(event => {
        const date = getDateInTimezone(event.timestamp);
        pageViewsByDay[date] = (pageViewsByDay[date] || 0) + 1;
    });

    return { totalTimeMinutes, sessionsByHour, sessionsByDay, pageViewsByDay };
}

// Render summary visuals with simple CSS bar charts
function renderSummaryVisuals(stats) {
    const container = document.getElementById('summary-visuals');
    if (!container) return;

    // Show container
    container.classList.remove('hidden');

    // 1. Total Time Spent
    const totalTimeEl = document.getElementById('summary-total-time');
    if (totalTimeEl) {
        const hours = Math.floor(stats.totalTimeMinutes / 60);
        const mins = Math.round(stats.totalTimeMinutes % 60);
        totalTimeEl.textContent = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    }

    // 2. Sessions by Hour (24-hour bar chart with am/pm x-axis)
    const hourChartEl = document.getElementById('chart-sessions-by-hour');
    if (hourChartEl) {
        const maxSessions = Math.max(...Object.values(stats.sessionsByHour));
        hourChartEl.innerHTML = '';

        // Create wrapper for chart + axes
        const wrapper = document.createElement('div');
        wrapper.className = 'flex flex-col h-full';

        // Create chart area
        const chartArea = document.createElement('div');
        chartArea.className = 'flex-1 flex items-end justify-between gap-0.5';

        for (let hour = 0; hour < 24; hour++) {
            const count = stats.sessionsByHour[hour] || 0;
            const heightPercent = maxSessions > 0 ? (count / maxSessions) * 100 : 0;

            // Convert hour to am/pm format
            const ampm = hour >= 12 ? 'pm' : 'am';
            const displayHour = hour % 12 || 12;
            const timeLabel = `${displayHour}${ampm}`;

            const bar = document.createElement('div');
            bar.className = 'flex-1 bg-brand-blue rounded-t transition-all hover:bg-brand-purple cursor-pointer';
            bar.style.height = `${heightPercent}%`;
            bar.title = `${timeLabel} - ${count} session${count !== 1 ? 's' : ''}`;

            chartArea.appendChild(bar);
        }

        // Create x-axis (show every 3 hours)
        const xAxis = document.createElement('div');
        xAxis.className = 'flex justify-between text-xs text-dark-muted mt-2';
        for (let hour = 0; hour < 24; hour += 3) {
            const ampm = hour >= 12 ? 'pm' : 'am';
            const displayHour = hour % 12 || 12;
            const label = document.createElement('span');
            label.textContent = `${displayHour}${ampm}`;
            label.className = 'flex-1 text-center';
            xAxis.appendChild(label);
        }

        wrapper.appendChild(chartArea);
        wrapper.appendChild(xAxis);
        hourChartEl.appendChild(wrapper);
    }

    // 3. Sessions Per Day (bar chart with date x-axis)
    const sessionDayChartEl = document.getElementById('chart-sessions-per-day');
    if (sessionDayChartEl) {
        const days = Object.keys(stats.sessionsByDay).sort();
        const maxSessions = Math.max(...Object.values(stats.sessionsByDay));
        sessionDayChartEl.innerHTML = '';

        // Create wrapper for chart + axes
        const wrapper = document.createElement('div');
        wrapper.className = 'flex flex-col h-full';

        // Create chart area
        const chartArea = document.createElement('div');
        chartArea.className = 'flex-1 flex items-end justify-between gap-0.5';

        days.forEach(date => {
            const count = stats.sessionsByDay[date];
            const heightPercent = maxSessions > 0 ? (count / maxSessions) * 100 : 0;

            const bar = document.createElement('div');
            bar.className = 'flex-1 bg-brand-blue rounded-t transition-all hover:bg-brand-purple cursor-pointer';
            bar.style.height = `${heightPercent}%`;
            bar.title = `${date} - ${count} session${count !== 1 ? 's' : ''}`;

            chartArea.appendChild(bar);
        });

        // Create x-axis with dates (show up to 7 labels evenly distributed)
        const xAxis = document.createElement('div');
        xAxis.className = 'flex justify-between text-xs text-dark-muted mt-2';
        const stepSize = Math.max(1, Math.floor(days.length / 7));
        for (let i = 0; i < days.length; i += stepSize) {
            const date = days[i];
            const dateObj = new Date(date + 'T00:00:00');
            const label = document.createElement('span');
            label.textContent = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
            label.className = 'text-center';
            label.style.flex = `0 0 ${100 / Math.ceil(days.length / stepSize)}%`;
            xAxis.appendChild(label);
        }

        wrapper.appendChild(chartArea);
        wrapper.appendChild(xAxis);
        sessionDayChartEl.appendChild(wrapper);
    }

    // 4. Page Views Per Day (bar chart with date x-axis)
    const pageViewDayChartEl = document.getElementById('chart-pageviews-per-day');
    if (pageViewDayChartEl) {
        const days = Object.keys(stats.pageViewsByDay).sort();
        const maxPageViews = Math.max(...Object.values(stats.pageViewsByDay));
        pageViewDayChartEl.innerHTML = '';

        // Create wrapper for chart + axes
        const wrapper = document.createElement('div');
        wrapper.className = 'flex flex-col h-full';

        // Create chart area
        const chartArea = document.createElement('div');
        chartArea.className = 'flex-1 flex items-end justify-between gap-0.5';

        days.forEach(date => {
            const count = stats.pageViewsByDay[date];
            const heightPercent = maxPageViews > 0 ? (count / maxPageViews) * 100 : 0;

            const bar = document.createElement('div');
            bar.className = 'flex-1 bg-brand-blue rounded-t transition-all hover:bg-brand-purple cursor-pointer';
            bar.style.height = `${heightPercent}%`;
            bar.title = `${date} - ${count} page view${count !== 1 ? 's' : ''}`;

            chartArea.appendChild(bar);
        });

        // Create x-axis with dates (show up to 7 labels evenly distributed)
        const xAxis = document.createElement('div');
        xAxis.className = 'flex justify-between text-xs text-dark-muted mt-2';
        const stepSize = Math.max(1, Math.floor(days.length / 7));
        for (let i = 0; i < days.length; i += stepSize) {
            const date = days[i];
            const dateObj = new Date(date + 'T00:00:00');
            const label = document.createElement('span');
            label.textContent = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
            label.className = 'text-center';
            label.style.flex = `0 0 ${100 / Math.ceil(days.length / stepSize)}%`;
            xAxis.appendChild(label);
        }

        wrapper.appendChild(chartArea);
        wrapper.appendChild(xAxis);
        pageViewDayChartEl.appendChild(wrapper);
    }
}

// Load snapshot data and show visualizations
async function loadSnapshotData(snapshotId) {
    try {
        // Check if we already have this data cached
        const isCached = snapshotId === state.currentSnapshotId && state.currentEvents;

        let snapshot, events;

        if (isCached) {
            // Use cached data
            console.log('Using cached events for snapshot:', snapshotId);
            snapshot = state.currentSnapshot;
            events = state.currentEvents;
        } else {
            // Fetch snapshot metadata
            const { data: snapshotData, error: snapshotError } = await state.supabase
                .from('visitor_log_snapshots')
                .select('*')
                .eq('id', snapshotId)
                .single();

            if (snapshotError) {
                console.error('Error fetching snapshot:', snapshotError);
                throw new Error(`Snapshot not found or inaccessible: ${snapshotError.message}`);
            }

            if (!snapshotData) {
                throw new Error('Snapshot not found');
            }

            snapshot = snapshotData;

            // Fetch events
            const { data: eventsData, error: eventsError } = await state.supabase
                .from('visitor_log_events')
                .select('*')
                .eq('snapshot_id', snapshotId)
                .order('timestamp', { ascending: true });

            if (eventsError) throw eventsError;

            events = eventsData;

            // Cache the data
            state.currentEvents = events;
            console.log('Cached events for snapshot:', snapshotId);
        }

        // Update current snapshot display in card #1
        const currentSnapshotEl = document.getElementById('visitor-logs-current-snapshot');
        if (currentSnapshotEl) {
            const snapshotName = snapshot.snapshot_name || snapshot.file_name;
            const date = new Date(snapshot.latest_activity_timestamp).toLocaleDateString();
            currentSnapshotEl.textContent = `${snapshotName} (${date})`;
        }

        // Show overview (pass timezone and formatTimezone function)
        showOverview(snapshot, state.selectedTimezone, formatTimezone);

        // Calculate and render summary visuals with selected timezone
        const summaryStats = calculateSummaryStats(events, state.selectedTimezone, formatTimezone);
        renderSummaryVisuals(summaryStats);

        // Render visualizations (pass timezone and formatTimezone function)
        await renderSessionNavigator(events, state, state.selectedTimezone, formatTimezone);
        await renderEventsTable(events, state, navigateToBlogPost, state.selectedTimezone, formatTimezone);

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
        state.currentEvents = null; // Clear cache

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

// Export functions needed by other modules
export { recalculateSessionsForSnapshot };
