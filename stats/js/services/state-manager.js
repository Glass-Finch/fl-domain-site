// Consolidated State Manager for Stats Dashboard
// Replaces dual state objects in utils.js and visitor-logs.js

import supabaseConfig from '../../../js/supabase-config.js';

// ============================================================================
// DASHBOARD STATE - Global settings that affect the entire dashboard
// ============================================================================
const dashboardState = {
    supabase: null,
    charts: {},
    refreshInterval: null,
    currentTimePeriod: '90',
    selectedTimezone: 'auto',
    customStartDate: null,
    customEndDate: null,
    currentSection: 'overview',
    maxRows: 50,
    maxVisitorRows: 50,
    filteredIPs: [],
    selectedDeviceLabel: ''
};

// ============================================================================
// VISITOR LOGS STATE - Specific to the visitor logs module
// ============================================================================
const visitorLogsState = {
    currentFile: null,
    parsedData: null,
    fieldMapping: null,
    csvTimezone: 'America/Chicago',
    currentSnapshotId: null,
    currentSnapshot: null,
    currentEvents: null,
    visitorLogsDeviceFilter: ''
};

// ============================================================================
// SUPABASE CLIENT (shared)
// ============================================================================
let supabaseClient = null;

export async function getSupabaseClient() {
    if (!supabaseClient) {
        supabaseClient = await supabaseConfig.getClient();
        dashboardState.supabase = supabaseClient;
    }
    return supabaseClient;
}

// ============================================================================
// DASHBOARD STATE ACCESSORS
// ============================================================================

export function getDashboardState() {
    return { ...dashboardState };
}

export function setDashboardState(key, value) {
    if (key in dashboardState) {
        dashboardState[key] = value;
    } else {
        console.warn(`Unknown dashboard state key: ${key}`);
    }
}

export function updateDashboardState(updates) {
    Object.keys(updates).forEach(key => {
        if (key in dashboardState) {
            dashboardState[key] = updates[key];
        }
    });
}

// Specific getters for common operations
export function getDateFilter() {
    if (dashboardState.currentTimePeriod === 'all') return null;

    return {
        start: dashboardState.customStartDate
            ? new Date(dashboardState.customStartDate).toISOString()
            : null,
        end: dashboardState.customEndDate
            ? new Date(dashboardState.customEndDate + 'T23:59:59').toISOString()
            : null
    };
}

export function getDeviceFilter() {
    return dashboardState.selectedDeviceLabel || null;
}

export function getTimezone() {
    return dashboardState.selectedTimezone;
}

export function setTimezone(timezone) {
    dashboardState.selectedTimezone = timezone;
}

// ============================================================================
// VISITOR LOGS STATE ACCESSORS
// ============================================================================

export function getVisitorLogsState() {
    return { ...visitorLogsState };
}

export function setVisitorLogsState(key, value) {
    if (key in visitorLogsState) {
        visitorLogsState[key] = value;
    } else {
        console.warn(`Unknown visitor logs state key: ${key}`);
    }
}

export function updateVisitorLogsState(updates) {
    Object.keys(updates).forEach(key => {
        if (key in visitorLogsState) {
            visitorLogsState[key] = updates[key];
        }
    });
}

// Snapshot-specific helpers
export function getCurrentSnapshot() {
    return {
        id: visitorLogsState.currentSnapshotId,
        data: visitorLogsState.currentSnapshot,
        events: visitorLogsState.currentEvents
    };
}

export function setCurrentSnapshot(id, data, events = null) {
    visitorLogsState.currentSnapshotId = id;
    visitorLogsState.currentSnapshot = data;
    if (events !== null) {
        visitorLogsState.currentEvents = events;
    }
}

export function clearCurrentSnapshot() {
    visitorLogsState.currentSnapshotId = null;
    visitorLogsState.currentSnapshot = null;
    visitorLogsState.currentEvents = null;
}

export function getCachedEvents() {
    return visitorLogsState.currentEvents;
}

export function setCachedEvents(events) {
    visitorLogsState.currentEvents = events;
}

// ============================================================================
// IP FILTERING (kept in dashboard state but with helper functions)
// ============================================================================

export function getFilteredIPs() {
    return dashboardState.filteredIPs.filter(ip => ip && ip !== 'null' && ip !== 'undefined');
}

export function addFilteredIP(ip) {
    if (!dashboardState.filteredIPs.includes(ip)) {
        dashboardState.filteredIPs.push(ip);
    }
}

export function removeFilteredIP(ip) {
    const index = dashboardState.filteredIPs.indexOf(ip);
    if (index > -1) {
        dashboardState.filteredIPs.splice(index, 1);
    }
}

export function setFilteredIPs(ips) {
    dashboardState.filteredIPs = ips.filter(ip => ip && ip !== 'null' && ip !== 'undefined');
}

export function clearFilteredIPs() {
    dashboardState.filteredIPs = [];
}

// ============================================================================
// CHARTS STATE
// ============================================================================

export function getChart(name) {
    return dashboardState.charts[name];
}

export function setChart(name, chart) {
    dashboardState.charts[name] = chart;
}

export function destroyChart(name) {
    if (dashboardState.charts[name]) {
        dashboardState.charts[name].destroy();
        delete dashboardState.charts[name];
    }
}

export function destroyAllCharts() {
    Object.keys(dashboardState.charts).forEach(name => {
        if (dashboardState.charts[name]?.destroy) {
            dashboardState.charts[name].destroy();
        }
    });
    dashboardState.charts = {};
}

// ============================================================================
// BACKWARDS COMPATIBILITY EXPORTS
// These maintain the old API so existing code continues to work
// TODO: Gradually migrate consumers to use specific accessors
// ============================================================================

// Legacy state object export (for utils.js compatibility)
// This is a proxy that reads/writes to dashboardState
export const state = new Proxy(dashboardState, {
    get(target, prop) {
        if (prop === 'supabase' && !target.supabase) {
            console.warn('Accessing supabase before initialization. Use getSupabaseClient() instead.');
        }
        return target[prop];
    },
    set(target, prop, value) {
        target[prop] = value;
        return true;
    }
});

// Legacy visitor logs state (for visitor-logs.js compatibility)
// Returns combined state for backwards compatibility
export function getLegacyVisitorLogsState() {
    return {
        ...visitorLogsState,
        supabase: supabaseClient,
        selectedTimezone: dashboardState.selectedTimezone
    };
}
