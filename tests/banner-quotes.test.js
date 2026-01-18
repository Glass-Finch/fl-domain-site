/**
 * Tests for Banner Quotes Display Logic (banner-quotes.js)
 *
 * These tests verify the BUSINESS REQUIREMENTS:
 * 1. Non-Cat users should NEVER see the escape fund banner
 * 2. Cat users see escape fund banner when toggle is ON
 * 3. Cat users see daily quote when toggle is OFF
 *
 * IMPORTANT: These tests actually call the BannerQuotes class methods,
 * not duplicated logic. This ensures the actual code is tested.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.emails.admin;

// Mock browser globals
const mockBannerElement = {
    innerHTML: '',
    appendChild: vi.fn()
};

global.window = {
    innerWidth: 1024,
    addEventListener: vi.fn(),
    analyticsSessionId: 'test-session'
};

global.document = {
    readyState: 'complete',
    querySelector: vi.fn(() => mockBannerElement),
    addEventListener: vi.fn(),
    createElement: vi.fn(() => ({
        className: '',
        textContent: '',
        title: '',
        innerHTML: '',
        onclick: null,
        appendChild: vi.fn()
    }))
};

// Track mock state
let mockIsCat = false;
let mockBannerEnabled = true;
let mockDailyQuote = { type: 'quote', text: 'Daily quote', author: 'Author' };
let mockAllQuotes = [];

// Mock escape-fund.js
vi.mock('../js/escape-fund.js', () => ({
    getEscapeFund: vi.fn(() => Promise.resolve({ total_amount: 24000, cat_contribution: 4000 })),
    handleCatVisit: vi.fn(() => Promise.resolve(false)),
    isCat: vi.fn(() => mockIsCat),
    isEscapeFundBannerEnabled: vi.fn(() => Promise.resolve(mockBannerEnabled)),
    replaceTemplateVariables: vi.fn((text, fund) =>
        text?.replace('{{total_amount}}', `$${fund.total_amount.toLocaleString()}`)
            .replace('{{cat_contribution}}', `$${fund.cat_contribution.toLocaleString()}`)
    )
}));

// Mock quotes.js
vi.mock('../js/quotes.js', () => ({
    default: {
        getDailyQuote: vi.fn(() => Promise.resolve(mockDailyQuote)),
        getAllQuotes: vi.fn(() => Promise.resolve({ success: true, data: mockAllQuotes })),
        getBannerSettings: vi.fn(() => Promise.resolve({ success: true, data: { editing_enabled: true } })),
        supabase: { functions: { invoke: vi.fn() } },
        init: vi.fn()
    }
}));

// Mock components
vi.mock('../components/quote-modal.js', () => ({
    quoteModal: { setRefreshHandler: vi.fn(), show: vi.fn() }
}));

vi.mock('../components/banner-edit-modal.js', () => ({
    bannerEditModal: { setSaveHandler: vi.fn(), show: vi.fn() }
}));

describe('BannerQuotes.isEscapeFundTemplate()', () => {
    let BannerQuotes;

    beforeEach(async () => {
        vi.resetModules();
        mockIsCat = false;
        mockBannerEnabled = true;

        // Import the module to get the class
        const module = await import('../banner-quotes.js');
        BannerQuotes = module.default || window.bannerQuotes?.constructor;
    });

    it('identifies escape fund template with {{total_amount}}', async () => {
        const bannerQuotes = window.bannerQuotes;
        const template = {
            type: 'notification',
            text: "Frank's Escape Fund: {{total_amount}}"
        };

        expect(bannerQuotes.isEscapeFundTemplate(template)).toBe(true);
    });

    it('identifies escape fund template with {{cat_contribution}}', async () => {
        const bannerQuotes = window.bannerQuotes;
        const template = {
            type: 'notification',
            text: "Cat contributed {{cat_contribution}}"
        };

        expect(bannerQuotes.isEscapeFundTemplate(template)).toBe(true);
    });

    it('rejects regular quotes', async () => {
        const bannerQuotes = window.bannerQuotes;
        const quote = {
            type: 'quote',
            text: "Regular quote text"
        };

        expect(bannerQuotes.isEscapeFundTemplate(quote)).toBe(false);
    });

    it('rejects notifications without template variables', async () => {
        const bannerQuotes = window.bannerQuotes;
        const notification = {
            type: 'notification',
            text: "Some other notification"
        };

        expect(bannerQuotes.isEscapeFundTemplate(notification)).toBe(false);
    });

    it('handles null/undefined gracefully', async () => {
        const bannerQuotes = window.bannerQuotes;

        expect(bannerQuotes.isEscapeFundTemplate(null)).toBe(false);
        expect(bannerQuotes.isEscapeFundTemplate(undefined)).toBe(false);
        expect(bannerQuotes.isEscapeFundTemplate({})).toBe(false);
    });
});

describe('BannerQuotes.shouldShowEscapeFundBanner()', () => {
    beforeEach(async () => {
        vi.resetModules();
    });

    it('returns false for non-Cat users regardless of toggle', async () => {
        mockIsCat = false;
        mockBannerEnabled = true;

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;

        // Wait for setup to complete
        await bannerQuotes.setup();

        expect(bannerQuotes.shouldShowEscapeFundBanner()).toBe(false);
    });

    it('returns true for Cat when toggle is ON', async () => {
        mockIsCat = true;
        mockBannerEnabled = true;

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;
        await bannerQuotes.setup();

        expect(bannerQuotes.shouldShowEscapeFundBanner()).toBe(true);
    });

    it('returns false for Cat when toggle is OFF', async () => {
        mockIsCat = true;
        mockBannerEnabled = false;

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;
        await bannerQuotes.setup();

        expect(bannerQuotes.shouldShowEscapeFundBanner()).toBe(false);
    });
});

describe('BannerQuotes.loadQuote() - Core Business Logic', () => {
    const escapeFundTemplate = {
        id: 99,
        type: 'notification',
        text: "Escape Fund: {{total_amount}} (+{{cat_contribution}} from Cat)",
        active: true
    };

    const regularQuote = {
        id: 1,
        type: 'quote',
        text: 'Regular inspirational quote',
        author: 'Famous Person',
        active: true
    };

    beforeEach(async () => {
        vi.resetModules();
        mockAllQuotes = [escapeFundTemplate, regularQuote];
    });

    it('NON-CAT: never sees escape fund even if getDailyQuote returns it', async () => {
        mockIsCat = false;
        mockBannerEnabled = true;
        mockDailyQuote = escapeFundTemplate; // Simulate the bug scenario

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;

        await bannerQuotes.loadQuote();

        // CRITICAL: Non-Cat should NOT have escape fund template
        expect(bannerQuotes.currentQuote.type).not.toBe('notification');
        expect(bannerQuotes.currentQuote.text).not.toContain('{{total_amount}}');
        expect(bannerQuotes.currentQuote.text).not.toContain('{{cat_contribution}}');
    });

    it('NON-CAT: sees regular daily quote when it is not escape fund', async () => {
        mockIsCat = false;
        mockBannerEnabled = true;
        mockDailyQuote = regularQuote;

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;

        await bannerQuotes.loadQuote();

        expect(bannerQuotes.currentQuote.text).toBe('Regular inspirational quote');
        expect(bannerQuotes.currentQuote.type).toBe('quote');
    });

    it('CAT + TOGGLE ON: sees escape fund template', async () => {
        mockIsCat = true;
        mockBannerEnabled = true;
        mockAllQuotes = [escapeFundTemplate, regularQuote];

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;

        await bannerQuotes.loadQuote();

        expect(bannerQuotes.currentQuote.type).toBe('notification');
        expect(bannerQuotes.currentQuote.text).toContain('{{total_amount}}');
    });

    it('CAT + TOGGLE OFF: sees regular quote, not escape fund', async () => {
        mockIsCat = true;
        mockBannerEnabled = false;
        mockDailyQuote = regularQuote;

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;

        await bannerQuotes.loadQuote();

        // Cat with toggle OFF should see regular quote
        expect(bannerQuotes.currentQuote.type).toBe('quote');
        expect(bannerQuotes.currentQuote.text).not.toContain('{{total_amount}}');
    });

    it('NON-CAT: falls back to default when no regular quotes available', async () => {
        mockIsCat = false;
        mockBannerEnabled = true;
        mockDailyQuote = escapeFundTemplate;
        mockAllQuotes = [escapeFundTemplate]; // Only escape fund, no regular quotes

        await import('../banner-quotes.js');
        const bannerQuotes = window.bannerQuotes;

        await bannerQuotes.loadQuote();

        // Should fall back to default, NOT show escape fund
        expect(bannerQuotes.currentQuote.text).not.toContain('{{total_amount}}');
        expect(bannerQuotes.currentQuote.text).toBe(`Contact ${ADMIN_EMAIL} to claim this domain`);
    });
});
