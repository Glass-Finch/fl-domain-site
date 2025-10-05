// Utility Functions for Analytics Dashboard
// Common helper functions used across modules

import supabaseConfig from '../../js/supabase-config.js';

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

export function formatDateWithTimezone(dateString) {
    const date = new Date(dateString);
    
    if (state.selectedTimezone === 'auto') {
        return date.toLocaleString();
    }
    
    return date.toLocaleString('en-US', {
        timeZone: state.selectedTimezone,
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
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
    const saved = localStorage.getItem('filteredIPs');
    if (saved) {
        try {
            state.filteredIPs = JSON.parse(saved);
        } catch (e) {
            state.filteredIPs = [];
        }
    }
}

export function saveFilteredIPs() {
    localStorage.setItem('filteredIPs', JSON.stringify(state.filteredIPs));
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
        query = query.not(ipField, 'in', `(${state.filteredIPs.join(',')})`);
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
            console.log(`Updated ${key}:`, value);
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