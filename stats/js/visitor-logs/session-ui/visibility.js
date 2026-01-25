// Visibility Module
// Handles show/hide of visualization containers

import { DOMUtils } from '../../../../shared/utils.js';

// Use shared utilities
const escapeHtml = DOMUtils.escapeHtml;

// Re-export escapeHtml for backwards compatibility with other modules that import from here
export { escapeHtml };

/**
 * Hide all visualization containers
 */
export function hideAllVisualizations() {
    const containers = [
        'snapshot-overview',
        'summary-visuals',
        'sessions-navigator',
        'activity-timeline-container',
        'all-events-container'
    ];

    containers.forEach(id => {
        const el = document.getElementById(id);
        if (el) {el.classList.add('hidden');}
    });
}

/**
 * Show overview section with snapshot stats
 * @param {object} snapshot - Snapshot data
 * @param {string} timezone - Selected timezone ('CT' or 'PT')
 * @param {function} formatTimezone - Timezone formatting function
 */
export function showOverview(snapshot, timezone = 'CT', formatTimezone = null) {
    const container = document.getElementById('snapshot-overview');
    if (!container) {return;}

    document.getElementById('overview-total-events').textContent = snapshot.total_events;

    const startDate = formatTimezone ? formatTimezone(snapshot.date_range_start, timezone, 'date') : new Date(snapshot.date_range_start).toLocaleDateString();
    const endDate = formatTimezone ? formatTimezone(snapshot.date_range_end, timezone, 'date') : new Date(snapshot.date_range_end).toLocaleDateString();
    document.getElementById('overview-date-range').textContent = `${startDate} - ${endDate}`;

    document.getElementById('overview-unique-pages').textContent = snapshot.unique_pages;
    document.getElementById('overview-sessions').textContent = snapshot.session_count;

    container.classList.remove('hidden');
}
