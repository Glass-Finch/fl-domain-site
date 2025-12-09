/**
 * Tests for Escape Fund Module (js/escape-fund.js)
 *
 * Tests:
 * 1. getEscapeFund() - Fetch fund amounts
 * 2. incrementEscapeFund() - Session deduplication
 * 3. handleCatVisit() - 24-hour rate limiting
 * 4. shouldShowEscapeFundBanner() - Banner expiration
 * 5. replaceTemplateVariables() - Template replacement
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock data
const MOCK_FUND = {
    id: 1,
    total_amount: 5000,
    cat_contribution: 1500,
    last_cat_session_id: 'old-session-123',
    last_updated: '2025-01-01T00:00:00Z'
};

// Create mock Supabase client
function createMockSupabase(options = {}) {
    const {
        fundData = MOCK_FUND,
        fundError = null,
        updateError = null
    } = options;

    return {
        from: vi.fn(() => ({
            select: vi.fn(() => ({
                limit: vi.fn(() => ({
                    single: vi.fn(() => Promise.resolve({ data: fundData, error: fundError }))
                }))
            })),
            update: vi.fn(() => ({
                eq: vi.fn(() => ({
                    select: vi.fn(() => ({
                        single: vi.fn(() => Promise.resolve({
                            data: {
                                ...fundData,
                                total_amount: fundData.total_amount + 100,
                                cat_contribution: fundData.cat_contribution + 100
                            },
                            error: updateError
                        }))
                    }))
                }))
            }))
        }))
    };
}

// Mock localStorage
const mockLocalStorage = (() => {
    let store = {};
    return {
        getItem: vi.fn((key) => store[key] || null),
        setItem: vi.fn((key, value) => { store[key] = String(value); }),
        removeItem: vi.fn((key) => { delete store[key]; }),
        clear: vi.fn(() => { store = {}; })
    };
})();

Object.defineProperty(global, 'localStorage', {
    value: mockLocalStorage,
    writable: true
});

// Mock supabase-config module
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn()
    }
}));

// Mock conditional-iframe module for isCat
vi.mock('../js/conditional-iframe.js', () => ({
    isCat: vi.fn(() => false)
}));

describe('Escape Fund Module', () => {
    let escapeFund;
    let mockSupabase;
    let supabaseConfig;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        mockLocalStorage.clear();

        mockSupabase = createMockSupabase();
        supabaseConfig = await import('../js/supabase-config.js');
        supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

        conditionalIframe = await import('../js/conditional-iframe.js');

        escapeFund = await import('../js/escape-fund.js');
    });

    describe('getEscapeFund', () => {
        it('returns fund amounts from database', async () => {
            const result = await escapeFund.getEscapeFund();

            expect(result.total_amount).toBe(5000);
            expect(result.cat_contribution).toBe(1500);
        });

        it('returns zero amounts on database error', async () => {
            mockSupabase = createMockSupabase({ fundError: new Error('DB error') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.getEscapeFund();

            expect(result.total_amount).toBe(0);
            expect(result.cat_contribution).toBe(0);
        });

        it('returns zero amounts on exception', async () => {
            mockSupabase = {
                from: vi.fn(() => { throw new Error('Connection failed'); })
            };
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.getEscapeFund();

            expect(result.total_amount).toBe(0);
            expect(result.cat_contribution).toBe(0);
        });

        it('handles null data gracefully', async () => {
            mockSupabase = createMockSupabase({ fundData: null });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.getEscapeFund();

            expect(result.total_amount).toBe(0);
            expect(result.cat_contribution).toBe(0);
        });
    });

    describe('incrementEscapeFund', () => {
        it('increments fund by $100 for new session', async () => {
            const result = await escapeFund.incrementEscapeFund('new-session-456');

            expect(result.total_amount).toBe(5100);
            expect(result.cat_contribution).toBe(1600);
            expect(result.incremented).toBe(true);
        });

        it('does not increment for same session (deduplication)', async () => {
            // Mock returns session that matches the input
            mockSupabase = createMockSupabase({
                fundData: { ...MOCK_FUND, last_cat_session_id: 'duplicate-session' }
            });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.incrementEscapeFund('duplicate-session');

            expect(result.already_incremented).toBe(true);
            expect(result.total_amount).toBe(5000); // Unchanged
        });

        it('returns null when no fund record exists', async () => {
            mockSupabase = createMockSupabase({ fundData: null });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.incrementEscapeFund('test-session');

            expect(result).toBeNull();
        });

        it('returns null on update error', async () => {
            mockSupabase = createMockSupabase({ updateError: new Error('Update failed') });
            // Override the update mock to return error
            mockSupabase.from = vi.fn(() => ({
                select: vi.fn(() => ({
                    limit: vi.fn(() => ({
                        single: vi.fn(() => Promise.resolve({ data: MOCK_FUND, error: null }))
                    }))
                })),
                update: vi.fn(() => ({
                    eq: vi.fn(() => ({
                        select: vi.fn(() => ({
                            single: vi.fn(() => Promise.resolve({ data: null, error: new Error('Update failed') }))
                        }))
                    }))
                }))
            }));
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.incrementEscapeFund('test-session');

            expect(result).toBeNull();
        });
    });

    describe('handleCatVisit', () => {
        it('returns false when not Cat', async () => {
            conditionalIframe.isCat = vi.fn(() => false);

            const result = await escapeFund.handleCatVisit('test-session');

            expect(result).toBe(false);
        });

        it('returns false when shown within 24 hours', async () => {
            conditionalIframe.isCat = vi.fn(() => true);
            // Set last shown to 1 hour ago
            const oneHourAgo = Date.now() - (1 * 60 * 60 * 1000);
            mockLocalStorage.getItem = vi.fn((key) => {
                if (key === 'escape_fund_last_shown') return oneHourAgo.toString();
                return null;
            });

            const result = await escapeFund.handleCatVisit('test-session');

            expect(result).toBe(false);
        });

        it('increments fund when Cat visits after 24 hours', async () => {
            conditionalIframe.isCat = vi.fn(() => true);
            // Set last shown to 25 hours ago
            const twentyFiveHoursAgo = Date.now() - (25 * 60 * 60 * 1000);
            mockLocalStorage.getItem = vi.fn((key) => {
                if (key === 'escape_fund_last_shown') return twentyFiveHoursAgo.toString();
                return null;
            });

            const result = await escapeFund.handleCatVisit('new-session');

            expect(result).toBe(true);
            expect(mockLocalStorage.setItem).toHaveBeenCalledWith('escape_fund_show_banner', 'true');
        });

        it('increments fund on first Cat visit (no previous record)', async () => {
            conditionalIframe.isCat = vi.fn(() => true);
            mockLocalStorage.getItem = vi.fn(() => null);

            const result = await escapeFund.handleCatVisit('first-session');

            expect(result).toBe(true);
        });

        it('returns false when increment returns already_incremented', async () => {
            conditionalIframe.isCat = vi.fn(() => true);
            mockLocalStorage.getItem = vi.fn(() => null);

            // Mock to return already_incremented
            mockSupabase = createMockSupabase({
                fundData: { ...MOCK_FUND, last_cat_session_id: 'first-session' }
            });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

            const result = await escapeFund.handleCatVisit('first-session');

            expect(result).toBe(false);
        });
    });

    describe('shouldShowEscapeFundBanner', () => {
        it('returns false when no banner flag set', () => {
            mockLocalStorage.getItem = vi.fn(() => null);

            const result = escapeFund.shouldShowEscapeFundBanner();

            expect(result).toBe(false);
        });

        it('returns false when no last_shown timestamp', () => {
            mockLocalStorage.getItem = vi.fn((key) => {
                if (key === 'escape_fund_show_banner') return 'true';
                return null;
            });

            const result = escapeFund.shouldShowEscapeFundBanner();

            expect(result).toBe(false);
        });

        it('returns true when shown within 24 hours', () => {
            const oneHourAgo = Date.now() - (1 * 60 * 60 * 1000);
            mockLocalStorage.getItem = vi.fn((key) => {
                if (key === 'escape_fund_show_banner') return 'true';
                if (key === 'escape_fund_last_shown') return oneHourAgo.toString();
                return null;
            });

            const result = escapeFund.shouldShowEscapeFundBanner();

            expect(result).toBe(true);
        });

        it('returns false and clears storage after 24 hours', () => {
            const twentyFiveHoursAgo = Date.now() - (25 * 60 * 60 * 1000);
            mockLocalStorage.getItem = vi.fn((key) => {
                if (key === 'escape_fund_show_banner') return 'true';
                if (key === 'escape_fund_last_shown') return twentyFiveHoursAgo.toString();
                return null;
            });

            const result = escapeFund.shouldShowEscapeFundBanner();

            expect(result).toBe(false);
            expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('escape_fund_show_banner');
        });
    });

    describe('replaceTemplateVariables', () => {
        it('replaces {{total_amount}} with formatted value', () => {
            const fund = { total_amount: 5000, cat_contribution: 1500 };
            const text = 'Total: {{total_amount}}';

            const result = escapeFund.replaceTemplateVariables(text, fund);

            expect(result).toBe('Total: $5,000');
        });

        it('replaces {{cat_contribution}} with formatted value', () => {
            const fund = { total_amount: 5000, cat_contribution: 1500 };
            const text = 'Cat contributed: {{cat_contribution}}';

            const result = escapeFund.replaceTemplateVariables(text, fund);

            expect(result).toBe('Cat contributed: $1,500');
        });

        it('replaces multiple variables in same text', () => {
            const fund = { total_amount: 5000, cat_contribution: 1500 };
            const text = 'Total: {{total_amount}}, Cat: {{cat_contribution}}';

            const result = escapeFund.replaceTemplateVariables(text, fund);

            expect(result).toBe('Total: $5,000, Cat: $1,500');
        });

        it('replaces all occurrences of same variable', () => {
            const fund = { total_amount: 5000, cat_contribution: 1500 };
            const text = '{{total_amount}} plus {{total_amount}}';

            const result = escapeFund.replaceTemplateVariables(text, fund);

            expect(result).toBe('$5,000 plus $5,000');
        });

        it('handles null/undefined text', () => {
            const fund = { total_amount: 5000, cat_contribution: 1500 };

            expect(escapeFund.replaceTemplateVariables(null, fund)).toBeNull();
            expect(escapeFund.replaceTemplateVariables(undefined, fund)).toBeUndefined();
        });

        it('handles large numbers with proper formatting', () => {
            const fund = { total_amount: 1000000, cat_contribution: 500000 };
            const text = '{{total_amount}}';

            const result = escapeFund.replaceTemplateVariables(text, fund);

            expect(result).toBe('$1,000,000');
        });

        it('handles zero values', () => {
            const fund = { total_amount: 0, cat_contribution: 0 };
            const text = 'Total: {{total_amount}}';

            const result = escapeFund.replaceTemplateVariables(text, fund);

            expect(result).toBe('Total: $0');
        });
    });

    describe('isCat re-export', () => {
        it('exports isCat from conditional-iframe', () => {
            expect(escapeFund.isCat).toBeDefined();
            expect(typeof escapeFund.isCat).toBe('function');
        });
    });
});
