// Date Controls Component
// Handles time period, date range, timezone, and row count controls

import { state, updateDateInputsForPeriod } from '../js/utils.js';
import { loadAnalyticsData } from '../js/analytics.js';
import { loadRecentSessions, loadUniqueVisitorTable } from '../js/tables.js';

export function setupDateControls() {
    // Time period control
    const timePeriodSelect = document.getElementById('timePeriod');
    if (timePeriodSelect) {
        timePeriodSelect.addEventListener('change', changeTimePeriod);
    }

    // Date range controls
    const startDateInput = document.getElementById('startDate');
    const endDateInput = document.getElementById('endDate');
    if (startDateInput) {startDateInput.addEventListener('change', updateCustomDateRange);}
    if (endDateInput) {endDateInput.addEventListener('change', updateCustomDateRange);}

    // Timezone control
    const timezoneSelect = document.getElementById('timezoneSelect');
    if (timezoneSelect) {
        timezoneSelect.addEventListener('change', changeTimezone);
    }

    // Device filter control
    const deviceFilter = document.getElementById('deviceFilter');
    if (deviceFilter) {
        deviceFilter.addEventListener('change', changeDeviceFilter);
    }

    // Row count controls
    const rowCountSelect = document.getElementById('rowCount');
    if (rowCountSelect) {
        rowCountSelect.addEventListener('change', changeRowCount);
    }

    const visitorRowCountSelect = document.getElementById('visitorRowCount');
    if (visitorRowCountSelect) {
        visitorRowCountSelect.addEventListener('change', changeVisitorRowCount);
    }
}

function changeTimePeriod() {
    state.currentTimePeriod = document.getElementById('timePeriod').value;
    updateDateInputsForPeriod();
    loadAnalyticsData();
}

function updateCustomDateRange() {
    state.customStartDate = document.getElementById('startDate').value;
    state.customEndDate = document.getElementById('endDate').value;
    loadAnalyticsData();
}

function changeTimezone() {
    state.selectedTimezone = document.getElementById('timezoneSelect').value;
    loadAnalyticsData();
}

function changeDeviceFilter() {
    state.selectedDeviceLabel = document.getElementById('deviceFilter').value;
    loadAnalyticsData();
}

function changeRowCount() {
    const value = document.getElementById('rowCount').value;
    state.maxRows = value === 'all' ? 1000 : parseInt(value);
    loadRecentSessions();
}

function changeVisitorRowCount() {
    const value = document.getElementById('visitorRowCount').value;
    state.maxVisitorRows = value === 'all' ? 1000 : parseInt(value);
    loadUniqueVisitorTable();
}