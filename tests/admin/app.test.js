/**
 * Tests for Admin App Module (admin/app.js)
 *
 * Tests:
 * - Tab navigation: switching active tab
 * - Tab navigation: showing/hiding correct panels
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the imported modules before importing app.js
vi.mock('../../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn().mockResolvedValue({
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: { setting_value: {} }, error: null })
        })
    }
}));

vi.mock('../../admin/contacts.js', () => ({
    initContacts: vi.fn().mockResolvedValue()
}));

vi.mock('../../admin/config-editor.js', () => ({
    initConfigEditor: vi.fn().mockResolvedValue(),
    getConfig: vi.fn().mockReturnValue({}),
    triggerSave: vi.fn()
}));

vi.mock('../../admin/array-editor.js', () => ({
    initArrayEditor: vi.fn()
}));

vi.mock('../../admin/preview.js', () => ({
    initPreview: vi.fn()
}));

vi.mock('../../admin/deploy.js', () => ({
    initDeploy: vi.fn()
}));

// Setup DOM for tab tests
function setupTabDOM() {
    document.body.innerHTML = `
        <nav class="tab-nav">
            <button class="tab-btn active" data-tab="contact">Contact</button>
            <button class="tab-btn" data-tab="hero">Hero</button>
            <button class="tab-btn" data-tab="about">About</button>
            <button class="tab-btn" data-tab="social">Social</button>
        </nav>
        <main class="tab-content">
            <section id="tab-contact" class="tab-panel active"></section>
            <section id="tab-hero" class="tab-panel hidden"></section>
            <section id="tab-about" class="tab-panel hidden"></section>
            <section id="tab-social" class="tab-panel hidden"></section>
        </main>
    `;
}

describe('Admin App - Tab Navigation', () => {
    let initTabs;

    beforeEach(async () => {
        setupTabDOM();
        // Reset modules to get fresh import
        vi.resetModules();
        // Import the actual function
        const appModule = await import('../../admin/app.js');
        initTabs = appModule.initTabs;
    });

    it('initTabs sets up click listeners on tab buttons', () => {
        // Call the actual function
        initTabs();

        // Click hero tab
        const heroTab = document.querySelector('[data-tab="hero"]');
        heroTab.click();

        // Verify hero tab is now active (proving the listener was attached)
        expect(heroTab.classList.contains('active')).toBe(true);
    });

    it('switches active class to clicked tab button', () => {
        initTabs();

        const heroTab = document.querySelector('[data-tab="hero"]');
        const contactTab = document.querySelector('[data-tab="contact"]');

        heroTab.click();

        expect(heroTab.classList.contains('active')).toBe(true);
        expect(contactTab.classList.contains('active')).toBe(false);
    });

    it('shows correct panel when tab is clicked', () => {
        initTabs();

        const aboutTab = document.querySelector('[data-tab="about"]');
        aboutTab.click();

        const aboutPanel = document.getElementById('tab-about');
        const contactPanel = document.getElementById('tab-contact');

        expect(aboutPanel.classList.contains('hidden')).toBe(false);
        expect(aboutPanel.classList.contains('active')).toBe(true);
        expect(contactPanel.classList.contains('hidden')).toBe(true);
        expect(contactPanel.classList.contains('active')).toBe(false);
    });

    it('handles rapid tab switching', () => {
        initTabs();

        document.querySelector('[data-tab="hero"]').click();
        document.querySelector('[data-tab="about"]').click();
        document.querySelector('[data-tab="social"]').click();
        document.querySelector('[data-tab="contact"]').click();

        // Final state should be contact
        expect(document.querySelector('[data-tab="contact"]').classList.contains('active')).toBe(true);
        expect(document.getElementById('tab-contact').classList.contains('active')).toBe(true);

        // Only one tab should be active
        const activeTabs = document.querySelectorAll('.tab-btn.active');
        expect(activeTabs.length).toBe(1);

        // Only one panel should be visible
        const visiblePanels = document.querySelectorAll('.tab-panel:not(.hidden)');
        expect(visiblePanels.length).toBe(1);
    });

    it('maintains only one active tab at a time', () => {
        initTabs();

        ['hero', 'about', 'social', 'contact'].forEach(tabName => {
            document.querySelector(`[data-tab="${tabName}"]`).click();

            const activeTabs = document.querySelectorAll('.tab-btn.active');
            expect(activeTabs.length).toBe(1);
            expect(activeTabs[0].dataset.tab).toBe(tabName);
        });
    });

    it('does not throw if tabs are missing from DOM', () => {
        document.body.innerHTML = '';

        expect(() => initTabs()).not.toThrow();
    });
});
