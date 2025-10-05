// Analytics Data Module  
// Handles data loading, processing, and KPI calculations

import { state, getDateFilter, updateUI, updateLastUpdated } from './utils.js';
import { loadAllCharts } from './charts.js';
import { loadAllTables } from './tables.js';

export async function loadAnalyticsData() {
    try {
        console.log('loadAnalyticsData called');
        updateLastUpdated();

        console.log('Loading key metrics...');
        await loadKeyMetrics();

        console.log('Loading charts...');
        await loadAllCharts();

        console.log('Loading tables...');
        await loadAllTables();

        console.log('Analytics data loaded successfully');
    } catch (error) {
        console.error('Error loading analytics data:', error);
    }
}

// Alias for IP filter apply
export const loadAllData = loadAnalyticsData;

export async function loadKeyMetrics() {
    try {
        const dateFilter = getDateFilter();

        // Base queries for unique visitors (using ip_address as unique identifier)
        let uniqueQuery = state.supabase.from('visitor_sessions').select('ip_address');
        let totalSessionsQuery = state.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true });
        let sessionsQuery = state.supabase.from('visitor_sessions').select('total_time_seconds').not('total_time_seconds', 'is', null);
        let pageViewsQuery = state.supabase.from('page_views').select('*', { count: 'exact', head: true });

        // Apply IP filtering
        if (state.filteredIPs.length > 0) {
            uniqueQuery = uniqueQuery.not('ip_address', 'in', `(${state.filteredIPs.join(',')})`);
            totalSessionsQuery = totalSessionsQuery.not('ip_address', 'in', `(${state.filteredIPs.join(',')})`);
            sessionsQuery = sessionsQuery.not('ip_address', 'in', `(${state.filteredIPs.join(',')})`);
            pageViewsQuery = pageViewsQuery.not('ip_address', 'in', `(${state.filteredIPs.join(',')})`);
        }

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