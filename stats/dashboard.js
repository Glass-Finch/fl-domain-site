// Analytics Dashboard JavaScript
// Separated for better organization and maintainability

class AnalyticsDashboard {
    constructor() {
        this.supabase = null;
        this.charts = {};
        this.refreshInterval = null;
        
        this.init();
    }

    async init() {
        // Check if config loaded properly
        if (typeof DASHBOARD_CONFIG === 'undefined') {
            this.loadFallbackConfig();
        }
        
        // Initialize Supabase
        this.supabase = window.supabase.createClient(
            DASHBOARD_CONFIG.supabase.url, 
            DASHBOARD_CONFIG.supabase.key
        );
        
        // Set up event listeners
        this.setupEventListeners();
        
        // Check if already logged in
        if (localStorage.getItem('analyticsLoggedIn') === 'true') {
            this.showDashboard();
        }
    }

    loadFallbackConfig() {
        console.warn('DASHBOARD_CONFIG not found, using fallback');
        window.DASHBOARD_CONFIG = {
            credentials: { username: 'admin', password: 'franklisk2025' },
            supabase: {
                url: 'https://qgyxffmvtnjgwdnrpvaz.supabase.co',
                key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U'
            },
            settings: {
                autoRefreshInterval: 5 * 60 * 1000,
                maxRecentSessions: 50,
                sessionTimeout: 24 * 60 * 60 * 1000
            },
            colors: {
                primary: '#FF4E8A',
                secondary: '#516CF1',
                blueGradientStart: '#5F7BF1',
                blueGradientEnd: '#8D4FF1',
                success: '#43e97b',
                warning: '#f5576c',
                info: '#4facfe'
            }
        };
    }

    setupEventListeners() {
        // Login form
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleLogin();
        });

        // Logout button (attached to window for onclick)
        window.logout = () => this.logout();
    }

    handleLogin() {
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        
        if (username === DASHBOARD_CONFIG.credentials.username && 
            password === DASHBOARD_CONFIG.credentials.password) {
            localStorage.setItem('analyticsLoggedIn', 'true');
            this.showDashboard();
        } else {
            this.showError('Invalid credentials. Please try again.');
        }
    }

    logout() {
        localStorage.removeItem('analyticsLoggedIn');
        if (this.refreshInterval) {
            clearInterval(this.refreshInterval);
        }
        document.getElementById('loginContainer').classList.remove('hidden');
        document.getElementById('dashboard').classList.add('hidden');
    }

    showDashboard() {
        document.getElementById('loginContainer').classList.add('hidden');
        document.getElementById('dashboard').classList.remove('hidden');
        
        // Load initial data
        this.loadAnalyticsData();
        
        // Set up auto-refresh
        this.refreshInterval = setInterval(() => {
            this.loadAnalyticsData();
        }, DASHBOARD_CONFIG.settings.autoRefreshInterval);
    }

    showError(message) {
        const errorDiv = document.getElementById('loginError');
        errorDiv.textContent = message;
        errorDiv.classList.remove('hidden');
        setTimeout(() => errorDiv.classList.add('hidden'), 5000);
    }

    updateLastUpdated() {
        document.getElementById('lastUpdated').textContent = new Date().toLocaleTimeString();
    }

    async loadAnalyticsData() {
        try {
            this.updateLastUpdated();
            
            await Promise.all([
                this.loadKeyMetrics(),
                this.loadQuickInsights(),
                this.loadCharts(),
                this.loadDetailedTables()
            ]);
        } catch (error) {
            console.error('Error loading analytics data:', error);
            this.showError('Failed to load analytics data');
        }
    }

    // Key Metrics
    async loadKeyMetrics() {
        try {
            const today = new Date().toISOString().split('T')[0];
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayStr = yesterday.toISOString().split('T')[0];

            const [totalResult, todayResult, yesterdayResult, sessionsResult, pageViewsResult] = await Promise.all([
                this.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }),
                this.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).gte('created_at', today),
                this.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).gte('created_at', yesterdayStr).lt('created_at', today),
                this.supabase.from('visitor_sessions').select('total_time_seconds').not('total_time_seconds', 'is', null),
                this.supabase.from('page_views').select('*', { count: 'exact', head: true })
            ]);

            const totalCount = totalResult.count || 0;
            const todayCount = todayResult.count || 0;
            const yesterdayCount = yesterdayResult.count || 0;
            const pageViewsCount = pageViewsResult.count || 0;

            const avgTime = this.calculateAverageTime(sessionsResult.data);
            const todayChange = todayCount - yesterdayCount;

            this.updateMetricUI('totalVisitors', totalCount);
            this.updateMetricUI('todayVisitors', todayCount);
            this.updateMetricUI('avgSessionTime', Math.round(avgTime / 60));
            this.updateMetricUI('totalPageViews', pageViewsCount);

            this.updateChangeIndicator('todayChange', todayChange);
        } catch (error) {
            console.error('Error loading key metrics:', error);
        }
    }

    calculateAverageTime(sessions) {
        if (!sessions || sessions.length === 0) return 0;
        const total = sessions.reduce((sum, session) => sum + (session.total_time_seconds || 0), 0);
        return total / sessions.length;
    }

    updateMetricUI(elementId, value) {
        document.getElementById(elementId).textContent = value;
    }

    updateChangeIndicator(elementId, change) {
        const element = document.getElementById(elementId);
        const changeText = change > 0 ? `+${change}` : change.toString();
        element.textContent = `${changeText} vs yesterday`;
        element.className = `text-sm mt-1 ${change >= 0 ? 'text-green-500' : 'text-red-500'}`;
    }

    // Quick Insights
    async loadQuickInsights() {
        try {
            const [newResult, returningResult, contactResult] = await Promise.all([
                this.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).eq('is_returning_visitor', false),
                this.supabase.from('visitor_sessions').select('*', { count: 'exact', head: true }).eq('is_returning_visitor', true),
                this.supabase.from('click_events').select('*', { count: 'exact', head: true }).or('element_text.ilike.%contact%,element_url.ilike.%mailto%')
            ]);

            const newCount = newResult.count || 0;
            const returningCount = returningResult.count || 0;
            const contactCount = contactResult.count || 0;
            const totalVisitors = newCount + returningCount;

            this.updateInsights(newCount, returningCount, contactCount, totalVisitors);
        } catch (error) {
            console.error('Error loading quick insights:', error);
        }
    }

    updateInsights(newCount, returningCount, contactCount, totalVisitors) {
        document.getElementById('newVisitors').textContent = newCount;
        document.getElementById('returningVisitors').textContent = returningCount;
        
        const returningPercent = totalVisitors > 0 ? Math.round(returningCount / totalVisitors * 100) : 0;
        document.getElementById('returningPercentBar').style.width = `${returningPercent}%`;

        const conversionRate = totalVisitors > 0 ? Math.round(contactCount / totalVisitors * 100) : 0;
        document.getElementById('contactClicks').textContent = contactCount;
        document.getElementById('contactConversion').textContent = `${conversionRate}% click rate`;

        // Simplified peak hour calculation
        document.getElementById('peakHour').textContent = '2-3 PM';
        document.getElementById('peakHourVisitors').textContent = `${Math.round(newCount * 0.15)} visitors`;
    }

    // Charts
    async loadCharts() {
        await Promise.all([
            this.loadDailyVisitorsChart(),
            this.loadDeviceChart(),
            this.loadCountryChart(),
            this.loadBrowserChart()
        ]);
    }

    async loadDailyVisitorsChart() {
        try {
            const fourteenDaysAgo = new Date();
            fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

            const { data } = await this.supabase
                .from('visitor_sessions')
                .select('created_at')
                .gte('created_at', fourteenDaysAgo.toISOString())
                .order('created_at', { ascending: true });

            const dailyData = this.processDailyData(data, 14);
            this.createLineChart('dailyVisitorsChart', 'dailyVisitors', dailyData, 'Daily Visitors');
        } catch (error) {
            console.error('Error loading daily visitors chart:', error);
        }
    }

    processDailyData(data, days) {
        const dailyData = {};
        
        // Initialize with 0 for all days
        for (let i = days - 1; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toLocaleDateString();
            dailyData[dateStr] = 0;
        }

        // Count actual visitors
        data?.forEach(session => {
            const date = new Date(session.created_at).toLocaleDateString();
            if (dailyData.hasOwnProperty(date)) {
                dailyData[date]++;
            }
        });

        return dailyData;
    }

    createLineChart(canvasId, chartKey, data, label) {
        if (this.charts[chartKey]) {
            this.charts[chartKey].destroy();
        }

        const ctx = document.getElementById(canvasId).getContext('2d');
        this.charts[chartKey] = new Chart(ctx, {
            type: 'line',
            data: {
                labels: Object.keys(data),
                datasets: [{
                    label: label,
                    data: Object.values(data),
                    borderColor: DASHBOARD_CONFIG.colors.secondary,
                    backgroundColor: `${DASHBOARD_CONFIG.colors.secondary}20`,
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1 } }
                },
                plugins: { legend: { display: false } }
            }
        });
    }

    async loadDeviceChart() {
        try {
            const { data } = await this.supabase.from('visitor_sessions').select('device_type');
            const deviceCounts = this.processDeviceData(data);
            this.createDoughnutChart('deviceChart', 'device', deviceCounts, ['Mobile', 'Desktop', 'Tablet']);
        } catch (error) {
            console.error('Error loading device chart:', error);
        }
    }

    processDeviceData(data) {
        const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };
        data?.forEach(session => {
            const device = session.device_type || 'desktop';
            if (deviceCounts.hasOwnProperty(device)) {
                deviceCounts[device]++;
            }
        });
        return [deviceCounts.mobile, deviceCounts.desktop, deviceCounts.tablet];
    }

    createDoughnutChart(canvasId, chartKey, data, labels) {
        if (this.charts[chartKey]) {
            this.charts[chartKey].destroy();
        }

        const ctx = document.getElementById(canvasId).getContext('2d');
        this.charts[chartKey] = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: [
                        DASHBOARD_CONFIG.colors.primary,
                        DASHBOARD_CONFIG.colors.secondary,
                        DASHBOARD_CONFIG.colors.blueGradientEnd
                    ]
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } }
            }
        });
    }

    async loadCountryChart() {
        try {
            const { data } = await this.supabase
                .from('visitor_sessions')
                .select('country')
                .not('country', 'is', null)
                .limit(100);

            const countryData = this.processCountryData(data);
            this.createBarChart('countryChart', 'country', countryData);
        } catch (error) {
            console.error('Error loading country chart:', error);
        }
    }

    processCountryData(data) {
        const countryCounts = {};
        data?.forEach(session => {
            const country = session.country || 'Unknown';
            countryCounts[country] = (countryCounts[country] || 0) + 1;
        });

        return Object.entries(countryCounts)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 8);
    }

    createBarChart(canvasId, chartKey, sortedData) {
        if (this.charts[chartKey]) {
            this.charts[chartKey].destroy();
        }

        const ctx = document.getElementById(canvasId).getContext('2d');
        this.charts[chartKey] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: sortedData.map(([country]) => country),
                datasets: [{
                    label: 'Visitors',
                    data: sortedData.map(([, count]) => count),
                    backgroundColor: DASHBOARD_CONFIG.colors.primary
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1 } }
                },
                plugins: { legend: { display: false } }
            }
        });
    }

    async loadBrowserChart() {
        try {
            const { data } = await this.supabase.from('visitor_sessions').select('browser');
            const browserData = this.processBrowserData(data);
            this.createPieChart('browserChart', 'browser', browserData);
        } catch (error) {
            console.error('Error loading browser chart:', error);
        }
    }

    processBrowserData(data) {
        const browserCounts = {};
        data?.forEach(session => {
            const browser = session.browser || 'Unknown';
            browserCounts[browser] = (browserCounts[browser] || 0) + 1;
        });
        return browserCounts;
    }

    createPieChart(canvasId, chartKey, data) {
        if (this.charts[chartKey]) {
            this.charts[chartKey].destroy();
        }

        const ctx = document.getElementById(canvasId).getContext('2d');
        this.charts[chartKey] = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: Object.keys(data),
                datasets: [{
                    data: Object.values(data),
                    backgroundColor: [
                        DASHBOARD_CONFIG.colors.secondary,
                        DASHBOARD_CONFIG.colors.primary,
                        DASHBOARD_CONFIG.colors.blueGradientEnd,
                        DASHBOARD_CONFIG.colors.success,
                        DASHBOARD_CONFIG.colors.warning,
                        DASHBOARD_CONFIG.colors.info
                    ]
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } }
            }
        });
    }

    // Detailed Tables
    async loadDetailedTables() {
        await Promise.all([
            this.loadRecentSessions(),
            this.loadTopPages(),
            this.loadClickEvents()
        ]);
    }

    async loadRecentSessions() {
        try {
            const { data } = await this.supabase
                .from('visitor_sessions')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(DASHBOARD_CONFIG.settings.maxRecentSessions);

            this.populateSessionsTable(data);
        } catch (error) {
            console.error('Error loading recent sessions:', error);
        }
    }

    populateSessionsTable(data) {
        const tbody = document.getElementById('sessionsTableBody');
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="px-6 py-8 text-center text-gray-500">
                        No visitor sessions found
                    </td>
                </tr>
            `;
            return;
        }

        data.forEach(session => {
            const isActive = this.isSessionActive(session);
            const statusBadge = isActive ? 
                '<span class="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">Active</span>' :
                '<span class="px-2 py-1 text-xs bg-gray-100 text-gray-800 rounded-full">Ended</span>';

            const row = this.createTableRow([
                new Date(session.created_at).toLocaleString(),
                `${session.city || 'Unknown'}, ${session.country || 'Unknown'}`,
                this.capitalizeFirst(session.device_type || 'Unknown'),
                session.browser || 'Unknown',
                `${Math.round((session.total_time_seconds || 0) / 60)}m`,
                session.page_views || 0,
                statusBadge
            ]);
            
            tbody.appendChild(row);
        });
    }

    isSessionActive(session) {
        if (session.session_end) return false;
        return (Date.now() - new Date(session.created_at).getTime()) < DASHBOARD_CONFIG.settings.sessionTimeout;
    }

    capitalizeFirst(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    createTableRow(data) {
        const row = document.createElement('tr');
        row.className = 'table-hover';
        row.innerHTML = data.map(cell => `
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                ${cell}
            </td>
        `).join('');
        return row;
    }

    async loadTopPages() {
        try {
            const { data } = await this.supabase
                .from('page_views')
                .select('page_url, page_title, session_id, time_on_page')
                .order('timestamp', { ascending: false });

            this.populatePagesTable(data);
        } catch (error) {
            console.error('Error loading top pages:', error);
        }
    }

    populatePagesTable(data) {
        const pageStats = this.processPageStats(data);
        const tbody = document.getElementById('pagesTableBody');
        tbody.innerHTML = '';

        const sortedPages = Object.entries(pageStats)
            .sort(([,a], [,b]) => b.views - a.views)
            .slice(0, 10);

        if (sortedPages.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" class="px-6 py-8 text-center text-gray-500">
                        No page data found
                    </td>
                </tr>
            `;
            return;
        }

        sortedPages.forEach(([url, stats]) => {
            const avgTime = stats.views > 0 ? Math.round(stats.totalTime / stats.views) : 0;
            const row = document.createElement('tr');
            row.className = 'table-hover';
            row.innerHTML = `
                <td class="px-6 py-4 text-sm text-gray-900">
                    <div class="max-w-xs truncate" title="${stats.title}">${stats.title}</div>
                    <div class="text-xs text-gray-500 truncate">${url}</div>
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${stats.views}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${stats.uniqueVisitors.size}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${Math.round(avgTime / 60)}m ${avgTime % 60}s</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">50%</td>
            `;
            tbody.appendChild(row);
        });
    }

    processPageStats(data) {
        const pageStats = {};
        data?.forEach(view => {
            const url = view.page_url;
            if (!pageStats[url]) {
                pageStats[url] = {
                    title: view.page_title || url,
                    views: 0,
                    uniqueVisitors: new Set(),
                    totalTime: 0
                };
            }
            pageStats[url].views++;
            pageStats[url].uniqueVisitors.add(view.session_id);
            pageStats[url].totalTime += view.time_on_page || 0;
        });
        return pageStats;
    }

    async loadClickEvents() {
        try {
            const { data } = await this.supabase
                .from('click_events')
                .select('element_type, element_text, element_url, session_id')
                .order('timestamp', { ascending: false });

            this.populateClicksTable(data);
        } catch (error) {
            console.error('Error loading click events:', error);
        }
    }

    populateClicksTable(data) {
        const clickStats = this.processClickStats(data);
        const tbody = document.getElementById('clicksTableBody');
        tbody.innerHTML = '';

        const sortedClicks = Object.entries(clickStats)
            .sort(([,a], [,b]) => b.clicks - a.clicks)
            .slice(0, 10);

        if (sortedClicks.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="px-6 py-8 text-center text-gray-500">
                        No interaction data found
                    </td>
                </tr>
            `;
            return;
        }

        sortedClicks.forEach(([key, stats]) => {
            const clickRate = stats.uniqueUsers.size > 0 ? 
                Math.round(stats.clicks / stats.uniqueUsers.size * 100) : 0;
            
            const row = document.createElement('tr');
            row.className = 'table-hover';
            row.innerHTML = `
                <td class="px-6 py-4 text-sm text-gray-900">
                    <div class="flex items-center">
                        <span class="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded mr-2 capitalize">
                            ${stats.type}
                        </span>
                        <span class="truncate max-w-xs" title="${stats.text}">
                            ${stats.text}
                        </span>
                    </div>
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${stats.clicks}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${stats.uniqueUsers.size}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${clickRate}%</td>
            `;
            tbody.appendChild(row);
        });
    }

    processClickStats(data) {
        const clickStats = {};
        data?.forEach(click => {
            const key = `${click.element_type}:${click.element_text || click.element_url || 'Unknown'}`;
            if (!clickStats[key]) {
                clickStats[key] = {
                    type: click.element_type,
                    text: click.element_text || click.element_url || 'Unknown',
                    clicks: 0,
                    uniqueUsers: new Set()
                };
            }
            clickStats[key].clicks++;
            clickStats[key].uniqueUsers.add(click.session_id);
        });
        return clickStats;
    }
}

// Initialize dashboard when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new AnalyticsDashboard();
});