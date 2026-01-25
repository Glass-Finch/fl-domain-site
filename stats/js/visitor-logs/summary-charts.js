// Summary Charts Module
// Handles summary statistics calculation and visual chart rendering

import { getHourInTimezone, getDateInTimezone } from '../services/timezone-utils.js';

/**
 * Calculate summary statistics from events
 * @param {Array} events - Array of event objects
 * @param {string} timezone - Timezone for calculations ('CT', 'PT', etc.)
 * @returns {Object} Summary statistics
 */
export function calculateSummaryStats(events, timezone = 'CT') {
    if (!events || events.length === 0) {
        return {
            totalTimeMinutes: 0,
            sessionsByHour: {},
            sessionsByDay: {},
            pageViewsByDay: {}
        };
    }

    // Use imported timezone utilities with the specified timezone
    const getHour = (timestamp) => getHourInTimezone(timestamp, timezone);
    const getDate = (timestamp) => getDateInTimezone(timestamp, timezone);

    // Group events by session
    const sessions = {};
    events.forEach(event => {
        const sn = event.session_number;
        if (!sessions[sn]) {sessions[sn] = [];}
        sessions[sn].push(event);
    });

    // Calculate total time (sum of session durations)
    let totalTimeMinutes = 0;
    Object.values(sessions).forEach(sessionEvents => {
        const start = new Date(sessionEvents[0].timestamp);
        const end = new Date(sessionEvents[sessionEvents.length - 1].timestamp);
        totalTimeMinutes += (end - start) / (1000 * 60);
    });

    // Sessions by hour (0-23) - using selected timezone
    const sessionsByHour = {};
    for (let h = 0; h < 24; h++) {sessionsByHour[h] = 0;}

    Object.values(sessions).forEach(sessionEvents => {
        const hour = getHour(sessionEvents[0].timestamp);
        sessionsByHour[hour]++;
    });

    // Sessions per day - using selected timezone
    const sessionsByDay = {};
    Object.values(sessions).forEach(sessionEvents => {
        const date = getDate(sessionEvents[0].timestamp);
        sessionsByDay[date] = (sessionsByDay[date] || 0) + 1;
    });

    // Page views per day - using selected timezone
    const pageViewsByDay = {};
    events.forEach(event => {
        const date = getDate(event.timestamp);
        pageViewsByDay[date] = (pageViewsByDay[date] || 0) + 1;
    });

    return { totalTimeMinutes, sessionsByHour, sessionsByDay, pageViewsByDay };
}

/**
 * Render summary visuals with simple CSS bar charts
 * @param {Object} stats - Statistics object from calculateSummaryStats
 */
export function renderSummaryVisuals(stats) {
    const container = document.getElementById('summary-visuals');
    if (!container) {return;}

    // Show container
    container.classList.remove('hidden');

    // 1. Total Time Spent
    const totalTimeEl = document.getElementById('summary-total-time');
    if (totalTimeEl) {
        const hours = Math.floor(stats.totalTimeMinutes / 60);
        const mins = Math.round(stats.totalTimeMinutes % 60);
        totalTimeEl.textContent = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    }

    // 2. Sessions by Hour (24-hour bar chart with am/pm x-axis)
    renderHourlyChart(stats.sessionsByHour);

    // 3. Sessions Per Day (bar chart with date x-axis)
    renderDailyChart('chart-sessions-per-day', stats.sessionsByDay, 'session');

    // 4. Page Views Per Day (bar chart with date x-axis)
    renderDailyChart('chart-pageviews-per-day', stats.pageViewsByDay, 'page view');
}

/**
 * Render hourly sessions bar chart
 * @param {Object} sessionsByHour - Object with hour (0-23) keys and count values
 */
function renderHourlyChart(sessionsByHour) {
    const hourChartEl = document.getElementById('chart-sessions-by-hour');
    if (!hourChartEl) {return;}

    const maxSessions = Math.max(...Object.values(sessionsByHour));
    hourChartEl.innerHTML = '';

    // Create wrapper for chart + axes
    const wrapper = document.createElement('div');
    wrapper.className = 'flex flex-col h-full';

    // Create chart area
    const chartArea = document.createElement('div');
    chartArea.className = 'flex-1 flex items-end justify-between gap-0.5';

    for (let hour = 0; hour < 24; hour++) {
        const count = sessionsByHour[hour] || 0;
        const heightPercent = maxSessions > 0 ? (count / maxSessions) * 100 : 0;

        // Convert hour to am/pm format
        const ampm = hour >= 12 ? 'pm' : 'am';
        const displayHour = hour % 12 || 12;
        const timeLabel = `${displayHour}${ampm}`;

        const bar = document.createElement('div');
        bar.className = 'flex-1 bg-brand-blue rounded-t transition-all hover:bg-brand-purple cursor-pointer';
        bar.style.height = `${heightPercent}%`;
        bar.title = `${timeLabel} - ${count} session${count !== 1 ? 's' : ''}`;

        chartArea.appendChild(bar);
    }

    // Create x-axis (show every 3 hours)
    const xAxis = document.createElement('div');
    xAxis.className = 'flex justify-between text-xs text-dark-muted mt-2';
    for (let hour = 0; hour < 24; hour += 3) {
        const ampm = hour >= 12 ? 'pm' : 'am';
        const displayHour = hour % 12 || 12;
        const label = document.createElement('span');
        label.textContent = `${displayHour}${ampm}`;
        label.className = 'flex-1 text-center';
        xAxis.appendChild(label);
    }

    wrapper.appendChild(chartArea);
    wrapper.appendChild(xAxis);
    hourChartEl.appendChild(wrapper);
}

/**
 * Render daily bar chart (reusable for sessions or page views)
 * @param {string} elementId - DOM element ID
 * @param {Object} dataByDay - Object with date keys and count values
 * @param {string} itemName - Name for tooltip (e.g., 'session', 'page view')
 */
function renderDailyChart(elementId, dataByDay, itemName) {
    const chartEl = document.getElementById(elementId);
    if (!chartEl) {return;}

    const days = Object.keys(dataByDay).sort();
    const maxValue = Math.max(...Object.values(dataByDay));
    chartEl.innerHTML = '';

    // Create wrapper for chart + axes
    const wrapper = document.createElement('div');
    wrapper.className = 'flex flex-col h-full';

    // Create chart area
    const chartArea = document.createElement('div');
    chartArea.className = 'flex-1 flex items-end justify-between gap-0.5';

    days.forEach(date => {
        const count = dataByDay[date];
        const heightPercent = maxValue > 0 ? (count / maxValue) * 100 : 0;

        const bar = document.createElement('div');
        bar.className = 'flex-1 bg-brand-blue rounded-t transition-all hover:bg-brand-purple cursor-pointer';
        bar.style.height = `${heightPercent}%`;
        bar.title = `${date} - ${count} ${itemName}${count !== 1 ? 's' : ''}`;

        chartArea.appendChild(bar);
    });

    // Create x-axis with dates (show up to 7 labels evenly distributed)
    const xAxis = document.createElement('div');
    xAxis.className = 'flex justify-between text-xs text-dark-muted mt-2';
    const stepSize = Math.max(1, Math.floor(days.length / 7));
    for (let i = 0; i < days.length; i += stepSize) {
        const date = days[i];
        const dateObj = new Date(date + 'T00:00:00');
        const label = document.createElement('span');
        label.textContent = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
        label.className = 'text-center';
        label.style.flex = `0 0 ${100 / Math.ceil(days.length / stepSize)}%`;
        xAxis.appendChild(label);
    }

    wrapper.appendChild(chartArea);
    wrapper.appendChild(xAxis);
    chartEl.appendChild(wrapper);
}
