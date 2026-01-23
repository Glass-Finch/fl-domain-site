/**
 * Tests for Navigation Module (stats/js/navigation.js)
 *
 * Tests DOM manipulation for section switching and sidebar behavior.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock dependencies
vi.mock('../../stats/js/utils.js', () => ({
    state: { currentSection: 'overview', refreshInterval: null, supabase: {} },
    updateDateInputsForPeriod: vi.fn()
}));

vi.mock('../../stats/js/analytics.js', () => ({
    loadAnalyticsData: vi.fn(() => Promise.resolve())
}));

vi.mock('../../stats/config.js', () => ({
    default: { settings: { autoRefreshInterval: 300000 } }
}));

// Setup DOM
function setupDOM() {
    document.body.innerHTML = `
        <aside id="sidebar" class="-translate-x-full lg:translate-x-0">
            <div class="sidebar-item active" data-section="overview">Overview</div>
            <div class="sidebar-item" data-section="visitors">Visitors</div>
            <div class="sidebar-item" data-section="geographic">Geographic</div>
        </aside>
        <button id="sidebarToggle">Toggle</button>
        <button id="sidebarClose">Close</button>
        <h1 id="sectionTitle">Overview</h1>
        <main>
            <section id="overview-section">Overview</section>
            <section id="visitors-section" class="hidden">Visitors</section>
            <section id="geographic-section" class="hidden">Geographic</section>
        </main>
    `;
}

describe('Navigation Module', () => {
    let navigation;

    beforeEach(async () => {
        vi.resetModules();
        setupDOM();

        Object.defineProperty(window, 'innerWidth', { value: 1200, writable: true });

        // Import utils to ensure state is initialized
        await import('../../stats/js/utils.js');
        navigation = await import('../../stats/js/navigation.js');
    });

    describe('Section Switching', () => {
        it('shows target section and hides others', () => {
            navigation.switchSection('visitors');

            expect(document.getElementById('visitors-section').classList.contains('hidden')).toBe(false);
            expect(document.getElementById('overview-section').classList.contains('hidden')).toBe(true);
        });

        it('updates section title', () => {
            navigation.switchSection('visitors');
            expect(document.getElementById('sectionTitle').textContent).toBe('Visitor Analysis');
        });

        it('updates active sidebar item', () => {
            navigation.switchSection('visitors');

            const activeItem = document.querySelector('.sidebar-item.active');
            expect(activeItem.getAttribute('data-section')).toBe('visitors');
        });
    });

    describe('Sidebar Toggle', () => {
        it('toggles sidebar visibility', () => {
            const sidebar = document.getElementById('sidebar');

            navigation.toggleSidebar();
            expect(sidebar.classList.contains('-translate-x-full')).toBe(false);

            navigation.toggleSidebar();
            expect(sidebar.classList.contains('-translate-x-full')).toBe(true);
        });
    });

    describe('Mobile vs Desktop Behavior', () => {
        it('closes sidebar on mobile when section is switched', () => {
            Object.defineProperty(window, 'innerWidth', { value: 500, writable: true });

            const sidebar = document.getElementById('sidebar');
            sidebar.classList.remove('-translate-x-full'); // Start open

            navigation.switchSection('visitors');

            expect(sidebar.classList.contains('-translate-x-full')).toBe(true);
        });

        it('keeps sidebar open on desktop when section is switched', () => {
            Object.defineProperty(window, 'innerWidth', { value: 1200, writable: true });

            const sidebar = document.getElementById('sidebar');
            sidebar.classList.remove('-translate-x-full'); // Start open

            navigation.switchSection('visitors');

            expect(sidebar.classList.contains('-translate-x-full')).toBe(false);
        });
    });
});
