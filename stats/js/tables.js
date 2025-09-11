// Tables Module
// Handles all table loading, rendering, and data display

import { state, getDateFilter, formatDateWithTimezone } from './utils.js';

export async function loadAllTables() {
    await Promise.all([
        loadRecentSessions(),
        loadGeographicDistribution(),
        loadOperatingSystems(),
        loadVisitorAnalytics(),
        loadClickEvents(),
        loadUniqueVisitorTable()
    ]);
}

export async function loadUniqueVisitorTable() {
    try {
        console.log('Loading unique visitor table...');
        
        // Get all session data for analysis
        let query = state.supabase
            .from('visitor_sessions')
            .select('*')
            .order('created_at', { ascending: false });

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
            
            // Update visit dates
            if (new Date(session.created_at) < new Date(stats.firstVisit)) {
                stats.firstVisit = session.created_at;
            }
            if (new Date(session.created_at) > new Date(stats.lastVisit)) {
                stats.lastVisit = session.created_at;
            }
        });

        // Sort by most recent activity and apply row limit
        const sortedVisitors = Object.values(visitorStats)
            .sort((a, b) => new Date(b.lastVisit) - new Date(a.lastVisit))
            .slice(0, state.maxVisitorRows === 1000 ? Object.keys(visitorStats).length : state.maxVisitorRows);

        const tbody = document.getElementById('uniqueVisitorsTableBody');
        if (!tbody) return;
        
        tbody.innerHTML = '';

        if (sortedVisitors.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="11" class="px-6 py-8 text-center text-dark-muted">
                        No unique visitor data found for the selected period
                    </td>
                </tr>
            `;
            return;
        }

        sortedVisitors.forEach(visitor => {
            const sessionCount = visitor.sessions.length;
            const avgSessionTime = sessionCount > 0 ? Math.round(visitor.totalTime / sessionCount / 60) : 0;
            const totalMinutes = Math.round(visitor.totalTime / 60);
            
            const visitorType = sessionCount > 3 ? 'High' : sessionCount > 1 ? 'Medium' : 'Low';
            const typeColor = sessionCount > 3 ? 'text-brand-pink' : sessionCount > 1 ? 'text-brand-blue' : 'text-brand-green';

            const row = document.createElement('tr');
            row.className = 'hover:bg-dark-elevated transition-colors';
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
                    <span class="px-2 py-1 text-xs bg-opacity-20 rounded-full ${typeColor.replace('text-', 'bg-')} ${typeColor}">
                        ${visitorType}
                    </span>
                </td>
            `;
            tbody.appendChild(row);
        });

        console.log(`Loaded ${sortedVisitors.length} unique visitors`);
    } catch (error) {
        console.error('Error loading unique visitor table:', error);
    }
}

export async function loadRecentSessions() {
    try {
        let query = state.supabase
            .from('visitor_sessions')
            .select('*')
            .order('created_at', { ascending: false });

        const dateFilter = getDateFilter();
        if (dateFilter && dateFilter.start) {
            query = query.gte('created_at', dateFilter.start);
        }
        if (dateFilter && dateFilter.end) {
            query = query.lte('created_at', dateFilter.end);
        }

        const { data } = await (state.maxRows === 1000 ? query : query.limit(state.maxRows));

        const tbody = document.getElementById('sessionsTableBody');
        if (!tbody) return;
        
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="px-6 py-8 text-center text-dark-muted">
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

            const row = document.createElement('tr');
            row.className = 'hover:bg-dark-elevated transition-colors';
            row.innerHTML = `
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text">
                    ${formatDateWithTimezone(session.created_at)}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-brand-blue font-mono">
                    ${session.ip_address || 'Unknown'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text">
                    ${(session.city || 'Unknown')}, ${(session.country || 'Unknown')}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text hidden lg:table-cell">
                    ${session.device_type || 'Unknown'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text hidden lg:table-cell">
                    ${session.browser || 'Unknown'}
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
    } catch (error) {
        console.error('Error loading recent sessions:', error);
    }
}

export async function loadGeographicDistribution() {
    try {
        const { data } = await state.supabase
            .from('visitor_sessions')
            .select('country, region, city, ip_address')
            .not('country', 'is', null);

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
        const { data } = await state.supabase
            .from('visitor_sessions')
            .select('operating_system');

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
        const { data: allSessions } = await state.supabase
            .from('visitor_sessions')
            .select('ip_address, is_returning_visitor, session_id');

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
        const [newResult, returningResult] = await Promise.all([
            state.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).eq('is_returning_visitor', false),
            state.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).eq('is_returning_visitor', true)
        ]);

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

export async function loadClickEvents() {
    try {
        const { data } = await state.supabase
            .from('click_events')
            .select('element_type, element_text, element_url, session_id, timestamp')
            .order('timestamp', { ascending: false });

        console.log('Click events data:', data);

        // Process click data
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

        const tbody = document.getElementById('clicksTableBody');
        if (!tbody) return;
        
        tbody.innerHTML = '';

        const sortedClicks = Object.entries(clickStats)
            .sort(([,a], [,b]) => b.clicks - a.clicks)
            .slice(0, 20);

        if (sortedClicks.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="px-6 py-8 text-center text-dark-muted">
                        No interaction data found for the selected period
                    </td>
                </tr>
            `;
            return;
        }

        sortedClicks.forEach(([key, stats]) => {
            const clickRate = stats.uniqueUsers.size > 0 ? 
                Math.round(stats.clicks / stats.uniqueUsers.size * 100) : 0;
            
            const row = document.createElement('tr');
            row.className = 'hover:bg-dark-elevated transition-colors';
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
                    ${stats.uniqueUsers.size}
                </td>
                <td class="px-4 py-3 text-sm text-brand-green">
                    ${clickRate}%
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Error loading click events:', error);
    }
}

export async function loadRecentSessions() {
    try {
        let query = state.supabase
            .from('visitor_sessions')
            .select('*')
            .order('created_at', { ascending: false });

        const dateFilter = getDateFilter();
        if (dateFilter && dateFilter.start) {
            query = query.gte('created_at', dateFilter.start);
        }
        if (dateFilter && dateFilter.end) {
            query = query.lte('created_at', dateFilter.end);
        }

        const { data } = await (state.maxRows === 1000 ? query : query.limit(state.maxRows));

        const tbody = document.getElementById('sessionsTableBody');
        if (!tbody) return;
        
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="px-6 py-8 text-center text-dark-muted">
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

            const row = document.createElement('tr');
            row.className = 'hover:bg-dark-elevated transition-colors';
            row.innerHTML = `
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text">
                    ${formatDateWithTimezone(session.created_at)}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-brand-blue font-mono">
                    ${session.ip_address || 'Unknown'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text">
                    ${(session.city || 'Unknown')}, ${(session.country || 'Unknown')}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text hidden lg:table-cell">
                    ${session.device_type || 'Unknown'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-dark-text hidden lg:table-cell">
                    ${session.browser || 'Unknown'}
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
    } catch (error) {
        console.error('Error loading recent sessions:', error);
    }
}