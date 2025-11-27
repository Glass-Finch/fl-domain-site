/**
 * iframe Redirect Analytics Module
 * Tracks and displays which devices were redirected to which URLs
 */

import { state, getDateFilter, getValidFilteredIPs, applyDeviceFilter } from './utils.js';

/**
 * Load iframe redirect data
 * @returns {Promise<Array>} Redirect events
 */
export async function loadIframeRedirects() {
    try {
        let query = state.supabase
            .from('click_events')
            .select('*, visitor_sessions!inner(ip_address, device_label, user_agent, screen_resolution)')
            .eq('element_type', 'custom_event')
            .eq('element_text', 'conditional_iframe_redirect')
            .order('timestamp', { ascending: false });

        // Apply IP filtering
        const validFilteredIPs = getValidFilteredIPs();
        if (validFilteredIPs.length > 0) {
            query = query.not('visitor_sessions.ip_address', 'in', `("${validFilteredIPs.join('","')}")`);
        }

        // Apply device filter
        query = applyDeviceFilter(query);

        const dateFilter = getDateFilter();
        if (dateFilter && dateFilter.start) {
            query = query.gte('timestamp', dateFilter.start);
        }
        if (dateFilter && dateFilter.end) {
            query = query.lte('timestamp', dateFilter.end);
        }

        const { data, error } = await query.limit(100);

        if (error) {
            console.error('Error loading iframe redirects:', error);
            return [];
        }

        return data || [];
    } catch (error) {
        console.error('Error loading iframe redirects:', error);
        return [];
    }
}

/**
 * Parse redirect data from element_url field
 * @param {string} elementUrl - JSON string containing redirect data
 * @returns {Object} Parsed redirect data
 */
function parseRedirectData(elementUrl) {
    try {
        return JSON.parse(elementUrl);
    } catch (e) {
        return {};
    }
}

/**
 * Get redirect summary statistics
 * @param {Array} redirects - Redirect events
 * @returns {Object} Summary statistics
 */
export function getRedirectSummary(redirects) {
    const summary = {
        total: redirects.length,
        byDevice: {
            frank: 0,
            cat: 0,
            other: 0
        },
        byURL: {},
        frankUrls: {},
        catUrls: {},
        otherUrls: {}
    };

    redirects.forEach(redirect => {
        const data = parseRedirectData(redirect.element_url);
        const deviceType = data.device_type || 'other';
        const url = data.redirected_url || 'unknown';

        // Count by device type
        if (summary.byDevice[deviceType] !== undefined) {
            summary.byDevice[deviceType]++;
        } else {
            summary.byDevice.other++;
        }

        // Count by URL
        summary.byURL[url] = (summary.byURL[url] || 0) + 1;

        // Count URLs per device type
        const deviceUrls = deviceType === 'frank' ? summary.frankUrls :
                          deviceType === 'cat' ? summary.catUrls :
                          summary.otherUrls;
        deviceUrls[url] = (deviceUrls[url] || 0) + 1;
    });

    return summary;
}

/**
 * Render iframe redirect table
 * @param {string} containerId - Container element ID
 * @param {Array} redirects - Redirect events
 */
export function renderRedirectTable(containerId, redirects) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (redirects.length === 0) {
        container.innerHTML = '<div class="text-dark-muted text-center p-4">No redirect data found</div>';
        return;
    }

    const summary = getRedirectSummary(redirects);

    let html = `
        <div class="mb-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="bg-dark-elevated p-4 rounded-lg">
                <div class="text-sm text-dark-muted">Frank's Redirects</div>
                <div class="text-2xl font-bold text-brand-blue">${summary.byDevice.frank}</div>
            </div>
            <div class="bg-dark-elevated p-4 rounded-lg">
                <div class="text-sm text-dark-muted">Cat's Redirects</div>
                <div class="text-2xl font-bold text-brand-pink">${summary.byDevice.cat}</div>
            </div>
            <div class="bg-dark-elevated p-4 rounded-lg">
                <div class="text-sm text-dark-muted">Other Redirects</div>
                <div class="text-2xl font-bold text-dark-text">${summary.byDevice.other}</div>
            </div>
        </div>

        <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-dark-border">
                <thead>
                    <tr>
                        <th class="px-4 py-3 text-left text-xs font-medium text-dark-muted uppercase">Time</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-dark-muted uppercase">Device</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-dark-muted uppercase">Label</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-dark-muted uppercase">Redirected To</th>
                        <th class="px-4 py-3 text-left text-xs font-medium text-dark-muted uppercase">IP</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-dark-border">
    `;

    redirects.slice(0, 50).forEach(redirect => {
        const data = parseRedirectData(redirect.element_url);
        const deviceType = data.device_type || 'other';
        const deviceColor = deviceType === 'frank' ? 'text-brand-blue' :
                           deviceType === 'cat' ? 'text-brand-pink' :
                           'text-dark-text';

        const session = redirect.visitor_sessions;
        const deviceLabel = session?.device_label || '-';
        const timestamp = new Date(redirect.timestamp).toLocaleString();
        const url = data.redirected_url || 'unknown';
        const urlShort = url.length > 50 ? url.substring(0, 47) + '...' : url;

        html += `
            <tr class="hover:bg-dark-elevated">
                <td class="px-4 py-3 text-sm text-dark-text">${timestamp}</td>
                <td class="px-4 py-3 text-sm ${deviceColor} font-semibold">${deviceType}</td>
                <td class="px-4 py-3 text-sm text-dark-text">${deviceLabel}</td>
                <td class="px-4 py-3 text-sm text-dark-text" title="${url}">
                    <a href="${url}" target="_blank" class="hover:text-brand-blue">${urlShort}</a>
                </td>
                <td class="px-4 py-3 text-sm text-dark-muted font-mono">${session?.ip_address || 'N/A'}</td>
            </tr>
        `;
    });

    html += `
                </tbody>
            </table>
        </div>

        ${redirects.length > 50 ? `<div class="text-sm text-dark-muted text-center mt-4">Showing 50 of ${redirects.length} redirects</div>` : ''}
    `;

    container.innerHTML = html;
}
