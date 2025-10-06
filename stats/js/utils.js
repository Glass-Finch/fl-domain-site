// Utility Functions for Analytics Dashboard
// Common helper functions used across modules

import supabaseConfig from '../../js/supabase-config.js';
import { StorageUtils } from '../../shared/utils.js';

// Global state variables
export const state = {
    supabase: null,
    charts: {},
    refreshInterval: null,
    currentTimePeriod: 30,
    selectedTimezone: 'auto',
    customStartDate: null,
    customEndDate: null,
    currentSection: 'overview',
    maxRows: 50,
    maxVisitorRows: 50,
    filteredIPs: []
};

// Initialize Supabase client
export async function initializeSupabase() {
    // Use the centralized supabase configuration
    state.supabase = await supabaseConfig.getClient();
    return state.supabase;
}

// Date and time utilities
export function getDateFilter() {
    if (state.currentTimePeriod === 'all') return null;
    
    return {
        start: state.customStartDate ? new Date(state.customStartDate).toISOString() : null,
        end: state.customEndDate ? new Date(state.customEndDate + 'T23:59:59').toISOString() : null
    };
}

export function updateDateInputsForPeriod() {
    const endDate = new Date();
    let startDate = new Date();
    
    switch(state.currentTimePeriod) {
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
            startDate.setDate(endDate.getDate() - 30);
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
        if (result.hasOwnProperty(date)) result[date]++;
    });
    
    return result;
}

export function processDeviceData(data) {
    const counts = { mobile: 0, desktop: 0, tablet: 0 };
    data?.forEach(session => {
        const device = session.device_type || 'desktop';
        if (counts.hasOwnProperty(device)) counts[device]++;
    });
    return counts;
}

// IP filtering utilities
export function loadFilteredIPs() {
    let ips = StorageUtils.getItem('filteredIPs', []);
    // Clean out null/undefined/empty values
    state.filteredIPs = ips.filter(ip => ip && ip !== 'null' && ip !== 'undefined');
    // Save cleaned version back to prevent future issues
    if (ips.length !== state.filteredIPs.length) {
        saveFilteredIPs();
    }
}

export function getValidFilteredIPs() {
    return state.filteredIPs.filter(ip => ip && ip !== 'null' && ip !== 'undefined');
}

export function saveFilteredIPs() {
    StorageUtils.setItem('filteredIPs', state.filteredIPs);
}

export function addFilteredIP(ip) {
    if (!state.filteredIPs.includes(ip)) {
        state.filteredIPs.push(ip);
        saveFilteredIPs();
    }
}

export function removeFilteredIP(ip) {
    const index = state.filteredIPs.indexOf(ip);
    if (index > -1) {
        state.filteredIPs.splice(index, 1);
        saveFilteredIPs();
    }
}

export function clearFilteredIPs() {
    state.filteredIPs = [];
    saveFilteredIPs();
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
    if (dateFilter?.start) query = query.gte(dateField, dateFilter.start);
    if (dateFilter?.end) query = query.lte(dateField, dateFilter.end);

    // Apply IP filtering if field is specified and IPs are filtered
    if (ipField && state.filteredIPs.length > 0) {
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IP addresses contain dots which are PostgREST reserved characters
            // Each IP must be wrapped in quotes: ("192.168.1.1","10.0.0.1")
            query = query.not(ipField, 'in', `("${validFilteredIPs.join('","')}")`);
        }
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

// Show error messages
export function showError(message) {
    const errorDiv = document.getElementById('loginError');
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.remove('hidden');
        setTimeout(() => errorDiv.classList.add('hidden'), 5000);
    }
}

// CSV Export utilities
export async function exportToCSV() {
    const section = state.currentSection;
    let data = [];
    let filename = '';
    let headers = [];

    try {
        switch(section) {
            case 'overview':
                // Export all overview metrics
                const sessionsQuery = await getFilteredData('visitor_sessions', 'created_at', null, 'ip_address');
                const { data: sessions } = await sessionsQuery;

                data = sessions || [];
                headers = ['IP Address', 'Browser', 'OS', 'Device', 'Country', 'Region', 'City', 'Created At', 'Duration (s)'];
                filename = `overview-${getDateString()}.csv`;

                data = data.map(s => [
                    s.ip_address || '',
                    s.browser || '',
                    s.operating_system || '',
                    s.device_type || '',
                    s.country || '',
                    s.region || '',
                    s.city || '',
                    new Date(s.created_at).toLocaleString(),
                    s.total_time_seconds || 0
                ]);
                break;

            case 'visitors':
                const visitorSessionsQuery = await getFilteredData('visitor_sessions', 'created_at', null, 'ip_address');
                const { data: visitorSessions } = await visitorSessionsQuery;
                data = visitorSessions || [];
                headers = ['IP Address', 'Browser', 'OS', 'Device', 'Country', 'Region', 'City', 'Created At', 'Duration (s)'];
                filename = `visitors-${getDateString()}.csv`;

                data = data.map(s => [
                    s.ip_address || '',
                    s.browser || '',
                    s.operating_system || '',
                    s.device_type || '',
                    s.country || '',
                    s.region || '',
                    s.city || '',
                    new Date(s.created_at).toLocaleString(),
                    s.total_time_seconds || 0
                ]);
                break;

            case 'geographic':
                const geoSessionsQuery = await getFilteredData('visitor_sessions', 'created_at', null, 'ip_address');
                const { data: geoSessions } = await geoSessionsQuery;
                data = geoSessions || [];
                headers = ['Country', 'Region', 'City', 'IP Address', 'Created At'];
                filename = `geographic-${getDateString()}.csv`;

                data = data.map(s => [
                    s.country || '',
                    s.region || '',
                    s.city || '',
                    s.ip_address || '',
                    new Date(s.created_at).toLocaleString()
                ]);
                break;

            case 'devices':
                const deviceSessionsQuery = await getFilteredData('visitor_sessions', 'created_at', null, 'ip_address');
                const { data: deviceSessions } = await deviceSessionsQuery;
                data = deviceSessions || [];
                headers = ['Browser', 'OS', 'Device Type', 'IP Address', 'Created At'];
                filename = `devices-${getDateString()}.csv`;

                data = data.map(s => [
                    s.browser || '',
                    s.operating_system || '',
                    s.device_type || '',
                    s.ip_address || '',
                    new Date(s.created_at).toLocaleString()
                ]);
                break;

            case 'interactions':
                const clicksQuery = await getFilteredData('click_events', 'created_at');
                const { data: clicks } = await clicksQuery;
                data = clicks || [];
                headers = ['Element', 'Page URL', 'Session IP', 'Created At'];
                filename = `interactions-${getDateString()}.csv`;

                data = data.map(c => [
                    c.element_clicked || '',
                    c.page_url || '',
                    c.session_ip || '',
                    new Date(c.created_at).toLocaleString()
                ]);
                break;

            case 'quotes':
                const { data: quotes } = await state.supabase
                    .from('quotes')
                    .select('*')
                    .order('id', { ascending: true });

                data = quotes || [];
                headers = ['ID', 'Text', 'Author', 'Type', 'Active', 'Weight', 'Created At'];
                filename = `quotes-${getDateString()}.csv`;

                data = data.map(q => [
                    q.id || '',
                    q.text || '',
                    q.author || '',
                    q.type || '',
                    q.active ? 'Yes' : 'No',
                    q.weight || 1,
                    new Date(q.created_at).toLocaleString()
                ]);
                break;

            case 'banner-edits':
                const bannerEditsQuery = await getFilteredData('user_banner_text', 'created_at', null, 'ip_address');
                const { data: bannerEdits } = await bannerEditsQuery;
                data = bannerEdits || [];
                headers = ['Text', 'Author', 'IP Address', 'Country', 'Region', 'City', 'Created At', 'Expires At'];
                filename = `banner-edits-${getDateString()}.csv`;

                data = data.map(b => [
                    b.text || '',
                    b.author || '',
                    b.ip_address || '',
                    b.country || '',
                    b.region || '',
                    b.city || '',
                    new Date(b.created_at).toLocaleString(),
                    new Date(b.expires_at).toLocaleString()
                ]);
                break;

            case 'settings':
                // Export all sessions data when on settings page
                const settingsSessionsQuery = await getFilteredData('visitor_sessions', 'created_at', null, 'ip_address');
                const { data: settingsSessions } = await settingsSessionsQuery;
                data = settingsSessions || [];
                headers = ['IP Address', 'Browser', 'OS', 'Device', 'Country', 'Region', 'City', 'Created At', 'Duration (s)'];
                filename = `all-data-${getDateString()}.csv`;

                data = data.map(s => [
                    s.ip_address || '',
                    s.browser || '',
                    s.operating_system || '',
                    s.device_type || '',
                    s.country || '',
                    s.region || '',
                    s.city || '',
                    new Date(s.created_at).toLocaleString(),
                    s.total_time_seconds || 0
                ]);
                break;

            default:
                showError('No data available to export for this section');
                return;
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