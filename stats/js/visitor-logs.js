// Visitor Logs Module - MVP Core Functions
// Handles CSV upload, field mapping, session detection, and storage

import supabaseConfig from '../../js/supabase-config.js';

// Field patterns for auto-detection
const FIELD_PATTERNS = {
    timestamp: ['timestamp', 'time', 'datetime', 'date_time', '_ct', 'when'],
    referral: ['referral', 'ref', 'from', 'source', 'referrer', 'url'],
    title: ['title', 'page_title', 'landed_title', 'page', 'name'],
    url: ['url', 'page_url', 'landed_url', 'link', 'href', 'page'],
    date: ['date', 'day']
};

// Session detection constants
const SESSION_GAP_MINUTES = 30;

// Module state
let state = {
    supabase: null,
    currentFile: null,
    parsedData: null,
    fieldMapping: null,
    currentSnapshotId: null
};

// Initialize the module
export async function initializeVisitorLogs() {
    console.log('Initializing Visitor Logs module...');

    // Get Supabase client
    state.supabase = await supabaseConfig.getClient();

    // Set up event listeners
    setupEventListeners();

    // Load existing snapshots
    await loadSnapshots();

    // Load saved field mapping from localStorage
    loadSavedFieldMapping();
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
        referral: null,
        title: null,
        url: null,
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
        { key: 'url', label: 'Page URL', required: true },
        { key: 'title', label: 'Page Title', required: false },
        { key: 'referral', label: 'Referral URL', required: false },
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
            if ((field === 'timestamp' || field === 'url') && !value) {
                isValid = false;
            }
        });

        if (!isValid) {
            alert('Please map required fields: Timestamp and Page URL');
            return;
        }

        state.fieldMapping = mapping;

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
            timestamp: row[state.fieldMapping.timestamp],
            referral_url: row[state.fieldMapping.referral] || null,
            landed_title: row[state.fieldMapping.title] || null,
            landed_url: row[state.fieldMapping.url],
            date: row[state.fieldMapping.date] || row[state.fieldMapping.timestamp].split(' ')[0]
        }));

        // Sort by timestamp
        mappedData.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        // Detect sessions
        const eventsWithSessions = detectSessions(mappedData);

        // Calculate metadata
        const metadata = {
            file_name: state.currentFile.name,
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

        // Reload snapshots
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

// Detect sessions from events
function detectSessions(events) {
    if (events.length === 0) return [];

    let sessionNumber = 1;
    let lastEventTime = null;

    events.forEach(event => {
        const currentTime = new Date(event.timestamp);

        if (lastEventTime) {
            const minutesSinceLastEvent = (currentTime - lastEventTime) / (1000 * 60);

            // Start new session if gap > 30 minutes OR external referral
            if (minutesSinceLastEvent > SESSION_GAP_MINUTES) {
                sessionNumber++;
            } else if (event.referral_url) {
                const isExternal = !isSameDomain(event.referral_url, event.landed_url);
                if (isExternal) {
                    sessionNumber++;
                }
            }
        }

        event.session_number = sessionNumber;
        lastEventTime = currentTime;
    });

    return events;
}

// Check if two URLs are from the same domain
function isSameDomain(url1, url2) {
    try {
        const domain1 = new URL(url1).hostname;
        const domain2 = new URL(url2).hostname;
        return domain1 === domain2;
    } catch {
        return false;
    }
}

// Show upload results
function showUploadResults(total, added, skipped, sessions) {
    const resultsDiv = document.getElementById('upload-results');
    if (!resultsDiv) return;

    document.getElementById('result-total-rows').textContent = total;
    document.getElementById('result-events-added').textContent = added;
    document.getElementById('result-events-skipped').textContent = skipped;
    document.getElementById('result-sessions').textContent = sessions;

    resultsDiv.classList.remove('hidden');

    // Keep results visible (no auto-hide)
}

// Load snapshots from database
async function loadSnapshots() {
    try {
        const { data, error } = await state.supabase
            .from('visitor_log_snapshots')
            .select('*')
            .order('uploaded_at', { ascending: false });

        if (error) throw error;

        // Update dropdown
        const selector = document.getElementById('snapshot-selector');
        if (!selector) return;

        // Clear existing options except first
        selector.innerHTML = '<option value="">Select a snapshot...</option>';

        // Add snapshot options
        data.forEach(snapshot => {
            const option = document.createElement('option');
            option.value = snapshot.id;

            const date = new Date(snapshot.latest_activity_timestamp).toLocaleDateString();
            const name = snapshot.snapshot_name || snapshot.file_name;
            option.textContent = `${name} (${date}) - ${snapshot.total_events} events, ${snapshot.session_count} sessions`;

            selector.appendChild(option);
        });

    } catch (error) {
        console.error('Error loading snapshots:', error);
    }
}

// Handle snapshot selection
async function handleSnapshotSelect(event) {
    const snapshotId = event.target.value;

    if (!snapshotId) {
        // Hide all visualization containers
        hideAllVisualizations();
        // Disable delete button
        document.getElementById('delete-snapshot-btn').disabled = true;
        return;
    }

    state.currentSnapshotId = snapshotId;

    // Enable delete button
    document.getElementById('delete-snapshot-btn').disabled = false;

    // Load snapshot data
    await loadSnapshotData(snapshotId);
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

    if (!confirm('Are you sure you want to delete this snapshot? This will also delete all associated events.')) {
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

        // Reload snapshots
        await loadSnapshots();

        // Hide visualizations
        hideAllVisualizations();

        alert('Snapshot deleted successfully');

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
function renderSessionNavigator(events) {
    const container = document.getElementById('sessions-navigator');
    const listContainer = document.getElementById('sessions-list');

    if (!container || !listContainer) return;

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

    // Render each session
    Object.keys(sessions).sort((a, b) => Number(a) - Number(b)).forEach(sessionNum => {
        const sessionEvents = sessions[sessionNum];
        const firstEvent = sessionEvents[0];
        const lastEvent = sessionEvents[sessionEvents.length - 1];

        // Calculate duration
        const startTime = new Date(firstEvent.timestamp);
        const endTime = new Date(lastEvent.timestamp);
        const durationMinutes = Math.round((endTime - startTime) / (1000 * 60));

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

        sessionEvents.forEach((event, index) => {
            const eventDiv = document.createElement('div');
            eventDiv.className = 'flex items-start space-x-3 text-sm py-2 px-3 hover:bg-dark-elevated rounded transition-colors';

            const time = new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const referralText = event.referral_url ? new URL(event.referral_url).pathname : 'Direct';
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

// Render events table
function renderEventsTable(events) {
    const container = document.getElementById('all-events-container');
    const tbody = document.getElementById('events-table-body');
    const searchInput = document.getElementById('events-search');

    if (!container || !tbody) return;

    // Store all events for filtering
    let filteredEvents = [...events];

    // Render function
    function render(eventsToRender) {
        tbody.innerHTML = '';

        eventsToRender.forEach(event => {
            const row = document.createElement('tr');
            row.className = 'border-b border-dark-border hover:bg-dark-elevated transition-colors';

            const timestamp = new Date(event.timestamp).toLocaleString();
            const title = event.landed_title || 'Untitled';
            const url = event.landed_url;
            const referral = event.referral_url ? new URL(event.referral_url).hostname : 'Direct';
            const session = event.session_number;

            row.innerHTML = `
                <td class="px-4 py-3 text-sm">${escapeHtml(timestamp)}</td>
                <td class="px-4 py-3 text-sm truncate max-w-xs">${escapeHtml(title)}</td>
                <td class="px-4 py-3 text-sm truncate max-w-xs">${escapeHtml(url)}</td>
                <td class="px-4 py-3 text-sm truncate">${escapeHtml(referral)}</td>
                <td class="px-4 py-3 text-sm text-center">${session}</td>
            `;

            tbody.appendChild(row);
        });
    }

    // Initial render
    render(filteredEvents);

    // Search functionality
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            filteredEvents = events.filter(event => {
                return (event.landed_title?.toLowerCase().includes(query)) ||
                       (event.landed_url?.toLowerCase().includes(query)) ||
                       (event.referral_url?.toLowerCase().includes(query));
            });
            render(filteredEvents);
        });
    }

    container.classList.remove('hidden');
}

// Render timeline chart
function renderTimeline(events) {
    const container = document.getElementById('activity-timeline-container');
    const canvas = document.getElementById('timeline-chart');

    if (!container || !canvas) return;

    // Group events by session for coloring
    const sessionColors = [
        '#F92672', // pink
        '#66D9EF', // cyan
        '#A6E22E', // green
        '#FD971F', // orange
        '#AE81FF', // purple
        '#E6DB74'  // yellow
    ];

    // Prepare data for Chart.js
    const datasets = [];
    const sessions = {};

    events.forEach(event => {
        const sessionNum = event.session_number;
        if (!sessions[sessionNum]) {
            sessions[sessionNum] = [];
        }
        sessions[sessionNum].push({
            x: new Date(event.timestamp),
            y: sessionNum,
            title: event.landed_title || event.landed_url,
            url: event.landed_url,
            referral: event.referral_url
        });
    });

    // Create a dataset for each session
    Object.keys(sessions).forEach((sessionNum, index) => {
        datasets.push({
            label: `Session ${sessionNum}`,
            data: sessions[sessionNum],
            backgroundColor: sessionColors[index % sessionColors.length],
            borderColor: sessionColors[index % sessionColors.length],
            pointRadius: 6,
            pointHoverRadius: 8
        });
    });

    // Destroy existing chart if any
    if (canvas.chart) {
        canvas.chart.destroy();
    }

    // Create new chart
    const ctx = canvas.getContext('2d');
    canvas.chart = new Chart(ctx, {
        type: 'scatter',
        data: { datasets },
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
                            const point = context.raw;
                            const time = new Date(point.x).toLocaleTimeString();
                            return [
                                `Time: ${time}`,
                                `Page: ${point.title}`,
                                `Session: ${context.dataset.label}`
                            ];
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'hour',
                        displayFormats: {
                            hour: 'MMM d, ha'
                        }
                    },
                    title: {
                        display: true,
                        text: 'Time',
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
                        text: 'Session',
                        color: '#858585'
                    },
                    ticks: {
                        color: '#858585',
                        stepSize: 1
                    },
                    grid: {
                        color: '#4A4A4F'
                    }
                }
            }
        }
    });

    // Set canvas height
    canvas.style.height = '400px';

    container.classList.remove('hidden');
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
