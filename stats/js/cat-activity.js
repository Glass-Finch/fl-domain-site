/**
 * Cat's Escape Fund Activity Widget
 * Displays Cat's visit history and current fund values
 */

import { state } from './utils.js';

/**
 * Load and display Cat's escape fund activity
 */
export async function loadCatActivity() {
    try {
        // Fetch current escape fund values
        await loadCurrentValues();

        // Fetch Cat's visit history
        await loadVisitHistory();
    } catch (error) {
        console.error('Error loading Cat activity:', error);
        showError();
    }
}

/**
 * Fetch and display current escape fund values
 */
async function loadCurrentValues() {
    const { data, error } = await state.supabase
        .from('escape_fund')
        .select('total_amount, cat_contribution, last_updated')
        .order('last_updated', { ascending: false })
        .limit(1);

    if (error) {
        console.error('Error fetching escape fund values:', error);
        document.getElementById('catFundTotal').textContent = 'Error';
        document.getElementById('catFundCat').textContent = 'Error';
        return;
    }

    if (data && data.length > 0) {
        const fund = data[0];
        document.getElementById('catFundTotal').textContent = `$${fund.total_amount.toLocaleString()}`;
        document.getElementById('catFundCat').textContent = `$${fund.cat_contribution.toLocaleString()}`;
    }
}

/**
 * Fetch and display Cat's visit history
 */
async function loadVisitHistory() {
    // Query visitor_sessions for Cat's visits (exclude simulated - #278)
    const { data: sessions, error } = await state.supabase
        .from('visitor_sessions')
        .select('session_id, created_at, device_label')
        .eq('device_label', 'Cat')
        .or('is_simulated.is.null,is_simulated.eq.false')
        .order('created_at', { ascending: false })
        .limit(10);

    if (error) {
        console.error('Error fetching Cat visit history:', error);
        showError();
        return;
    }

    if (!sessions || sessions.length === 0) {
        showNoVisits();
        return;
    }

    // Display last visit timestamp
    const lastVisit = new Date(sessions[0].created_at);
    document.getElementById('catLastVisit').textContent = formatTimestamp(lastVisit);

    // For each Cat visit, get the escape fund values at that time
    await displayVisitHistory(sessions);
}

/**
 * Display visit history with fund values at each visit
 */
async function displayVisitHistory(sessions) {
    const tbody = document.getElementById('catVisitsHistory');
    tbody.innerHTML = '';

    for (const session of sessions) {
        const row = createVisitRow(session);
        tbody.appendChild(row);
    }
}

/**
 * Create a table row for a Cat visit
 */
function createVisitRow(session) {
    const tr = document.createElement('tr');
    tr.className = 'text-dark-muted';

    const timestamp = new Date(session.created_at);
    const shortSessionId = session.session_id.substring(0, 8);

    tr.innerHTML = `
        <td class="py-2 pr-4">${formatTimestamp(timestamp)}</td>
        <td class="py-2 pr-4 font-mono text-xs">${shortSessionId}</td>
        <td class="py-2 pr-4 text-brand-green">Loading...</td>
        <td class="py-2 text-brand-pink">Loading...</td>
    `;

    // Fetch fund values at this visit time asynchronously
    fetchFundValuesAtTime(timestamp, tr);

    return tr;
}

/**
 * Fetch escape fund values at a specific time
 * This approximates the fund state at the time of visit
 */
async function fetchFundValuesAtTime(timestamp, row) {
    // Since we don't have historical snapshots, we'll calculate backwards
    // from current values based on the number of visits after this timestamp

    const { data: fundData, error: fundError } = await state.supabase
        .from('escape_fund')
        .select('total_amount, cat_contribution')
        .order('last_updated', { ascending: false })
        .limit(1);

    if (fundError || !fundData || fundData.length === 0) {
        console.error('Error fetching fund values:', fundError);
        updateRowWithError(row);
        return;
    }

    const currentFund = fundData[0];

    // Count how many Cat visits occurred after this timestamp (exclude simulated - #278)
    const { count: visitsAfter, error: visitsError } = await state.supabase
        .from('visitor_sessions')
        .select('session_id', { count: 'exact', head: true })
        .eq('device_label', 'Cat')
        .or('is_simulated.is.null,is_simulated.eq.false')
        .gt('created_at', timestamp.toISOString());

    if (visitsError) {
        console.error('Error counting later visits:', visitsError);
        updateRowWithError(row);
        return;
    }

    // Calculate approximate values at this visit time
    // Each Cat visit adds $100 to both totals
    const approximateTotal = currentFund.total_amount - ((visitsAfter || 0) * 100);
    const approximateCat = currentFund.cat_contribution - ((visitsAfter || 0) * 100);

    // Update the row with calculated values
    const cells = row.querySelectorAll('td');
    cells[2].textContent = `$${Math.max(0, approximateTotal).toLocaleString()}`;
    cells[3].textContent = `$${Math.max(0, approximateCat).toLocaleString()}`;
}

/**
 * Update row to show error state
 */
function updateRowWithError(row) {
    const cells = row.querySelectorAll('td');
    cells[2].textContent = 'Error';
    cells[3].textContent = 'Error';
}

/**
 * Format timestamp for display
 */
function formatTimestamp(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) {
        return 'Just now';
    } else if (diffMins < 60) {
        return `${diffMins}m ago`;
    } else if (diffHours < 24) {
        return `${diffHours}h ago`;
    } else if (diffDays < 7) {
        return `${diffDays}d ago`;
    } else {
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
        });
    }
}

/**
 * Show error state in the widget
 */
function showError() {
    const tbody = document.getElementById('catVisitsHistory');
    tbody.innerHTML = '<tr><td colspan="4" class="py-4 text-center text-red-400">Error loading visit history</td></tr>';
}

/**
 * Show no visits state
 */
function showNoVisits() {
    const tbody = document.getElementById('catVisitsHistory');
    tbody.innerHTML = '<tr><td colspan="4" class="py-4 text-center text-dark-muted">No visits yet</td></tr>';
    document.getElementById('catLastVisit').textContent = 'Never';
}
