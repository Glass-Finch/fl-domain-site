// Charts Module
// Handles all chart creation and visualization logic

import { state, getFilteredData, processTimeSeriesData, processDeviceData, updateLastUpdated, getValidFilteredIPs } from './utils.js';
import { ChartColors } from '../../shared/colors.js';

// Chart creation utilities
export function destroyChart(chartKey) {
    if (state.charts[chartKey]) state.charts[chartKey].destroy();
}

export function createChart(canvasId, config) {
    const ctx = document.getElementById(canvasId)?.getContext('2d');
    if (!ctx) {
        console.error(`Canvas ${canvasId} not found`);
        return null;
    }
    return new Chart(ctx, config);
}

export function getChartOptions(type = 'default') {
    const base = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            y: {
                beginAtZero: true,
                grid: { color: ChartColors.gridColor },
                ticks: { color: ChartColors.textColor, stepSize: 1 }
            },
            x: {
                grid: { color: ChartColors.gridColor },
                ticks: { color: ChartColors.textColor }
            }
        }
    };

    const chartTypes = {
        'doughnut': {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#CCCCCC', padding: 15 } }
            }
        },
        'pie': {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#CCCCCC', padding: 15 } }
            }
        },
        'bar': {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: '#4A4A4F' }, ticks: { color: '#858585', stepSize: 1 } },
                x: { grid: { display: false }, ticks: { color: '#858585' } }
            }
        }
    };

    return chartTypes[type] || base;
}

// Chart loading functions
export async function loadAllCharts() {
    try {
        await Promise.all([
            loadDailyTrafficChart(),
            loadDeviceChart(),
            loadCountryChart(),
            loadBrowserChart(),
            loadSessionChart()
        ]);
    } catch (error) {
        console.error('Error loading charts:', error);
    }
}

export async function loadDailyTrafficChart() {
    try {
        // Calculate days based on selected time period
        let days = state.currentTimePeriod === 'all' ? null : parseInt(state.currentTimePeriod);

        // If custom date range, calculate days between start and end
        if (state.customStartDate && state.customEndDate) {
            const start = new Date(state.customStartDate);
            const end = new Date(state.customEndDate);
            days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
        }

        // For "all time", calculate days from 2024-01-01 to today
        if (state.currentTimePeriod === 'all') {
            const start = new Date('2024-01-01');
            const end = new Date();
            days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
        }

        const { data } = await getFilteredData('visitor_sessions', 'created_at', days, 'ip_address');
        const dailyData = processTimeSeriesData(data, days);

        destroyChart('dailyTraffic');
        state.charts.dailyTraffic = createChart('dailyTrafficChart', {
            type: 'line',
            data: {
                labels: Object.keys(dailyData),
                datasets: [{
                    label: 'Visitors',
                    data: Object.values(dailyData),
                    borderColor: '#66D9EF',
                    backgroundColor: ChartColors.backgroundColor,
                    tension: 0.4,
                    fill: true,
                    pointHoverBackgroundColor: '#F92672'
                }]
            },
            options: getChartOptions()
        });
    } catch (error) {
        console.error('Error loading daily traffic chart:', error);
    }
}

export async function loadDeviceChart() {
    try {
        let query = state.supabase.from('visitor_sessions').select('device_type');
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }
        const { data } = await query;
        const deviceCounts = processDeviceData(data);

        destroyChart('device');
        state.charts.device = createChart('deviceChart', {
            type: 'doughnut',
            data: {
                labels: ['Mobile', 'Desktop', 'Tablet'],
                datasets: [{
                    data: [deviceCounts.mobile, deviceCounts.desktop, deviceCounts.tablet],
                    backgroundColor: ['#F92672', '#66D9EF', '#AE81FF'],
                    borderWidth: 0
                }]
            },
            options: getChartOptions('doughnut')
        });
    } catch (error) {
        console.error('Error loading device chart:', error);
    }
}

export async function loadCountryChart() {
    try {
        let query = state.supabase
            .from('visitor_sessions')
            .select('country')
            .not('country', 'is', null);
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }
        const { data } = await query;

        const countryCounts = {};
        data?.forEach(session => {
            const country = session.country || 'Unknown';
            countryCounts[country] = (countryCounts[country] || 0) + 1;
        });

        const sortedCountries = Object.entries(countryCounts)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 8);

        destroyChart('country');
        state.charts.country = createChart('countryChart', {
            type: 'bar',
            data: {
                labels: sortedCountries.map(([country]) => country),
                datasets: [{
                    label: 'Visitors',
                    data: sortedCountries.map(([, count]) => count),
                    backgroundColor: '#66D9EF',
                    borderRadius: 4
                }]
            },
            options: getChartOptions('bar')
        });
    } catch (error) {
        console.error('Error loading country chart:', error);
    }
}

export async function loadBrowserChart() {
    try {
        let query = state.supabase.from('visitor_sessions').select('browser');
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            // IPs must be quoted because dots are PostgREST reserved characters
            query = query.not('ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }
        const { data } = await query;

        const browserCounts = {};
        data?.forEach(session => {
            const browser = session.browser || 'Unknown';
            browserCounts[browser] = (browserCounts[browser] || 0) + 1;
        });

        destroyChart('browser');
        state.charts.browser = createChart('browserChart', {
            type: 'pie',
            data: {
                labels: Object.keys(browserCounts),
                datasets: [{
                    data: Object.values(browserCounts),
                    backgroundColor: ['#66D9EF', '#F92672', '#AE81FF', '#A6E22E', '#FD971F']
                }]
            },
            options: getChartOptions('pie')
        });
    } catch (error) {
        console.error('Error loading browser chart:', error);
    }
}

export async function loadSessionChart() {
    try {
        const { data } = await getFilteredData('visitor_sessions', 'created_at', 7, 'ip_address');
        const sessionData = processTimeSeriesData(data, 7);

        destroyChart('sessionChart');
        state.charts.sessionChart = createChart('sessionChart', {
            type: 'bar',
            data: {
                labels: Object.keys(sessionData),
                datasets: [{
                    label: 'Sessions',
                    data: Object.values(sessionData),
                    backgroundColor: '#66D9EF',
                    borderRadius: 4
                }]
            },
            options: getChartOptions('bar')
        });
    } catch (error) {
        console.error('Error loading session chart:', error);
    }
}