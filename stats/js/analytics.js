// Analytics Data Module  
// Handles data loading, processing, and KPI calculations

import { state, getDateFilter, updateUI, updateLastUpdated, getValidFilteredIPs, applyDeviceFilter } from './utils.js';
import { loadAllCharts } from './charts.js';
import { loadAllTables } from './tables.js';

export async function loadAnalyticsData() {
    try {
        updateLastUpdated();
        await loadKeyMetrics();
        await loadAllCharts();
        await loadAllTables();

        // Load overview widgets (non-blocking)
        loadOverviewWidgets();
    } catch (error) {
        console.error('Error loading analytics data:', error);
    }
}

async function loadOverviewWidgets() {
    try {
        const quotesModule = await import('./quotes.js');
        await quotesModule.loadOverviewQuote();
        await quotesModule.loadRecentBannerEdits();

        // Load Cat's Escape Fund activity widget
        const catActivityModule = await import('./cat-activity.js');
        await catActivityModule.loadCatActivity();
    } catch (widgetError) {
        console.error('Error loading overview widgets:', widgetError);
    }
}

// Alias for IP filter apply
export const loadAllData = loadAnalyticsData;

export async function loadKeyMetrics() {
    try {
        // Ensure supabase is initialized
        if (!state.supabase) {
            console.error('Supabase not initialized in loadKeyMetrics');
            return;
        }

        const dateFilter = getDateFilter();

        // Base queries for unique visitors (using ip_address as unique identifier)
        let uniqueQuery = state.supabase.from('visitor_sessions').select('ip_address');
        let totalSessionsQuery = state.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true });
        let sessionsQuery = state.supabase.from('visitor_sessions').select('total_time_seconds').not('total_time_seconds', 'is', null);
        let pageViewsQuery = state.supabase.from('page_views').select('*, visitor_sessions!inner(ip_address)', { count: 'exact', head: true });

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            uniqueQuery = uniqueQuery.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
            totalSessionsQuery = totalSessionsQuery.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
            sessionsQuery = sessionsQuery.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
            // Filter page_views via JOIN with visitor_sessions
            pageViewsQuery = pageViewsQuery.not('visitor_sessions.ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        // Apply device filter
        uniqueQuery = applyDeviceFilter(uniqueQuery);
        totalSessionsQuery = applyDeviceFilter(totalSessionsQuery);
        sessionsQuery = applyDeviceFilter(sessionsQuery);
        // Note: pageViewsQuery filtering by device_label would require the JOIN, so we skip it here
        // and rely on visitor_sessions filtering

        // Apply date filters
        if (dateFilter?.start) {
            uniqueQuery = uniqueQuery.gte('created_at', dateFilter.start);
            totalSessionsQuery = totalSessionsQuery.gte('created_at', dateFilter.start);
            sessionsQuery = sessionsQuery.gte('created_at', dateFilter.start);
            pageViewsQuery = pageViewsQuery.gte('created_at', dateFilter.start);
        }
        if (dateFilter?.end) {
            uniqueQuery = uniqueQuery.lte('created_at', dateFilter.end);
            totalSessionsQuery = totalSessionsQuery.lte('created_at', dateFilter.end);
            sessionsQuery = sessionsQuery.lte('created_at', dateFilter.end);
            pageViewsQuery = pageViewsQuery.lte('created_at', dateFilter.end);
        }

        const [uniqueResult, totalSessionsResult, sessionsResult, pageViewsResult] = await Promise.all([
            uniqueQuery, totalSessionsQuery, sessionsQuery, pageViewsQuery
        ]);

        // Calculate unique visitors by counting distinct IP addresses
        const uniqueIPs = new Set();
        uniqueResult.data?.forEach(session => {
            if (session.ip_address) {
                uniqueIPs.add(session.ip_address);
            }
        });

        const avgTime = sessionsResult.data?.length > 0 ? 
            sessionsResult.data.reduce((sum, s) => sum + (s.total_time_seconds || 0), 0) / sessionsResult.data.length : 0;

        const uniqueCount = uniqueIPs.size;
        const totalSessions = totalSessionsResult.count || 0;
        const sessionsPerVisitor = uniqueCount > 0 ? (totalSessions / uniqueCount).toFixed(1) : '0';

        updateUI({
            uniqueVisitors: uniqueCount.toLocaleString(),
            totalSessions: totalSessions.toLocaleString(),
            avgSessionTime: Math.round(avgTime / 60),
            totalPageViews: (pageViewsResult.count || 0).toLocaleString()
        });

        // Update change indicators
        const changeElement = document.getElementById('sessionsChange');
        if (changeElement) {
            changeElement.textContent = `${sessionsPerVisitor} sessions/visitor`;
        }

    } catch (error) {
        console.error('Error loading key metrics:', error);
    }
}

// Data reset functionality
export async function resetData() {
    if (!confirm('⚠️ This will permanently delete ALL analytics data.\n\nAre you absolutely sure you want to continue?')) {
        return;
    }

    try {
        await Promise.all([
            state.supabase.from('click_events').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
            state.supabase.from('page_views').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
            state.supabase.from('visitor_sessions').delete().neq('id', '00000000-0000-0000-0000-000000000000')
        ]);

        alert('✅ All analytics data has been reset successfully!');
        loadAnalyticsData();
    } catch (error) {
        console.error('Error resetting data:', error);
        alert('❌ Error resetting data. Check console for details.');
    }
}