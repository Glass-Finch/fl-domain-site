/**
 * Tests for Escape Fund Module (js/escape-fund.js)
 *
 * Tests only the actual logic that could break:
 * 1. replaceTemplateVariables() - Pure string replacement function
 * 2. shouldShowEscapeFundBanner() - localStorage + time calculation
 * 3. handleCatVisit() - isCat check (early return)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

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

describe('shouldShowEscapeFundBanner', () => {
    let escapeFund;

    beforeEach(async () => {
        vi.resetModules();
        mockLocalStorage.clear();
        escapeFund = await import('../js/escape-fund.js');
    });

    it('returns true when banner flag set and within 24 hours', () => {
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

describe('handleCatVisit', () => {
    let escapeFund;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        mockLocalStorage.clear();
        conditionalIframe = await import('../js/conditional-iframe.js');
        escapeFund = await import('../js/escape-fund.js');
    });

    it('returns false immediately when not Cat', async () => {
        conditionalIframe.isCat = vi.fn(() => false);

        const result = await escapeFund.handleCatVisit('test-session');

        expect(result).toBe(false);
        // Should not have checked localStorage since it returned early
        expect(conditionalIframe.isCat).toHaveBeenCalled();
    });
});
