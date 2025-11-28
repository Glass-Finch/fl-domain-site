// Banner Edits Module for Analytics Dashboard
// Handles loading and displaying user banner edit history

import { state } from './utils.js';
import { initializeTableResizing, resetTableColumnWidths, TableSorter } from './table-utils.js';
import { DateUtils } from '../../shared/utils.js';
import { TableClasses } from '../../shared/table-styles.js';
import quotesAPI from '../../js/quotes.js';

// Use shared formatDateWithTimezone
const formatDateWithTimezone = DateUtils.formatDateWithTimezone;

// Default column widths for banner edits table
const BANNER_EDITS_DEFAULT_WIDTHS = ['40%', '15%', '20%', '10%', '10%', '5%'];

// Table sorter
let bannerEditsSorter = null;

// Store data for sorting
let bannerEditsData = [];
let currentActiveBanner = null;
let revertTimerInterval = null;

export async function loadBannerEditsData() {
    try {
        // Load stats
        await loadBannerEditsStats();

        // Load current active banner
        await loadCurrentActiveBanner();

        // Load edit history
        const result = await quotesAPI.getUserBannerHistory(1000);

        if (result.success) {
            bannerEditsData = result.data || [];

            // Initialize sorter if not exists
            if (!bannerEditsSorter) {
                bannerEditsSorter = new TableSorter(
                    'bannerEditsTable',
                    bannerEditsData,
                    renderBannerEditsTable,
                    { column: 'created_at', direction: 'desc' }
                );
                setTimeout(() => bannerEditsSorter.initializeSortHandlers(), 100);
            } else {
                bannerEditsSorter.updateData(bannerEditsData);
            }

            // Render table
            renderBannerEditsTable(bannerEditsData);

            // Initialize column resizing for desktop
            if (window.innerWidth >= 1024) {
                setTimeout(() => {
                    initializeTableResizing('bannerEditsTable', BANNER_EDITS_DEFAULT_WIDTHS);
                }, 100);
            }
        }
    } catch (error) {
        console.error('Error loading banner edits data:', error);
    }
}

async function loadBannerEditsStats() {
    try {
        const result = await quotesAPI.getUserBannerHistory(1000);

        if (result.success) {
            const edits = result.data || [];

            // Total edits
            const totalEdits = edits.length;
            document.getElementById('totalBannerEdits').textContent = totalEdits;

            // Active edits (last 24 hours)
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const activeEdits = edits.filter(e => new Date(e.created_at) > twentyFourHoursAgo);
            document.getElementById('activeEdits24h').textContent = activeEdits.length;

            // Most active editor
            const ipCounts = {};
            edits.forEach(edit => {
                if (edit.ip_address) {
                    ipCounts[edit.ip_address] = (ipCounts[edit.ip_address] || 0) + 1;
                }
            });

            const mostActiveIP = Object.entries(ipCounts)
                .sort(([,a], [,b]) => b - a)[0];

            if (mostActiveIP) {
                const mostActiveEdit = edits.find(e => e.ip_address === mostActiveIP[0]);
                // Display author name if exists, otherwise IPv4 address
                const editorDisplay = mostActiveEdit?.author || mostActiveEdit?.ip_address || 'Unknown';
                document.getElementById('mostActiveEditor').textContent = editorDisplay;
            } else {
                document.getElementById('mostActiveEditor').textContent = 'None';
            }

            // Latest edit
            if (edits.length > 0) {
                const latestEdit = edits[0];
                const timeAgo = getTimeAgo(latestEdit.created_at);
                document.getElementById('latestEdit').textContent = timeAgo;
            } else {
                document.getElementById('latestEdit').textContent = 'Never';
            }
        }
    } catch (error) {
        console.error('Error loading banner edits stats:', error);
    }
}

async function loadCurrentActiveBanner() {
    try {
        const result = await quotesAPI.getUserBannerText();

        const container = document.getElementById('currentActiveBannerContainer');

        if (result.success && result.data) {
            currentActiveBanner = result.data;

            const location = [currentActiveBanner.city, currentActiveBanner.region, currentActiveBanner.country]
                .filter(Boolean).join(', ') || 'Unknown';

            const timeAgo = getTimeAgo(currentActiveBanner.created_at);

            container.innerHTML = `
                <div class="space-y-3">
                    <div class="p-4 bg-dark-elevated border border-brand-green rounded-lg">
                        <blockquote class="text-white text-lg mb-2">${escapeHtml(currentActiveBanner.text)}</blockquote>
                        ${currentActiveBanner.author ? `<p class="text-dark-muted text-sm">— ${escapeHtml(currentActiveBanner.author)}</p>` : ''}
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div class="p-3 bg-dark-elevated rounded-lg">
                            <p class="text-dark-muted mb-1">Location</p>
                            <p class="text-white">${location}</p>
                        </div>
                        <div class="p-3 bg-dark-elevated rounded-lg">
                            <p class="text-dark-muted mb-1">IP Address</p>
                            <p class="text-brand-blue font-mono cursor-pointer hover:underline" onclick="filterVisitorsByIP('${currentActiveBanner.ip_address}')">${currentActiveBanner.ip_address || 'Unknown'}</p>
                        </div>
                        <div class="p-3 bg-dark-elevated rounded-lg">
                            <p class="text-dark-muted mb-1">Created</p>
                            <p class="text-white">${timeAgo}</p>
                        </div>
                        <div class="p-3 bg-dark-elevated rounded-lg">
                            <p class="text-dark-muted mb-1">Reverts In</p>
                            <p class="text-white" id="revertTimer">Calculating...</p>
                        </div>
                    </div>
                </div>
            `;

            // Start revert timer
            updateRevertTimer();
            if (revertTimerInterval) clearInterval(revertTimerInterval);
            revertTimerInterval = setInterval(updateRevertTimer, 60000); // Update every minute

        } else {
            container.innerHTML = `
                <div class="p-4 bg-dark-elevated border border-dark-border rounded-lg text-center text-dark-muted">
                    No active user banner - daily quote is displaying
                </div>
            `;
            if (revertTimerInterval) {
                clearInterval(revertTimerInterval);
                revertTimerInterval = null;
            }
        }
    } catch (error) {
        console.error('Error loading current active banner:', error);
    }
}

function updateRevertTimer() {
    if (!currentActiveBanner) return;

    const timerEl = document.getElementById('revertTimer');
    if (!timerEl) return;

    const createdAt = new Date(currentActiveBanner.created_at);
    const revertAt = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000);
    const now = new Date();
    const msRemaining = revertAt - now;

    if (msRemaining <= 0) {
        timerEl.textContent = 'Reverted to daily quote';
        timerEl.className = 'text-dark-muted';
        if (revertTimerInterval) {
            clearInterval(revertTimerInterval);
            revertTimerInterval = null;
        }
        return;
    }

    const hoursRemaining = Math.floor(msRemaining / (1000 * 60 * 60));
    const minutesRemaining = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));

    let timeText = '';
    let colorClass = '';

    if (hoursRemaining > 12) {
        timeText = `${hoursRemaining}h ${minutesRemaining}m`;
        colorClass = 'text-brand-green';
    } else if (hoursRemaining > 6) {
        timeText = `${hoursRemaining}h ${minutesRemaining}m`;
        colorClass = 'text-brand-yellow';
    } else if (hoursRemaining > 1) {
        timeText = `${hoursRemaining}h ${minutesRemaining}m`;
        colorClass = 'text-brand-orange';
    } else if (hoursRemaining === 1) {
        timeText = `${hoursRemaining}h ${minutesRemaining}m`;
        colorClass = 'text-error';
    } else {
        timeText = `${minutesRemaining}m`;
        colorClass = 'text-error';
    }

    timerEl.textContent = timeText;
    timerEl.className = `${colorClass} font-semibold`;
}

function renderBannerEditsTable(data) {
    const tbody = document.getElementById('bannerEditsTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (!data || data.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="${TableClasses.emptyRow}">
                    No banner edits found
                </td>
            </tr>
        `;
        return;
    }

    data.forEach((edit, index) => {
        const location = [edit.city, edit.region, edit.country].filter(Boolean).join(', ') || 'Unknown';
        const timeAgo = getTimeAgo(edit.created_at);
        const truncatedText = edit.text.length > 60 ? edit.text.substring(0, 60) + '...' : edit.text;

        // Only the most recent edit (index 0) that's within 24 hours is "active"
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const isWithin24Hours = new Date(edit.created_at) > twentyFourHoursAgo;
        const isActive = index === 0 && isWithin24Hours;

        const row = document.createElement('tr');
        row.className = TableClasses.tr;

        row.innerHTML = `
            <td class="py-3 px-4 min-w-0">
                <div
                    data-edit-id="${edit.id}"
                    data-field="text"
                    data-full-text="${escapeHtml(edit.text)}"
                    class="edit-text-field min-w-0 px-2 py-1 text-dark-text text-sm cursor-pointer hover:bg-dark-surface rounded transition-all truncate"
                    onclick="expandEditField(this)"
                    title="${escapeHtml(edit.text)}"
                >
                    ${escapeHtml(truncatedText)}
                </div>
            </td>
            <td class="py-3 px-4 text-sm text-dark-muted">
                ${edit.author ? escapeHtml(edit.author) : '—'}
            </td>
            <td class="py-3 px-4 text-sm text-dark-text">
                ${location}
            </td>
            <td class="py-3 px-4 text-sm text-brand-blue font-mono cursor-pointer hover:underline truncate max-w-[120px]" onclick="filterVisitorsByIP('${edit.ip_address}')" title="${edit.ip_address || 'Unknown'}">
                ${edit.ip_address || 'Unknown'}
            </td>
            <td class="py-3 px-4 text-sm text-dark-text" title="${formatDateWithTimezone(edit.created_at)}">
                ${timeAgo}
            </td>
            <td class="py-3 px-4 text-center text-sm">
                ${isActive ?
                    '<span class="text-brand-green text-xl">✓</span>' :
                    '<span class="text-dark-muted">—</span>'}
            </td>
        `;

        tbody.appendChild(row);
    });
}

// Expand edit text field
window.expandEditField = function(element) {
    const fullText = element.dataset.fullText;

    // Create div to show full text
    const expandedDiv = document.createElement('div');
    expandedDiv.className = 'px-2 py-1 text-dark-text text-sm bg-dark-surface rounded';
    expandedDiv.textContent = fullText;

    // Replace with expanded version
    element.parentNode.replaceChild(expandedDiv, element);

    // Click anywhere to collapse
    expandedDiv.onclick = function() {
        const truncatedText = fullText.length > 60 ? fullText.substring(0, 60) + '...' : fullText;

        const collapsedDiv = document.createElement('div');
        collapsedDiv.dataset.editId = element.dataset.editId;
        collapsedDiv.dataset.field = 'text';
        collapsedDiv.dataset.fullText = fullText;
        collapsedDiv.className = element.className;
        collapsedDiv.onclick = () => expandEditField(collapsedDiv);
        collapsedDiv.title = fullText;
        collapsedDiv.textContent = truncatedText;

        expandedDiv.parentNode.replaceChild(collapsedDiv, expandedDiv);
    };
};

// Highlight visitors by IP (frontend-only, no backend filtering)
window.filterVisitorsByIP = async function(ipAddress) {
    if (!ipAddress) return;

    // Switch to visitors section
    const { switchSection } = await import('./navigation.js');
    await switchSection('visitors');

    // Wait for tables to render, then highlight matching rows
    setTimeout(() => {
        highlightIPRows(ipAddress);
    }, 300);
};

function highlightIPRows(ipAddress) {
    // Get all table rows in visitor tables
    const tables = ['uniqueVisitorsTableBody', 'sessionsTableBody'];

    tables.forEach(tableId => {
        const tbody = document.getElementById(tableId);
        if (!tbody) return;

        const rows = tbody.querySelectorAll('tr');
        rows.forEach(row => {
            // Look for IP address in any cell - check both data attribute and text content
            let hasMatchingIP = false;

            row.querySelectorAll('td').forEach(cell => {
                const cellText = cell.textContent.trim();
                if (cellText === ipAddress) {
                    hasMatchingIP = true;
                }
            });

            if (hasMatchingIP) {
                // Highlight matching rows
                row.classList.add('bg-brand-blue', 'bg-opacity-10', 'border-l-4', 'border-brand-blue');
            } else {
                // Remove highlight from non-matching rows
                row.classList.remove('bg-brand-blue', 'bg-opacity-10', 'border-l-4', 'border-brand-blue');
            }
        });
    });
}

function getTimeAgo(timestamp) {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now - then;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
    return `${Math.floor(diffDays / 30)}mo ago`;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Reset column widths to defaults
window.resetBannerEditsColumnWidths = function() {
    resetTableColumnWidths('bannerEditsTable', BANNER_EDITS_DEFAULT_WIDTHS);
};

// Load and set the banner editing toggle state
export async function loadBannerEditingToggle() {
    try {
        const result = await quotesAPI.getBannerSettings();
        const toggle = document.getElementById('bannerEditingToggle');

        if (toggle && result.success) {
            toggle.checked = result.data.editing_enabled !== false;
        }
    } catch (error) {
        console.error('Error loading banner editing toggle:', error);
    }
}

// Toggle banner editing on/off
window.toggleBannerEditing = async function(enabled) {
    try {
        const result = await quotesAPI.setBannerSettings({ editing_enabled: enabled });

        if (result.success) {
            console.log(`Banner editing ${enabled ? 'enabled' : 'disabled'}`);
        } else {
            console.error('Failed to save banner editing setting:', result.error);
            // Revert toggle on failure
            const toggle = document.getElementById('bannerEditingToggle');
            if (toggle) toggle.checked = !enabled;
        }
    } catch (error) {
        console.error('Error toggling banner editing:', error);
    }
};
