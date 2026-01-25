/**
 * Admin Analytics Module
 * Simple visitor analytics for Frank's portfolio
 * Shows last 7 days of unique visitors, referral sources, and search terms
 */

import { ANALYTICS } from './constants.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Centralized domain config
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
const FRANK_FULL_NAME = DOMAIN_ROUTING_CONFIG.domains.frank_full_name;

let supabase = null;

/**
 * Initialize analytics module
 * @param {object} client - Supabase client
 */
export async function initAnalytics(client) {
    supabase = client;
    await loadAnalytics();
}

/**
 * Load all analytics data
 */
async function loadAnalytics() {
    await Promise.all([
        loadVisitorChart(),
        loadReferralSources(),
        loadSearchTerms()
    ]);
}

/**
 * Load and render visitors chart (last 7 days)
 */
async function loadVisitorChart() {
    const container = document.getElementById('visitors-chart');
    if (!container) {return;}

    try {
        // Get date range (last 7 days)
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 6); // TODO: use ANALYTICS.DAYS_BACK

        // Query visitor_sessions for franklisk.com portfolio only
        const { data, error } = await supabase
            .from('visitor_sessions')
            .select('created_at')
            .gte('created_at', startDate.toISOString())
            .lte('created_at', endDate.toISOString())
            .or(`landing_page.ilike.%${FRANK_PRIMARY}%,landing_page.ilike.%${FRANK_FULL_NAME}%`);

        if (error) {throw error;}

        // Group by day
        const dailyCounts = {};
        for (let i = 0; i < 7; i++) {
            const date = new Date(startDate);
            date.setDate(date.getDate() + i);
            const key = date.toISOString().split('T')[0];
            dailyCounts[key] = 0;
        }

        data.forEach(session => {
            // Skip sessions with null created_at
            if (!session.created_at) {return;}
            const key = session.created_at.split('T')[0];
            if (dailyCounts[key] !== undefined) {
                dailyCounts[key]++;
            }
        });

        // Find max for scaling
        const values = Object.values(dailyCounts);
        const maxValue = Math.max(...values, 1); // At least 1 to avoid division by zero

        // Render chart
        container.innerHTML = Object.entries(dailyCounts)
            .map(([date, count]) => {
                const height = (count / maxValue) * 120; // Max height 120px
                const dayLabel = new Date(date).toLocaleDateString('en-US', { weekday: 'short' });
                return `
                    <div class="chart-bar" style="height: ${Math.max(height, 4)}px" title="${count} visitors on ${date}">
                        <span class="chart-bar-value">${count}</span>
                        <span class="chart-bar-label">${dayLabel}</span>
                    </div>
                `;
            })
            .join('');

    } catch (err) {
        console.error('Failed to load visitor chart:', err);
        container.innerHTML = `<div class="empty-state">${ANALYTICS.CHART_ERROR}</div>`;
    }
}

/**
 * Load and render referral sources
 */
async function loadReferralSources() {
    const container = document.getElementById('referral-sources');
    if (!container) {return;}

    try {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 6);

        // Query for franklisk.com portfolio only
        const { data, error } = await supabase
            .from('visitor_sessions')
            .select('referrer')
            .gte('created_at', startDate.toISOString())
            .or(`landing_page.ilike.%${FRANK_PRIMARY}%,landing_page.ilike.%${FRANK_FULL_NAME}%`)
            .not('referrer', 'is', null)
            .not('referrer', 'eq', '');

        if (error) {throw error;}

        // Count referrers
        const counts = {};
        data.forEach(session => {
            if (session.referrer) {
                try {
                    const url = new URL(session.referrer);
                    const domain = url.hostname.replace('www.', '');
                    counts[domain] = (counts[domain] || 0) + 1;
                } catch {
                    // Invalid URL, skip
                }
            }
        });

        // Sort by count and take top 5
        const sorted = Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        if (sorted.length === 0) {
            container.innerHTML = `<div class="empty-state">${ANALYTICS.NO_REFERRALS}</div>`;
            return;
        }

        container.innerHTML = sorted
            .map(([domain, count]) => `
                <div class="analytics-list-item">
                    <span class="analytics-list-label">${domain}</span>
                    <span class="analytics-list-value">${count}</span>
                </div>
            `)
            .join('');

    } catch (err) {
        console.error('Failed to load referral sources:', err);
        container.innerHTML = `<div class="empty-state">${ANALYTICS.REFERRALS_ERROR}</div>`;
    }
}

/**
 * Load and render search terms
 */
async function loadSearchTerms() {
    const container = document.getElementById('search-terms');
    if (!container) {return;}

    try {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 6);

        const { data, error } = await supabase
            .from('visitor_sessions')
            .select('referrer')
            .gte('created_at', startDate.toISOString())
            .or(`landing_page.ilike.%${FRANK_PRIMARY}%,landing_page.ilike.%${FRANK_FULL_NAME}%`)
            .or('referrer.ilike.%google.%,referrer.ilike.%bing.%,referrer.ilike.%duckduckgo.%');

        if (error) {throw error;}

        // Extract search terms from referrer URLs
        const terms = {};
        data.forEach(session => {
            if (session.referrer) {
                try {
                    const url = new URL(session.referrer);
                    const q = url.searchParams.get('q') || url.searchParams.get('query');
                    if (q) {
                        terms[q.toLowerCase()] = (terms[q.toLowerCase()] || 0) + 1;
                    }
                } catch {
                    // Invalid URL, skip
                }
            }
        });

        // Sort and take top 5
        const sorted = Object.entries(terms)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        if (sorted.length === 0) {
            container.innerHTML = `<div class="empty-state">${ANALYTICS.NO_SEARCH_TERMS}</div>`;
            return;
        }

        container.innerHTML = sorted
            .map(([term, count]) => `
                <div class="analytics-list-item">
                    <span class="analytics-list-label">"${term}"</span>
                    <span class="analytics-list-value">${count}</span>
                </div>
            `)
            .join('');

    } catch (err) {
        console.error('Failed to load search terms:', err);
        container.innerHTML = `<div class="empty-state">${ANALYTICS.SEARCH_TERMS_ERROR}</div>`;
    }
}
