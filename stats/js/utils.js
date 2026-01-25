// Utility Functions for Analytics Dashboard
// Common helper functions used across modules

import { StorageUtils } from '../../shared/utils.js';
import { DOMAIN_ROUTING_CONFIG } from '../../config/domain-routing-config.js';
import {
    state,
    getSupabaseClient,
    getFilteredIPs,
    setFilteredIPs,
    addFilteredIP as addFilteredIPToState,
    removeFilteredIP as removeFilteredIPFromState,
    clearFilteredIPs as clearFilteredIPsFromState,
    getBlockedEmails,
    addBlockedEmail as addBlockedEmailToState,
    removeBlockedEmail as removeBlockedEmailFromState,
    clearBlockedEmails as clearBlockedEmailsFromState,
    loadPersistedSettings,
    debouncedSaveSettings
} from './services/state-manager.js';

// Re-export state for backwards compatibility
export { state };

// Initialize Supabase client and load persisted settings
export async function initializeSupabase() {
    const client = await getSupabaseClient();
    // Load persisted settings from Supabase after client is ready
    await loadPersistedSettings();
    return client;
}

// Date and time utilities
export function getDateFilter() {
    if (state.currentTimePeriod === 'all') {return null;}

    return {
        start: state.customStartDate ? new Date(state.customStartDate).toISOString() : null,
        end: state.customEndDate ? new Date(state.customEndDate + 'T23:59:59').toISOString() : null
    };
}

// Device filter utility
export function getDeviceFilter() {
    return state.selectedDeviceLabel || null;
}

// Apply device filter to Supabase query
export function applyDeviceFilter(query) {
    const deviceLabel = getDeviceFilter();
    if (deviceLabel === 'Both') {
        // Show only Frank and Cat sessions, exclude others
        return query.in('device_label', ['Frank', 'Cat']);
    } else if (deviceLabel) {
        return query.eq('device_label', deviceLabel);
    }
    return query;
}

export function updateDateInputsForPeriod() {
    const endDate = new Date();
    let startDate = new Date();
    
    const period = String(state.currentTimePeriod);
    switch(period) {
        case '1':
            startDate.setDate(endDate.getDate() - 1);
            break;
        case '7':
            startDate.setDate(endDate.getDate() - 7);
            break;
        case '30':
            startDate.setDate(endDate.getDate() - 30);
            break;
        case '90':
            startDate.setDate(endDate.getDate() - 90);
            break;
        case 'all':
            startDate = new Date('2024-01-01');
            break;
        default:
            startDate.setDate(endDate.getDate() - 90);
    }
    
    document.getElementById('startDate').value = startDate.toISOString().split('T')[0];
    document.getElementById('endDate').value = endDate.toISOString().split('T')[0];
    
    state.customStartDate = document.getElementById('startDate').value;
    state.customEndDate = document.getElementById('endDate').value;
}

// Data processing utilities
export function processTimeSeriesData(data, days) {
    const result = {};
    for (let i = days - 1; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        result[date.toLocaleDateString()] = 0;
    }
    
    data?.forEach(item => {
        const date = new Date(item.created_at).toLocaleDateString();
        if (Object.hasOwn(result, date)) {result[date]++;}
    });
    
    return result;
}

export function processDeviceData(data) {
    const counts = { mobile: 0, desktop: 0, tablet: 0 };
    data?.forEach(session => {
        const device = session.device_type || 'desktop';
        if (Object.hasOwn(counts, device)) {counts[device]++;}
    });
    return counts;
}

// IP filtering utilities
// NOTE: Filtered IPs are now persisted to Supabase via state-manager.js
// The loadPersistedSettings() call in initializeSupabase() handles loading

export function loadFilteredIPs() {
    // Migration: Check if there are IPs in localStorage that need to be migrated
    const localIPs = StorageUtils.getItem('filteredIPs', []);
    if (localIPs.length > 0) {
        const currentIPs = getFilteredIPs();
        // Merge localStorage IPs with any already loaded from Supabase
        const mergedIPs = [...new Set([...currentIPs, ...localIPs])];
        const cleanedIPs = mergedIPs.filter(ip => ip && ip !== 'null' && ip !== 'undefined');
        setFilteredIPs(cleanedIPs);
        // Clear localStorage after migration
        StorageUtils.removeItem('filteredIPs');
        // Trigger save to Supabase
        debouncedSaveSettings();
        console.log('Migrated filtered IPs from localStorage to Supabase');
    }
}

export function getValidFilteredIPs() {
    return getFilteredIPs();
}

/**
 * Apply IP filtering to a Supabase query
 * @param {Object} query - Supabase query object
 * @param {string} ipField - Field name for IP address (default: 'ip_address')
 * @returns {Object} - Modified query with IP filtering applied
 */
export function applyIPFilter(query, ipField = 'ip_address') {
    const validFilteredIPs = getValidFilteredIPs();
    if (validFilteredIPs.length > 0) {
        // IP addresses contain dots which are PostgREST reserved characters
        // Each IP must be wrapped in quotes: ("192.168.1.1","10.0.0.1")
        return query.not(ipField, 'in', `("${validFilteredIPs.join('","')}")`);
    }
    return query;
}

export function addFilteredIP(ip) {
    addFilteredIPToState(ip);
    // Auto-save is triggered by state-manager.js
}

export function removeFilteredIP(ip) {
    removeFilteredIPFromState(ip);
    // Auto-save is triggered by state-manager.js
}

export function clearFilteredIPs() {
    clearFilteredIPsFromState();
    // Auto-save is triggered by state-manager.js
}

// Email blocklist functions (for hiding test emails from newsletter stats)
export { getBlockedEmails };

export function addBlockedEmail(email) {
    addBlockedEmailToState(email);
    // Auto-save is triggered by state-manager.js
}

export function removeBlockedEmail(email) {
    removeBlockedEmailFromState(email);
    // Auto-save is triggered by state-manager.js
}

export function clearBlockedEmails() {
    clearBlockedEmailsFromState();
    // Auto-save is triggered by state-manager.js
}

/**
 * Build a filtered visitor_sessions query with common filters applied
 * @param {string} select - Fields to select (default: '*')
 * @returns {Object} - Supabase query with IP, device, and date filters applied
 */
export function buildVisitorQuery(select = '*') {
    let query = state.supabase.from('visitor_sessions').select(select);
    query = applyIPFilter(query);
    query = applyDeviceFilter(query);

    const dateFilter = getDateFilter();
    if (dateFilter?.start) {query = query.gte('created_at', dateFilter.start);}
    if (dateFilter?.end) {query = query.lte('created_at', dateFilter.end);}

    return query;
}

// Database query utilities
export async function getFilteredData(table, dateField, daysBack = null, ipField = null) {
    let query = state.supabase.from(table).select('*');

    if (daysBack) {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - daysBack);
        query = query.gte(dateField, startDate.toISOString());
    }

    const dateFilter = getDateFilter();
    if (dateFilter?.start) {query = query.gte(dateField, dateFilter.start);}
    if (dateFilter?.end) {query = query.lte(dateField, dateFilter.end);}

    // Apply IP filtering if field is specified
    if (ipField) {
        query = applyIPFilter(query, ipField);
    }

    return query;
}

// UI update utilities
export function updateUI(metrics) {
    Object.entries(metrics).forEach(([key, value]) => {
        const element = document.getElementById(key);
        if (element) {
            element.innerHTML = '';
            element.textContent = value;
        }
    });
}

export function updateLastUpdated() {
    document.getElementById('lastUpdated').textContent = new Date().toLocaleTimeString();
}

/**
 * Populate domain select dropdowns from config
 * Used by escape fund test cards - domains come from DOMAIN_ROUTING_CONFIG
 */
export function populateDomainDropdowns() {
    const domains = DOMAIN_ROUTING_CONFIG.domains || {};

    // Collect all domains in a consistent order
    const allDomains = [
        domains.frank_primary,
        domains.cat_redirect,
        domains.seahawks,
        domains.summer_save
    ].filter(Boolean);

    // Populate both select dropdowns
    ['frankDomainSelect', 'catDomainSelect'].forEach(selectId => {
        const select = document.getElementById(selectId);
        if (select) {
            select.innerHTML = allDomains
                .map(domain => `<option value="${domain}">${domain}</option>`)
                .join('');
        }
    });
}

// Show error messages
export function showError(message) {
    const errorDiv = document.getElementById('loginError');
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.remove('hidden');
        setTimeout(() => errorDiv.classList.add('hidden'), 5000);
    }
}

// CSV Export configuration - maps section to export settings
const CSV_EXPORT_CONFIGS = {
    overview: {
        table: 'visitor_sessions',
        ipField: 'ip_address',
        headers: ['IP Address', 'Connection Label', 'Browser', 'OS', 'Device', 'Country', 'Region', 'City', 'Created At', 'Duration (s)'],
        mapRow: s => [s.ip_address, s.connection_label, s.browser, s.operating_system, s.device_type, s.country, s.region, s.city, new Date(s.created_at).toLocaleString(), s.total_time_seconds || 0]
    },
    visitors: 'overview', // Same as overview
    geographic: {
        table: 'visitor_sessions',
        ipField: 'ip_address',
        headers: ['Country', 'Region', 'City', 'IP Address', 'Connection Label', 'Created At'],
        mapRow: s => [s.country, s.region, s.city, s.ip_address, s.connection_label, new Date(s.created_at).toLocaleString()]
    },
    devices: {
        table: 'visitor_sessions',
        ipField: 'ip_address',
        headers: ['Browser', 'OS', 'Device Type', 'IP Address', 'Connection Label', 'Created At'],
        mapRow: s => [s.browser, s.operating_system, s.device_type, s.ip_address, s.connection_label, new Date(s.created_at).toLocaleString()]
    },
    interactions: {
        table: 'click_events',
        ipField: null,
        headers: ['Element Type', 'Element Text', 'Element URL', 'Session ID', 'Timestamp'],
        mapRow: c => [c.element_type, c.element_text, c.element_url, c.session_id, new Date(c.timestamp).toLocaleString()]
    },
    'banner-edits': {
        table: 'user_banner_text',
        ipField: 'ip_address',
        headers: ['Text', 'Author', 'IP Address', 'Connection Label', 'Country', 'Region', 'City', 'Created At', 'Expires At'],
        mapRow: b => [b.text, b.author, b.ip_address, b.connection_label, b.country, b.region, b.city, new Date(b.created_at).toLocaleString(), new Date(b.expires_at).toLocaleString()]
    }
};

// CSV Export utilities
export async function exportToCSV() {
    const section = state.currentSection;
    let data = [];
    let filename = '';
    let headers = [];

    try {
        // Check for config-driven export first
        let config = CSV_EXPORT_CONFIGS[section];
        if (typeof config === 'string') {config = CSV_EXPORT_CONFIGS[config];} // Handle aliases

        if (config) {
            // Config-driven export
            const query = await getFilteredData(config.table, 'created_at', null, config.ipField);
            const { data: rawData } = await query;
            data = (rawData || []).map(row => config.mapRow(row).map(v => v || ''));
            headers = config.headers;
            filename = `${section}-${getDateString()}.csv`;
        } else {
            // Handle special cases that need custom logic
            switch(section) {
                case 'quotes': {
                    const { data: quotes } = await state.supabase
                        .from('quotes')
                        .select('*')
                        .order('id', { ascending: true });

                    data = (quotes || []).map(q => [
                        q.id || '',
                        q.text || '',
                        q.author || '',
                        q.type || '',
                        q.active ? 'Yes' : 'No',
                        q.weight || 1,
                        new Date(q.created_at).toLocaleString()
                    ]);
                    headers = ['ID', 'Text', 'Author', 'Type', 'Active', 'Weight', 'Created At'];
                    filename = `quotes-${getDateString()}.csv`;
                    break;
                }

                case 'settings': {
                    // Export comprehensive analytics data with all related tables
                    const settingsSessionsQuery = await getFilteredData('visitor_sessions', 'created_at', null, 'ip_address');
                    const { data: settingsSessions } = await settingsSessionsQuery;

                    if (!settingsSessions || settingsSessions.length === 0) {
                        data = [];
                        break;
                    }

                    // Fetch related data for all sessions
                    const sessionIds = settingsSessions.map(s => s.session_id);
                    const ipAddresses = [...new Set(settingsSessions.map(s => s.ip_address).filter(ip => ip))];

                    // Get page views for all sessions
                    const { data: allPageViews } = await state.supabase
                        .from('page_views')
                        .select('session_id, page_url, timestamp')
                        .in('session_id', sessionIds)
                        .order('timestamp', { ascending: true });

                    // Get click events for all sessions
                    const { data: allClickEvents } = await state.supabase
                        .from('click_events')
                        .select('session_id, element_type, element_text, timestamp')
                        .in('session_id', sessionIds)
                        .order('timestamp', { ascending: true });

                    // Get banner edits for matching IPs
                    const { data: allBannerEdits } = ipAddresses.length > 0
                        ? await state.supabase
                            .from('user_banner_text')
                            .select('ip_address, text, created_at')
                            .in('ip_address', ipAddresses)
                            .order('created_at', { ascending: true })
                        : { data: [] };

                    // Group related data by session/IP
                    const pageViewsBySession = {};
                    const clickEventsBySession = {};
                    const bannerEditsByIP = {};

                    allPageViews?.forEach(pv => {
                        if (!pageViewsBySession[pv.session_id]) {pageViewsBySession[pv.session_id] = [];}
                        pageViewsBySession[pv.session_id].push(pv);
                    });

                    allClickEvents?.forEach(ce => {
                        if (!clickEventsBySession[ce.session_id]) {clickEventsBySession[ce.session_id] = [];}
                        clickEventsBySession[ce.session_id].push(ce);
                    });

                    allBannerEdits?.forEach(be => {
                        if (!bannerEditsByIP[be.ip_address]) {bannerEditsByIP[be.ip_address] = [];}
                        bannerEditsByIP[be.ip_address].push(be);
                    });

                    headers = [
                        'Session ID', 'IP Address', 'Connection Label', 'User Agent', 'Browser', 'OS', 'Device Type',
                        'Screen Resolution', 'Language', 'Timezone', 'Country', 'Region', 'City',
                        'Referrer', 'Landing Page', 'Is Returning Visitor', 'Session Start', 'Session End',
                        'Total Time (s)', 'Page Views Count', 'Created At', 'Updated At',
                        'Page URLs Visited', 'Click Count', 'Click Elements', 'Banner Edit Text', 'Banner Edit Time'
                    ];
                    filename = `complete-analytics-${getDateString()}.csv`;

                    data = settingsSessions.map(s => {
                        // Get page views for this session
                        const sessionPageViews = pageViewsBySession[s.session_id] || [];
                        const pageUrls = sessionPageViews.map(pv => pv.page_url).join(', ');

                        // Get click events for this session
                        const sessionClicks = clickEventsBySession[s.session_id] || [];
                        const clickCount = sessionClicks.length;
                        const clickElements = sessionClicks
                            .map(ce => `${ce.element_type}${ce.element_text ? ':' + ce.element_text : ''}`)
                            .join(', ');

                        // Get banner edits for this IP within session timeframe
                        const sessionBanners = (bannerEditsByIP[s.ip_address] || []).filter(be => {
                            const bannerTime = new Date(be.created_at);
                            const sessionStart = s.session_start ? new Date(s.session_start) : null;
                            const sessionEnd = s.session_end ? new Date(s.session_end) : null;

                            if (!sessionStart) {return false;}

                            // Match if banner was created during session or within 1 hour after
                            const oneHourAfter = sessionEnd ? new Date(sessionEnd.getTime() + 3600000) : new Date(sessionStart.getTime() + 3600000);
                            return bannerTime >= sessionStart && bannerTime <= oneHourAfter;
                        });

                        const bannerText = sessionBanners.length > 0 ? sessionBanners[0].text : '';
                        const bannerTime = sessionBanners.length > 0 ? new Date(sessionBanners[0].created_at).toLocaleString() : '';

                        return [
                            s.session_id || '',
                            s.ip_address || '',
                            s.connection_label || '',
                            s.user_agent || '',
                            s.browser || '',
                            s.operating_system || '',
                            s.device_type || '',
                            s.screen_resolution || '',
                            s.language || '',
                            s.timezone || '',
                            s.country || '',
                            s.region || '',
                            s.city || '',
                            s.referrer || '',
                            s.landing_page || '',
                            s.is_returning_visitor ? 'Yes' : 'No',
                            s.session_start ? new Date(s.session_start).toLocaleString() : '',
                            s.session_end ? new Date(s.session_end).toLocaleString() : '',
                            s.total_time_seconds || 0,
                            s.page_views || 0,
                            new Date(s.created_at).toLocaleString(),
                            s.updated_at ? new Date(s.updated_at).toLocaleString() : '',
                            pageUrls,
                            clickCount,
                            clickElements,
                            bannerText,
                            bannerTime
                        ];
                    });
                    break;
                }

                default:
                    showError('No data available to export for this section');
                    return;
            }
        }

        if (data.length === 0) {
            showError('No data available to export');
            return;
        }

        // Convert to CSV
        const csvContent = [
            headers.join(','),
            ...data.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        // Download
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

    } catch (error) {
        console.error('CSV Export error:', error);
        showError('Error exporting data: ' + error.message);
    }
}

function getDateString() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}