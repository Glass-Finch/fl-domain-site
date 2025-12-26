/**
 * Tests for Admin Analytics Module (admin/analytics.js)
 *
 * Note: The analytics module makes complex Supabase queries.
 * These unit tests focus on:
 * - Module exports and initialization
 * - DOM container handling
 * - Error resilience
 *
 * Full query testing should be done via integration tests against
 * a real Supabase instance.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock constants
vi.mock('../../admin/constants.js', () => ({
    ANALYTICS: {
        CHART_ERROR: 'Failed to load chart',
        NO_REFERRALS: 'No referral data',
        REFERRALS_ERROR: 'Failed to load referrals',
        NO_SEARCH_TERMS: 'No search terms',
        SEARCH_TERMS_ERROR: 'Failed to load search terms'
    }
}));

function setupDOM() {
    document.body.innerHTML = `
        <div id="visitors-chart"></div>
        <div id="referral-sources"></div>
        <div id="search-terms"></div>
    `;
}

// Create a mock that handles any query chain and returns error
// This lets us test error handling paths
function createErrorMockSupabase() {
    const chainMock = () => new Proxy({}, {
        get: () => chainMock
    });

    // End the chain with a Promise that returns an error
    const terminalMock = {
        then: (resolve) => resolve({ data: null, error: { message: 'Mock error' } }),
        catch: () => terminalMock
    };

    return {
        from: () => new Proxy({}, {
            get: (_, prop) => {
                // Terminal methods that return promises
                if (prop === 'then' || prop === 'catch') {
                    return terminalMock[prop];
                }
                // Chain methods return the proxy
                return () => new Proxy({}, {
                    get: function handler(_, p) {
                        if (p === 'then') return terminalMock.then;
                        if (p === 'catch') return terminalMock.catch;
                        return () => new Proxy({}, { get: handler });
                    }
                });
            }
        })
    };
}

// Create a successful mock for visitors (simpler query)
function createVisitorsMockSupabase(sessions) {
    return {
        from: () => ({
            select: () => ({
                gte: () => ({
                    lte: () => ({
                        or: () => Promise.resolve({ data: sessions, error: null })
                    })
                })
            })
        })
    };
}

describe('Analytics Module', () => {
    let analyticsModule;

    beforeEach(async () => {
        setupDOM();
        vi.resetModules();
        // Suppress console.error for cleaner test output
        vi.spyOn(console, 'error').mockImplementation(() => {});
        analyticsModule = await import('../../admin/analytics.js');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('initAnalytics', () => {
        it('exports initAnalytics function', () => {
            expect(typeof analyticsModule.initAnalytics).toBe('function');
        });

        it('does not throw when DOM containers are missing', async () => {
            document.body.innerHTML = '';
            const mockSupabase = createErrorMockSupabase();

            // Should not throw - graceful handling of missing containers
            await expect(analyticsModule.initAnalytics(mockSupabase)).resolves.not.toThrow();
        });

        it('handles query errors gracefully (displays error state)', async () => {
            const mockSupabase = createErrorMockSupabase();

            await analyticsModule.initAnalytics(mockSupabase);

            // Check that error messages were logged
            expect(console.error).toHaveBeenCalled();
        });
    });

    describe('Visitor Chart Rendering', () => {
        it('renders 7 chart bars for 7 days', async () => {
            // Create dates for today
            const today = new Date();
            const sessions = [
                { created_at: today.toISOString() },
                { created_at: today.toISOString() },
            ];

            // Create a mock that only handles the visitor query correctly
            // Other queries will fail but that's OK for this test
            const mockSupabase = createVisitorsMockSupabase(sessions);

            await analyticsModule.initAnalytics(mockSupabase);

            const chart = document.getElementById('visitors-chart');
            const bars = chart.querySelectorAll('.chart-bar');

            expect(bars.length).toBe(7);
        });

        it('renders bars with correct structure (value + label)', async () => {
            const mockSupabase = createVisitorsMockSupabase([]);

            await analyticsModule.initAnalytics(mockSupabase);

            const chart = document.getElementById('visitors-chart');
            const bar = chart.querySelector('.chart-bar');

            expect(bar).toBeTruthy();
            expect(bar.querySelector('.chart-bar-value')).toBeTruthy();
            expect(bar.querySelector('.chart-bar-label')).toBeTruthy();
        });

        it('shows day abbreviations in labels', async () => {
            const mockSupabase = createVisitorsMockSupabase([]);

            await analyticsModule.initAnalytics(mockSupabase);

            const chart = document.getElementById('visitors-chart');
            const labels = chart.querySelectorAll('.chart-bar-label');

            // Should have day names like 'Mon', 'Tue', 'Wed', etc.
            const dayAbbrevs = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            labels.forEach(label => {
                expect(dayAbbrevs).toContain(label.textContent);
            });
        });

        it('includes visitor count in title attribute for accessibility', async () => {
            const today = new Date();
            const sessions = [
                { created_at: today.toISOString() },
            ];

            const mockSupabase = createVisitorsMockSupabase(sessions);

            await analyticsModule.initAnalytics(mockSupabase);

            const chart = document.getElementById('visitors-chart');
            const bars = chart.querySelectorAll('.chart-bar');

            // At least one bar should have title with visitor count
            const hasTitle = Array.from(bars).some(bar =>
                bar.getAttribute('title')?.includes('visitor')
            );
            expect(hasTitle).toBe(true);
        });

    });

    describe('Error Resilience', () => {
        it('continues loading other sections when one fails', async () => {
            // With error mock, all queries fail but module shouldn't crash
            const mockSupabase = createErrorMockSupabase();

            await analyticsModule.initAnalytics(mockSupabase);

            // All containers should still exist (not removed on error)
            expect(document.getElementById('visitors-chart')).toBeTruthy();
            expect(document.getElementById('referral-sources')).toBeTruthy();
            expect(document.getElementById('search-terms')).toBeTruthy();
        });

        it('shows error state in failed sections', async () => {
            const mockSupabase = createErrorMockSupabase();

            await analyticsModule.initAnalytics(mockSupabase);

            // At least one section should show empty-state (error message)
            const emptyStates = document.querySelectorAll('.empty-state');
            expect(emptyStates.length).toBeGreaterThan(0);
        });
    });
});
