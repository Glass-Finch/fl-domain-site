// Tables Module
// Handles all table loading, rendering, and data display

import { state, getDateFilter, getValidFilteredIPs, applyDeviceFilter } from './utils.js';
import { initializeTableResizing, TableSorter } from './table-utils.js';
import { DateUtils } from '../../shared/utils.js';
import { TableClasses } from '../../shared/table-styles.js';
import DASHBOARD_CONFIG from '../config.js';
import { initializeClickEventsData } from './visitor-logs/click-events-ui.js';
import { fetchQuotes } from './visitor-logs/click-events-analysis.js';
import { parseIOSVersion, formatIOSVersion, getDeviceFingerprint } from './device-utils.js';

// Use shared formatDateWithTimezone
const formatDateWithTimezone = DateUtils.formatDateWithTimezone;

// Default column widths for tables (updated for iOS Ver + Device Label + Entry Domain columns)
const SESSIONS_TABLE_WIDTHS = ['12%', '12%', '13%', '8%', '8%', '7%', '9%', '10%', '8%', '7%', '6%'];

/**
 * Extract domain from URL for historical data fallback
 * @param {string} url - URL to extract domain from
 * @returns {string|null} Domain or null if extraction fails
 */
function extractDomain(url) {
    if (!url) return null;
    try {
        return new URL(url).hostname;
    } catch {
        return null;
    }
}
const UNIQUE_VISITORS_WIDTHS = ['12%', '15%', '8%', '8%', '8%', '10%', '10%', '7%', '10%', '10%', '8%', '8%'];
const INTERACTIONS_TABLE_WIDTHS = ['50%', '20%', '15%', '15%'];

// Table sorters
let sessionsSorter = null;
let uniqueVisitorsSorter = null;
let interactionsSorter = null;

// Store data for sorting
let sessionsData = [];
let uniqueVisitorsData = [];
let interactionsData = [];

export async function loadAllTables() {
    await Promise.all([
        loadRecentSessions(),
        loadGeographicDistribution(),
        loadOperatingSystems(),
        loadVisitorAnalytics(),
        loadClickEvents(),
        loadUniqueVisitorTable()
    ]);

    // Initialize table resizing for desktop
    if (window.innerWidth >= 1024) {
        setTimeout(() => {
            initializeTableResizing('sessionsTable', SESSIONS_TABLE_WIDTHS);
            initializeTableResizing('uniqueVisitorsTable', UNIQUE_VISITORS_WIDTHS);
            initializeTableResizing('interactionsTable', INTERACTIONS_TABLE_WIDTHS);
        }, 100);
    }

    // Load map separately since it's in a different module
    try {
        const maps = await import('../components/maps.js');
        await maps.loadVisitorMap();
    } catch (error) {
        console.error('Error loading map module:', error);
    }
}

export async function loadUniqueVisitorTable() {
    try {
        // Get all session data for analysis
        let query = state.supabase
            .from('visitor_sessions')
            .select('*')
            .order('created_at', { ascending: false });

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        // Apply device filter
        query = applyDeviceFilter(query);

        const dateFilter = getDateFilter();
        if (dateFilter && dateFilter.start) {
            query = query.gte('created_at', dateFilter.start);
        }
        if (dateFilter && dateFilter.end) {
            query = query.lte('created_at', dateFilter.end);
        }

        const { data } = await query;

        // Process data by IP address
        const visitorStats = {};
        data?.forEach(session => {
            const ip = session.ip_address;
            if (!ip) return;

            if (!visitorStats[ip]) {
                visitorStats[ip] = {
                    ip: ip,
                    country: session.country || 'Unknown',
                    region: session.region || 'Unknown',
                    city: session.city || 'Unknown',
                    device_type: session.device_type || 'Unknown',
                    browser: session.browser || 'Unknown',
                    operating_system: session.operating_system || 'Unknown',
                    connection_label: session.connection_label || null,
                    sessions: [],
                    totalTime: 0,
                    totalPageViews: 0,
                    isReturning: session.is_returning_visitor,
                    firstVisit: session.created_at,
                    lastVisit: session.created_at
                };
            }

            const stats = visitorStats[ip];
            stats.sessions.push(session);
            stats.totalTime += session.total_time_seconds || 0;
            stats.totalPageViews += session.page_views || 0;

            // Update connection label from most recent session
            if (session.connection_label && new Date(session.created_at) > new Date(stats.lastVisit)) {
                stats.connection_label = session.connection_label;
            }

            // Update visit dates
            if (new Date(session.created_at) < new Date(stats.firstVisit)) {
                stats.firstVisit = session.created_at;
            }
            if (new Date(session.created_at) > new Date(stats.lastVisit)) {
                stats.lastVisit = session.created_at;
            }
        });

        // Convert to array for sorting
        uniqueVisitorsData = Object.values(visitorStats);

        // Add computed field for average time
        uniqueVisitorsData.forEach(visitor => {
            visitor.avgTime = visitor.sessions.length > 0 ? visitor.totalTime / visitor.sessions.length : 0;
        });

        // Initialize sorter if not exists
        if (!uniqueVisitorsSorter) {
            uniqueVisitorsSorter = new TableSorter(
                'uniqueVisitorsTable',
                uniqueVisitorsData,
                renderUniqueVisitorsTable,
                { column: 'lastVisit', direction: 'desc' } // Default sort by last visit descending
            );
            setTimeout(() => uniqueVisitorsSorter.initializeSortHandlers(), 100);
        } else {
            uniqueVisitorsSorter.updateData(uniqueVisitorsData);
        }

        // Render table (sorter will handle sorting)
        renderUniqueVisitorsTable(uniqueVisitorsData);
    } catch (error) {
        console.error('Error loading unique visitor table:', error);
    }
}

function renderUniqueVisitorsTable(data) {
    const tbody = document.getElementById('uniqueVisitorsTableBody');
    if (!tbody) return;

    // Apply row limit after sorting
    const displayData = data.slice(0, state.maxVisitorRows === 1000 ? data.length : state.maxVisitorRows);

    tbody.innerHTML = '';

    if (displayData.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="11" class="px-6 py-8 text-center text-dark-muted">
                        No unique visitor data found for the selected period
                    </td>
                </tr>
            `;
            return;
        }

        displayData.forEach(visitor => {
            const sessionCount = visitor.sessions.length;
            const avgSessionTime = sessionCount > 0 ? Math.round(visitor.totalTime / sessionCount / 60) : 0;
            const totalMinutes = Math.round(visitor.totalTime / 60);
            
            const visitorType = sessionCount > 3 ? 'High' : sessionCount > 1 ? 'Medium' : 'Low';
            const typeColor = sessionCount > 3 ? 'text-brand-pink' : sessionCount > 1 ? 'text-brand-blue' : 'text-brand-green';

            const row = document.createElement('tr');
            row.className = TableClasses.tr;
            row.innerHTML = `
                <td class="px-4 py-3 text-sm text-brand-blue font-mono">
                    ${visitor.ip}
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    <div>${visitor.city}, ${visitor.region}</div>
                    <div class="text-xs text-dark-muted">${visitor.country}</div>
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    <div>${visitor.device_type}</div>
                    <div class="text-xs text-dark-muted">${visitor.operating_system}</div>
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${visitor.browser}
                </td>
                <td class="px-4 py-3 text-sm font-bold text-brand-orange">
                    ${sessionCount}
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${totalMinutes}m
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${avgSessionTime}m
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${visitor.totalPageViews}
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${formatDateWithTimezone(visitor.firstVisit)}
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${formatDateWithTimezone(visitor.lastVisit)}
                </td>
                <td class="px-4 py-3 text-sm">
                    <select class="connection-label-select bg-dark-elevated border border-dark-border rounded px-2 py-1 text-xs text-dark-text" data-ip="${visitor.ip}">
                        <option value="">None</option>
                        <option value="home" ${visitor.connection_label === 'home' ? 'selected' : ''}>🏠 Home</option>
                        <option value="work" ${visitor.connection_label === 'work' ? 'selected' : ''}>💼 Work</option>
                        <option value="mobile" ${visitor.connection_label === 'mobile' ? 'selected' : ''}>📱 Mobile</option>
                    </select>
                </td>
                <td class="px-4 py-3 text-sm">
                    <span class="px-2 py-1 text-xs bg-opacity-20 rounded-full ${typeColor.replace('text-', 'bg-')} ${typeColor}">
                        ${visitorType}
                    </span>
                </td>
            `;
            tbody.appendChild(row);
        });

        // Add event listeners for label changes
        tbody.querySelectorAll('.connection-label-select').forEach(select => {
            select.addEventListener('change', async (e) => {
                const ip = e.target.dataset.ip;
                const label = e.target.value || null;
                await updateConnectionLabel(ip, label);
            });
        });
}

export async function loadRecentSessions() {
    try {
        let query = state.supabase
            .from('visitor_sessions')
            .select('*')
            .order('created_at', { ascending: false });

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        // Apply device filter
        query = applyDeviceFilter(query);

        const dateFilter = getDateFilter();
        if (dateFilter && dateFilter.start) {
            query = query.gte('created_at', dateFilter.start);
        }
        if (dateFilter && dateFilter.end) {
            query = query.lte('created_at', dateFilter.end);
        }

        const { data } = await (state.maxRows === 1000 ? query : query.limit(state.maxRows));

        // Store data for sorting
        sessionsData = data || [];

        // Initialize sorter if not exists
        if (!sessionsSorter) {
            sessionsSorter = new TableSorter(
                'sessionsTable',
                sessionsData,
                renderSessionsTable,
                { column: 'created_at', direction: 'desc' } // Default sort by time descending
            );
            setTimeout(() => sessionsSorter.initializeSortHandlers(), 100);
        } else {
            sessionsSorter.updateData(sessionsData);
        }

        // Render table
        renderSessionsTable(sessionsData);
    } catch (error) {
        console.error('Error loading recent sessions:', error);
    }
}

function renderSessionsTable(data) {
    const tbody = document.getElementById('sessionsTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (!data || data.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="11" class="${TableClasses.emptyRow}">
                    No visitor sessions found for the selected period
                </td>
            </tr>
        `;
        return;
    }

    data.forEach(session => {
            const isActive = session.session_end ? false :
                (Date.now() - new Date(session.created_at).getTime()) < DASHBOARD_CONFIG.settings.sessionTimeout;

            const statusBadge = isActive ?
                '<span class="px-2 py-1 text-xs bg-success bg-opacity-20 text-success rounded-full">Active</span>' :
                '<span class="px-2 py-1 text-xs bg-dark-elevated text-dark-muted rounded-full">Ended</span>';

            // Parse iOS version
            const iosVersion = parseIOSVersion(session.user_agent);
            const iosDisplay = iosVersion ? formatIOSVersion(iosVersion) : '-';

            // Device fingerprint for labeling
            const fingerprint = getDeviceFingerprint(session);

            const row = document.createElement('tr');
            row.className = TableClasses.tr;
            row.innerHTML = `
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text">
                    ${formatDateWithTimezone(session.created_at)}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-brand-blue font-mono">
                    ${session.ip_address || 'Unknown'}
                </td>
                <td class="px-6 py-4 text-sm text-dark-text truncate max-w-[200px]" title="${(session.city || 'Unknown')}, ${(session.country || 'Unknown')}">
                    ${(session.city || 'Unknown')}, ${(session.country || 'Unknown')}
                </td>
                <td class="px-6 py-4 text-sm text-dark-text truncate max-w-[100px] hidden lg:table-cell" title="${session.device_type || 'Unknown'}">
                    ${session.device_type || 'Unknown'}
                </td>
                <td class="px-6 py-4 text-sm text-dark-text truncate max-w-[100px] hidden lg:table-cell" title="${session.browser || 'Unknown'}">
                    ${session.browser || 'Unknown'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-muted hidden lg:table-cell" title="${iosVersion || 'Not iOS'}">
                    ${iosDisplay}
                </td>
                <td class="px-6 py-4 text-sm">
                    ${session.device_label ?
                        `<span class="px-2 py-1 text-xs bg-brand-blue bg-opacity-20 text-brand-blue rounded">${session.device_label}</span>` :
                        `<button class="device-label-btn px-2 py-1 text-xs bg-dark-elevated hover:bg-dark-border text-dark-text rounded" data-session-id="${session.id}" data-fingerprint="${fingerprint.fingerprint_key}">Label</button>`
                    }
                </td>
                <td class="px-6 py-4 text-sm text-dark-text truncate max-w-[100px] hidden lg:table-cell" title="${session.entry_domain || extractDomain(session.landing_page) || '-'}">
                    ${session.entry_domain || extractDomain(session.landing_page) || '-'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text">
                    ${Math.round((session.total_time_seconds || 0) / 60)}m
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text hidden lg:table-cell">
                    ${session.page_views || 0}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm">
                    ${statusBadge}
                </td>
            `;
            tbody.appendChild(row);
        });

        // Add event listeners for label buttons
        tbody.querySelectorAll('.device-label-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const sessionId = e.target.dataset.sessionId;
                const fingerprint = e.target.dataset.fingerprint;
                showDeviceLabelModal(sessionId, fingerprint);
            });
        });
}

export async function loadGeographicDistribution() {
    try {
        let query = state.supabase
            .from('visitor_sessions')
            .select('country, region, city, ip_address')
            .not('country', 'is', null);

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        // Apply device filter
        query = applyDeviceFilter(query);

        const { data } = await query;

        const locationStats = {};
        data?.forEach(session => {
            const key = `${session.country}, ${session.region || 'Unknown'}`;
            if (!locationStats[key]) {
                locationStats[key] = { count: 0, cities: new Set() };
            }
            locationStats[key].count++;
            if (session.city) locationStats[key].cities.add(session.city);
        });

        const sortedLocations = Object.entries(locationStats)
            .sort(([,a], [,b]) => b.count - a.count)
            .slice(0, 10);

        const container = document.getElementById('geographicList');
        if (!container) return;
        
        container.innerHTML = '';

        if (sortedLocations.length === 0) {
            container.innerHTML = '<div class="text-dark-muted text-center">No geographic data found</div>';
            return;
        }

        sortedLocations.forEach(([location, stats]) => {
            const div = document.createElement('div');
            div.className = 'flex items-center justify-between p-3 bg-dark-elevated rounded-lg';
            div.innerHTML = `
                <div>
                    <div class="text-dark-text font-medium">${location}</div>
                    <div class="text-xs text-dark-muted">${stats.cities.size} cities</div>
                </div>
                <div class="text-brand-blue font-bold">${stats.count}</div>
            `;
            container.appendChild(div);
        });
    } catch (error) {
        console.error('Error loading geographic distribution:', error);
    }
}

export async function loadOperatingSystems() {
    try {
        let query = state.supabase
            .from('visitor_sessions')
            .select('operating_system');

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        // Apply device filter
        query = applyDeviceFilter(query);

        const { data } = await query;

        const osStats = {};
        data?.forEach(session => {
            const os = session.operating_system || 'Unknown';
            osStats[os] = (osStats[os] || 0) + 1;
        });

        const sortedOS = Object.entries(osStats)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 10);

        const container = document.getElementById('osList');
        if (!container) return;
        
        container.innerHTML = '';

        if (sortedOS.length === 0) {
            container.innerHTML = '<div class="text-dark-muted text-center">No operating system data found</div>';
            return;
        }

        sortedOS.forEach(([os, count]) => {
            const percentage = data?.length > 0 ? Math.round((count / data.length) * 100) : 0;
            const div = document.createElement('div');
            div.className = 'flex items-center justify-between p-3 bg-dark-elevated rounded-lg';
            div.innerHTML = `
                <div class="flex items-center space-x-3">
                    <div class="w-3 h-3 bg-brand-purple rounded-full"></div>
                    <span class="text-dark-text font-medium">${os}</span>
                </div>
                <div class="text-right">
                    <div class="text-brand-purple font-bold">${count}</div>
                    <div class="text-xs text-dark-muted">${percentage}%</div>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (error) {
        console.error('Error loading operating systems:', error);
    }
}

export async function loadVisitorAnalytics() {
    try {
        // Get comprehensive visitor data
        let query = state.supabase
            .from('visitor_sessions')
            .select('ip_address, is_returning_visitor, session_id');

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        const { data: allSessions } = await query;

        // Calculate unique visitor metrics
        const ipStats = {};
        allSessions?.forEach(session => {
            const ip = session.ip_address;
            if (ip) {
                if (!ipStats[ip]) {
                    ipStats[ip] = { sessions: 0, isReturning: session.is_returning_visitor };
                }
                ipStats[ip].sessions++;
            }
        });

        const uniqueIPs = Object.keys(ipStats).length;
        const totalSessions = allSessions?.length || 0;
        const avgSessionsPerVisitor = uniqueIPs > 0 ? (totalSessions / uniqueIPs).toFixed(1) : '0';

        // Find most active IP
        const mostActiveIP = Object.entries(ipStats)
            .sort(([,a], [,b]) => b.sessions - a.sessions)[0];

        // Load visitor type data
        let newQuery = state.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).eq('is_returning_visitor', false);
        let returningQuery = state.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).eq('is_returning_visitor', true);

        // Apply IP filtering
        const validFilteredIPs2 = getValidFilteredIPs();
        if (validFilteredIPs2.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            newQuery = newQuery.not('ip_address', 'in', `("${validFilteredIPs2.join('","')}")`);
            returningQuery = returningQuery.not('ip_address', 'in', `("${validFilteredIPs2.join('","')}")`);
        }

        const [newResult, returningResult] = await Promise.all([newQuery, returningQuery]);

        const newCount = newResult.count || 0;
        const returningCount = returningResult.count || 0;
        const total = newCount + returningCount;
        const returningPercent = total > 0 ? Math.round((returningCount / total) * 100) : 0;

        // Update UI elements
        const elements = {
            'newVisitors': newCount.toLocaleString(),
            'returningVisitors': returningCount.toLocaleString(),
            'uniqueIPCount': uniqueIPs.toLocaleString(),
            'avgSessionsPerVisitor': avgSessionsPerVisitor,
            'mostActiveIP': mostActiveIP ? mostActiveIP[0] : 'None'
        };

        Object.entries(elements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        });

        const progressBar = document.getElementById('returningPercentBar');
        if (progressBar) {
            progressBar.style.width = `${returningPercent}%`;
        }

    } catch (error) {
        console.error('Error loading visitor analytics:', error);
    }
}

/**
 * Update connection label for all sessions with a given IP address
 * @param {string} ip - IP address to update
 * @param {string|null} label - Label to set ('home', 'work', 'mobile', or null)
 */
async function updateConnectionLabel(ip, label) {
    try {
        // Update all sessions with this IP address
        const { error } = await state.supabase
            .from('visitor_sessions')
            .update({ connection_label: label })
            .eq('ip_address', ip);

        if (error) {
            console.error('Error updating connection label:', error);
            alert('Failed to update connection label. Please try again.');
            return;
        }

        console.log(`Updated connection label for IP ${ip} to ${label || 'none'}`);
    } catch (error) {
        console.error('Error updating connection label:', error);
        alert('Failed to update connection label. Please try again.');
    }
}

// Device labeling functions
function showDeviceLabelModal(sessionId, fingerprint) {
    const modal = document.getElementById('deviceLabelModal');
    const input = document.getElementById('deviceLabelInput');
    const applyAll = document.getElementById('applyToAllMatching');
    const saveBtn = document.getElementById('saveDeviceLabel');
    const cancelBtn = document.getElementById('cancelDeviceLabel');

    if (!modal || !input || !applyAll || !saveBtn || !cancelBtn) {
        console.error('Device label modal elements not found');
        return;
    }

    // Reset form
    input.value = '';
    applyAll.checked = false;

    // Show modal
    modal.classList.remove('hidden');

    // Handle save
    const handleSave = async () => {
        const label = input.value.trim();
        if (!label) {
            alert('Please enter a device label');
            return;
        }

        await updateDeviceLabel(sessionId, label, applyAll.checked ? fingerprint : null);
        modal.classList.add('hidden');
        saveBtn.removeEventListener('click', handleSave);
        cancelBtn.removeEventListener('click', handleCancel);

        // Reload the table to show updated labels
        await loadRecentSessions();
    };

    // Handle cancel
    const handleCancel = () => {
        modal.classList.add('hidden');
        saveBtn.removeEventListener('click', handleSave);
        cancelBtn.removeEventListener('click', handleCancel);
    };

    saveBtn.addEventListener('click', handleSave);
    cancelBtn.addEventListener('click', handleCancel);

    // Close on escape
    const handleEscape = (e) => {
        if (e.key === 'Escape') {
            handleCancel();
            document.removeEventListener('keydown', handleEscape);
        }
    };
    document.addEventListener('keydown', handleEscape);

    // Focus input
    input.focus();
}

async function updateDeviceLabel(sessionId, label, fingerprint = null) {
    try {
        if (fingerprint) {
            // Apply to all sessions with matching device fingerprint
            const { data: allSessions } = await state.supabase
                .from('visitor_sessions')
                .select('*');

            // Filter sessions with matching fingerprint
            const matchingSessions = allSessions.filter(session => {
                const fp = getDeviceFingerprint(session);
                return fp.fingerprint_key === fingerprint;
            });

            // Update all matching sessions
            const sessionIds = matchingSessions.map(s => s.id);
            const { error } = await state.supabase
                .from('visitor_sessions')
                .update({ device_label: label })
                .in('id', sessionIds);

            if (error) {
                console.error('Error updating device labels:', error);
                alert('Failed to update device labels. Please try again.');
                return;
            }

            console.log(`Updated ${sessionIds.length} sessions with label "${label}"`);
        } else {
            // Update only this session
            const { error } = await state.supabase
                .from('visitor_sessions')
                .update({ device_label: label })
                .eq('id', sessionId);

            if (error) {
                console.error('Error updating device label:', error);
                alert('Failed to update device label. Please try again.');
                return;
            }

            console.log(`Updated session ${sessionId} with label "${label}"`);
        }
    } catch (error) {
        console.error('Error updating device label:', error);
        alert('Failed to update device label. Please try again.');
    }
}

export async function loadClickEvents() {
    try {
        // Fetch quotes first for lookup
        await fetchQuotes(state.supabase);

        // If IPs are filtered, get valid session IDs first
        let validSessionIds = null;
        const validFilteredIPs3 = getValidFilteredIPs();
        if (validFilteredIPs3.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            let sessionsQuery = state.supabase
                .from('visitor_sessions')
                .select('session_id')
                .not('ip_address', 'in', `("${validFilteredIPs3.join('","')}")`);

            const { data: sessions } = await sessionsQuery;
            validSessionIds = sessions ? sessions.map(s => s.session_id) : [];
        }

        let query = state.supabase
            .from('click_events')
            .select('element_type, element_text, element_url, session_id, timestamp')
            .order('timestamp', { ascending: false });

        // Filter click events by valid session IDs if IPs are filtered
        let data;
        if (validSessionIds !== null) {
            if (validSessionIds.length === 0) {
                // No valid sessions, return empty
                data = [];
            } else {
                query = query.in('session_id', validSessionIds);
                const result = await query;
                data = result.data;
            }
        } else {
            const result = await query;
            data = result.data;
        }

        // Initialize click events data for new views
        initializeClickEventsData(data || []);

        // Process click data for aggregated view
        const clickStats = {};
        data?.forEach(click => {
            const key = click.element_text || click.element_url || `${click.element_type}_unknown`;
            if (!clickStats[key]) {
                clickStats[key] = {
                    type: click.element_type,
                    text: click.element_text || click.element_url || 'Unknown',
                    clicks: 0,
                    uniqueUsers: new Set()
                };
            }
            clickStats[key].clicks++;
            if (click.session_id) {
                clickStats[key].uniqueUsers.add(click.session_id);
            }
        });

        // Convert to array and finalize unique user counts
        interactionsData = Object.values(clickStats).map(stat => ({
            ...stat,
            uniqueUsers: stat.uniqueUsers.size,
            rate: stat.clicks > 0 ? ((stat.uniqueUsers.size / stat.clicks) * 100).toFixed(1) : '0'
        }));

        // Initialize sorter if not exists
        if (!interactionsSorter) {
            interactionsSorter = new TableSorter(
                'interactionsTable',
                interactionsData,
                renderInteractionsTable,
                { column: 'clicks', direction: 'desc' } // Default sort by clicks descending
            );
            setTimeout(() => interactionsSorter.initializeSortHandlers(), 100);
        } else {
            interactionsSorter.updateData(interactionsData);
        }

        // Render table
        renderInteractionsTable(interactionsData);
    } catch (error) {
        console.error('Error loading click events:', error);
    }
}

function renderInteractionsTable(data) {
    const tbody = document.getElementById('clicksTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    // Apply limit
    const displayData = data.slice(0, 20);

    if (displayData.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="px-6 py-8 text-center text-dark-muted">
                        No interaction data found for the selected period
                    </td>
                </tr>
            `;
            return;
        }

        displayData.forEach(stats => {
            const clickRate = stats.uniqueUsers > 0 ?
                Math.round((stats.uniqueUsers / stats.clicks) * 100) : 0;
            
            const row = document.createElement('tr');
            row.className = TableClasses.tr;
            row.innerHTML = `
                <td class="px-4 py-3 text-sm text-dark-text">
                    <div class="flex items-center space-x-2">
                        <span class="px-2 py-1 text-xs bg-brand-blue bg-opacity-20 text-brand-blue rounded capitalize">
                            ${stats.type}
                        </span>
                        <span class="truncate max-w-xs" title="${stats.text}">
                            ${stats.text}
                        </span>
                    </div>
                </td>
                <td class="px-4 py-3 text-sm font-bold text-brand-pink">
                    ${stats.clicks}
                </td>
                <td class="px-4 py-3 text-sm text-dark-text">
                    ${stats.uniqueUsers}
                </td>
                <td class="px-4 py-3 text-sm text-brand-green">
                    ${clickRate}%
                </td>
            `;
            tbody.appendChild(row);
        });
}