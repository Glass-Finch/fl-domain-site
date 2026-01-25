// Consolidated State Manager for Stats Dashboard
// Replaces dual state objects in utils.js and visitor-logs.js

import supabaseConfig from '../../../js/supabase-config.js';

// ============================================================================
// SETTINGS PERSISTENCE CONFIGURATION
// ============================================================================
const PERSISTED_KEYS = [
    'filteredIPs',
    'blockedEmails',
    'currentTimePeriod',
    'selectedTimezone',
    'selectedDeviceLabel',
    'maxRows',
    'maxVisitorRows',
    'customStartDate',
    'customEndDate'
];

// Persistence state (used by shouldPersist and save functions)
let saveTimeout = null;
let settingsLoaded = false;

/**
 * Check if a key should trigger persistence
 */
function shouldPersist(key) {
    return settingsLoaded && PERSISTED_KEYS.includes(key);
}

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
    blockedEmails: [],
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

/**
 * Force the Supabase client to refresh its session from storage.
 * Call this after login to ensure the client uses the new session.
 */
export async function refreshSupabaseSession() {
    const client = await getSupabaseClient();
    // This forces the client to re-read the session from storage
    const { data: { session }, error } = await client.auth.getSession();
    if (error) {
        console.error('Failed to refresh session:', error);
    } else if (session) {
        console.log('Session refreshed for user:', session.user.email);
    }
    return session;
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
        // Auto-save when persisted keys change
        if (shouldPersist(key)) {
            debouncedSaveSettings();
        }
    } else {
        console.warn(`Unknown dashboard state key: ${key}`);
    }
}

export function updateDashboardState(updates) {
    let needsSave = false;
    Object.keys(updates).forEach(key => {
        if (key in dashboardState) {
            dashboardState[key] = updates[key];
            if (PERSISTED_KEYS.includes(key)) {
                needsSave = true;
            }
        }
    });
    if (needsSave && settingsLoaded) {
        debouncedSaveSettings();
    }
}

// Specific getters for common operations
export function getDateFilter() {
    if (dashboardState.currentTimePeriod === 'all') {return null;}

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
        if (settingsLoaded) {debouncedSaveSettings();}
    }
}

export function removeFilteredIP(ip) {
    const index = dashboardState.filteredIPs.indexOf(ip);
    if (index > -1) {
        dashboardState.filteredIPs.splice(index, 1);
        if (settingsLoaded) {debouncedSaveSettings();}
    }
}

export function setFilteredIPs(ips) {
    dashboardState.filteredIPs = ips.filter(ip => ip && ip !== 'null' && ip !== 'undefined');
    // Note: Don't auto-save here - setFilteredIPs is called during initial load
}

export function clearFilteredIPs() {
    dashboardState.filteredIPs = [];
    if (settingsLoaded) {debouncedSaveSettings();}
}

// ============================================================================
// EMAIL BLOCKLIST (for hiding test emails from newsletter stats)
// ============================================================================

export function getBlockedEmails() {
    return dashboardState.blockedEmails.filter(e => e && e !== 'null' && e !== 'undefined');
}

export function addBlockedEmail(email) {
    const normalized = email.toLowerCase().trim();
    if (normalized && !dashboardState.blockedEmails.includes(normalized)) {
        dashboardState.blockedEmails.push(normalized);
        if (settingsLoaded) {debouncedSaveSettings();}
    }
}

export function removeBlockedEmail(email) {
    const index = dashboardState.blockedEmails.indexOf(email);
    if (index > -1) {
        dashboardState.blockedEmails.splice(index, 1);
        if (settingsLoaded) {debouncedSaveSettings();}
    }
}

export function clearBlockedEmails() {
    dashboardState.blockedEmails = [];
    if (settingsLoaded) {debouncedSaveSettings();}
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
// SETTINGS PERSISTENCE (Supabase)
// ============================================================================

/**
 * Load persisted settings from Supabase
 * Call this after Supabase client is initialized
 */
export async function loadPersistedSettings() {
    try {
        const client = await getSupabaseClient();
        const { data, error } = await client
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'dashboard_settings')
            .single();

        if (error && error.code !== 'PGRST116') {
            // PGRST116 = no rows returned, which is fine for first-time use
            console.warn('Failed to load settings:', error);
            return;
        }

        if (data?.setting_value) {
            const s = data.setting_value;
            PERSISTED_KEYS.forEach(key => {
                if (s[key] !== undefined && s[key] !== null) {
                    dashboardState[key] = s[key];
                }
            });
            settingsLoaded = true;
            console.log('Dashboard settings loaded from Supabase');
        }
    } catch (e) {
        console.warn('Failed to load settings, using defaults:', e);
    }
}

/**
 * Save persisted settings to Supabase
 */
export async function savePersistedSettings() {
    try {
        const settings = {};
        PERSISTED_KEYS.forEach(key => {
            settings[key] = dashboardState[key];
        });

        const client = await getSupabaseClient();
        const { error } = await client
            .from('app_settings')
            .upsert({
                setting_key: 'dashboard_settings',
                setting_value: settings,
                updated_at: new Date().toISOString()
            }, { onConflict: 'setting_key' });

        if (error) {
            console.warn('Failed to save settings:', error);
        } else {
            console.log('Dashboard settings saved to Supabase');
        }
    } catch (e) {
        console.warn('Failed to save settings:', e);
    }
}

/**
 * Debounced save to avoid too many DB writes
 * Waits 1 second after last change before saving
 */
export function debouncedSaveSettings() {
    if (saveTimeout) {clearTimeout(saveTimeout);}
    saveTimeout = setTimeout(savePersistedSettings, 1000);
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
        // Auto-save when persisted keys change
        if (shouldPersist(prop)) {
            debouncedSaveSettings();
        }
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
