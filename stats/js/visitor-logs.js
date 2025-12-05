// Visitor Logs Module - MVP Core Functions
// Handles CSV upload, field mapping, session detection, and storage

import { DateUtils, DOMUtils } from '../../shared/utils.js';
import { state as globalState } from './utils.js';
import {
    getSupabaseClient,
    getVisitorLogsState,
    setVisitorLogsState,
    updateVisitorLogsState,
    getCurrentSnapshot,
    setCurrentSnapshot,
    clearCurrentSnapshot,
    getCachedEvents,
    setCachedEvents,
    setTimezone,
    getTimezone
} from './services/state-manager.js';
import {
    getHourInTimezone,
    getDateInTimezone
} from './services/timezone-utils.js';
import { autoSyncWordPressData as autoSyncWP } from './visitor-logs/wordpress-sync.js';
import { initializeBlogContent, loadBlogPosts, loadCommentsList, viewPostDetails, initializeAuthorMappings, loadAuthorMappings, loadCommentStats, loadUnmatchedAuthors, formatTimezone } from './visitor-logs/blog-content.js';
import { calculateSummaryStats, renderSummaryVisuals } from './visitor-logs/summary-charts.js';
import { initializeBlogView, toggleBlogDataView, loadPostsWithComments, setBlogTimezone } from './visitor-logs/blog-view.js';
import { renderSessionNavigator, renderEventsTable, hideAllVisualizations, showOverview } from './visitor-logs/session-ui.js';
import { detectSessions, normalizeTimestampWithTimezone } from './visitor-logs/session-detection.js';
import { handleFileSelect, handleUploadClick, closeMappingModal, processAndUpload } from './visitor-logs/csv-upload.js';
import { processPastedUpload } from './visitor-logs/paste-upload.js';
import { exportSnapshotToCSV } from './visitor-logs/csv-export.js';
import { matchVisitorLogsToSessions, getMatchingStats, filterEventsByDevice } from './visitor-logs/device-matching.js';

console.log('Visitor Logs module loading...');

// Module state - now uses state manager but keeps local reference for compatibility
// This object is a facade that delegates to the state manager
let supabaseClient = null;

// Legacy state object for backwards compatibility with child modules
// TODO: Gradually migrate child modules to use state manager directly
const state = {
    get supabase() { return supabaseClient; },
    set supabase(val) { supabaseClient = val; },
    get currentFile() { return getVisitorLogsState().currentFile; },
    set currentFile(val) { setVisitorLogsState('currentFile', val); },
    get parsedData() { return getVisitorLogsState().parsedData; },
    set parsedData(val) { setVisitorLogsState('parsedData', val); },
    get fieldMapping() { return getVisitorLogsState().fieldMapping; },
    set fieldMapping(val) { setVisitorLogsState('fieldMapping', val); },
    get csvTimezone() { return getVisitorLogsState().csvTimezone; },
    set csvTimezone(val) { setVisitorLogsState('csvTimezone', val); },
    get currentSnapshotId() { return getCurrentSnapshot().id; },
    set currentSnapshotId(val) { setCurrentSnapshot(val, getCurrentSnapshot().data, getCurrentSnapshot().events); },
    get currentSnapshot() { return getCurrentSnapshot().data; },
    set currentSnapshot(val) { setCurrentSnapshot(getCurrentSnapshot().id, val, getCurrentSnapshot().events); },
    get currentEvents() { return getCachedEvents(); },
    set currentEvents(val) { setCachedEvents(val); },
    get selectedTimezone() {
        // Use 'CT' as default for visitor logs if global is 'auto'
        const tz = getTimezone();
        return tz === 'auto' ? 'CT' : tz;
    },
    set selectedTimezone(val) { setTimezone(val); },
    get visitorLogsDeviceFilter() { return getVisitorLogsState().visitorLogsDeviceFilter; },
    set visitorLogsDeviceFilter(val) { setVisitorLogsState('visitorLogsDeviceFilter', val); }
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

    // Get Supabase client from state manager
    console.log('Getting Supabase client...');
    supabaseClient = await getSupabaseClient();
    console.log('Supabase client initialized');

    // Set up event listeners
    setupEventListeners();

    // Load existing snapshots
    await loadSnapshots();

    // Load saved field mapping from localStorage
    loadSavedFieldMapping();

    // Initialize blog content module (handles comments and blog posts viewing)
    console.log('Initializing blog content module...');
    initializeBlogContent(state, updateDataSourceStatus);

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

        // Initialize blog view UI (toggleBlogDataView and timezone handlers)
        console.log('Initializing blog view...');
        initializeBlogView(supabaseClient, globalState);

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

// Note: calculateSummaryStats and renderSummaryVisuals are now imported from './visitor-logs/summary-charts.js'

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

// Use shared escapeHtml utility
const escapeHtml = DOMUtils.escapeHtml;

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

// Note: Blog view functions (initializeScrapingUI, setBlogTimezone, toggleBlogDataView,
// loadPostsWithComments, loadPostContentAndComments) are now in './visitor-logs/blog-view.js'

// Export functions needed by other modules
export { recalculateSessionsForSnapshot };
