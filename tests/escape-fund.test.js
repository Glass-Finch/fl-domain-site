/**
 * Tests for Escape Fund Module (js/escape-fund.js)
 *
 * Tests only the actual logic that could break:
 * 1. replaceTemplateVariables() - Pure string replacement function
 * 2. handleCatVisit() - isCat check (early return)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock isCat to test handleCatVisit early return
vi.mock('../js/conditional-iframe.js', () => ({
    isCat: vi.fn(() => false)
}));

// Mock supabase-config (needed for module import but not tested)
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn(() => Promise.resolve(null))
    }
}));

describe('replaceTemplateVariables', () => {
    let escapeFund;

    beforeEach(async () => {
        vi.resetModules();
        escapeFund = await import('../js/escape-fund.js');
    });

    it('replaces {{total_amount}} and {{cat_contribution}} with formatted values', () => {
        const fund = { total_amount: 5000, cat_contribution: 1500 };
        const text = 'Total: {{total_amount}}, Cat: {{cat_contribution}}';

        const result = escapeFund.replaceTemplateVariables(text, fund);

        expect(result).toBe('Total: $5,000, Cat: $1,500');
    });

    it('formats large numbers with commas', () => {
        const fund = { total_amount: 1000000, cat_contribution: 500000 };
        const text = '{{total_amount}}';

        const result = escapeFund.replaceTemplateVariables(text, fund);

        expect(result).toBe('$1,000,000');
    });

    it('returns null/undefined input unchanged', () => {
        const fund = { total_amount: 5000, cat_contribution: 1500 };

        expect(escapeFund.replaceTemplateVariables(null, fund)).toBeNull();
        expect(escapeFund.replaceTemplateVariables(undefined, fund)).toBeUndefined();
    });
});

describe('handleCatVisit', () => {
    let escapeFund;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        conditionalIframe = await import('../js/conditional-iframe.js');
        escapeFund = await import('../js/escape-fund.js');
    });

    it('returns false immediately when not Cat', async () => {
        conditionalIframe.isCat = vi.fn(() => false);

        const result = await escapeFund.handleCatVisit('test-session');

        expect(result).toBe(false);
        // Should return early since it's not Cat's device
        expect(conditionalIframe.isCat).toHaveBeenCalled();
    });
});

describe('isEscapeFundBannerEnabled', () => {
    let escapeFund;
    let supabaseConfig;

    beforeEach(async () => {
        vi.resetModules();
    });

    it('returns true when no setting exists (default behavior)', async () => {
        // Mock Supabase to return null (no setting)
        vi.doMock('../js/supabase-config.js', () => ({
            default: {
                getClient: vi.fn(() => Promise.resolve({
                    from: () => ({
                        select: () => ({
                            eq: () => ({
                                maybeSingle: () => Promise.resolve({ data: null, error: null })
                            })
                        })
                    })
                }))
            }
        }));

        escapeFund = await import('../js/escape-fund.js');
        const result = await escapeFund.isEscapeFundBannerEnabled();

        expect(result).toBe(true);
    });

    it('returns true when banner_enabled is true', async () => {
        vi.doMock('../js/supabase-config.js', () => ({
            default: {
                getClient: vi.fn(() => Promise.resolve({
                    from: () => ({
                        select: () => ({
                            eq: () => ({
                                maybeSingle: () => Promise.resolve({
                                    data: { setting_value: { banner_enabled: true } },
                                    error: null
                                })
                            })
                        })
                    })
                }))
            }
        }));

        escapeFund = await import('../js/escape-fund.js');
        const result = await escapeFund.isEscapeFundBannerEnabled();

        expect(result).toBe(true);
    });

    it('returns false when banner_enabled is false', async () => {
        vi.doMock('../js/supabase-config.js', () => ({
            default: {
                getClient: vi.fn(() => Promise.resolve({
                    from: () => ({
                        select: () => ({
                            eq: () => ({
                                maybeSingle: () => Promise.resolve({
                                    data: { setting_value: { banner_enabled: false } },
                                    error: null
                                })
                            })
                        })
                    })
                }))
            }
        }));

        escapeFund = await import('../js/escape-fund.js');
        const result = await escapeFund.isEscapeFundBannerEnabled();

        expect(result).toBe(false);
    });

    it('returns true on database error (fail-safe default)', async () => {
        vi.doMock('../js/supabase-config.js', () => ({
            default: {
                getClient: vi.fn(() => Promise.resolve({
                    from: () => ({
                        select: () => ({
                            eq: () => ({
                                maybeSingle: () => Promise.resolve({
                                    data: null,
                                    error: { message: 'Database error' }
                                })
                            })
                        })
                    })
                }))
            }
        }));

        escapeFund = await import('../js/escape-fund.js');
        const result = await escapeFund.isEscapeFundBannerEnabled();

        expect(result).toBe(true);
    });
});
