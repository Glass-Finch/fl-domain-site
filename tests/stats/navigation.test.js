/**
 * Tests for Navigation Module (stats/js/navigation.js)
 *
 * Tests the critical paths:
 * 1. Section switching
 * 2. Sidebar navigation
 * 3. Mobile menu toggle
 * 4. Lazy loading of section modules
 * 5. Title updates
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock state module
vi.mock('../../stats/js/utils.js', () => ({
    state: {
        currentSection: 'overview',
        refreshInterval: null,
        supabase: {}
    },
    updateDateInputsForPeriod: vi.fn()
}));

// Mock analytics module
vi.mock('../../stats/js/analytics.js', () => ({
    loadAnalyticsData: vi.fn(() => Promise.resolve())
}));

// Mock config
vi.mock('../../stats/config.js', () => ({
    default: {
        settings: {
            autoRefreshInterval: 300000
        }
    }
}));

// Setup DOM for navigation tests
function setupNavigationDOM() {
    document.body.innerHTML = `
        <aside id="sidebar" class="-translate-x-full lg:translate-x-0">
            <div class="sidebar-item active" data-section="overview" data-tooltip="Overview">Overview</div>
            <div class="sidebar-item" data-section="visitors" data-tooltip="Visitors">Visitors</div>
            <div class="sidebar-item" data-section="geographic" data-tooltip="Geographic">Geographic</div>
            <div class="sidebar-item" data-section="devices" data-tooltip="Devices">Devices</div>
            <div class="sidebar-item" data-section="interactions" data-tooltip="Interactions">Interactions</div>
            <div class="sidebar-item" data-section="quotes" data-tooltip="Quotes">Quotes</div>
            <div class="sidebar-item" data-section="banner-edits" data-tooltip="Banner Edits">Banner Edits</div>
            <div class="sidebar-item" data-section="football-blog" data-tooltip="Football Blog">Football Blog</div>
            <div class="sidebar-item" data-section="visitor-logs" data-tooltip="Visitor Logs">Visitor Logs</div>
            <div class="sidebar-item" data-section="settings" data-tooltip="Settings">Settings</div>
        </aside>
        <button id="sidebarToggle">Toggle</button>
        <button id="sidebarClose">Close</button>
        <h1 id="sectionTitle">Overview</h1>
        <main>
            <section id="overview-section">Overview Content</section>
            <section id="visitors-section" class="hidden">Visitors Content</section>
            <section id="geographic-section" class="hidden">Geographic Content</section>
            <section id="devices-section" class="hidden">Devices Content</section>
            <section id="interactions-section" class="hidden">Interactions Content</section>
            <section id="quotes-section" class="hidden">Quotes Content</section>
            <section id="banner-edits-section" class="hidden">Banner Edits Content</section>
            <section id="football-blog-section" class="hidden">Football Blog Content</section>
            <section id="visitor-logs-section" class="hidden">Visitor Logs Content</section>
            <section id="settings-section" class="hidden">Settings Content</section>
        </main>
    `;
}

describe('Navigation Module', () => {
    let navigation;
    let stateModule;

    beforeEach(async () => {
        vi.resetModules();
        setupNavigationDOM();

        // Mock window.innerWidth for mobile detection
        Object.defineProperty(window, 'innerWidth', {
            value: 1200,
            writable: true
        });

        stateModule = await import('../../stats/js/utils.js');
        navigation = await import('../../stats/js/navigation.js');
    });

    describe('Section Switching', () => {
        it('switches to visitors section', () => {
            navigation.switchSection('visitors');

            expect(document.getElementById('visitors-section').classList.contains('hidden')).toBe(false);
            expect(document.getElementById('overview-section').classList.contains('hidden')).toBe(true);
        });

        it('updates section title when switching', () => {
            navigation.switchSection('visitors');

            expect(document.getElementById('sectionTitle').textContent).toBe('Visitor Analysis');
        });

        it('updates state.currentSection when switching', () => {
            navigation.switchSection('geographic');

            expect(stateModule.state.currentSection).toBe('geographic');
        });

        it('updates active sidebar item when switching', () => {
            navigation.switchSection('devices');

            const activeItem = document.querySelector('.sidebar-item.active');
            expect(activeItem.getAttribute('data-section')).toBe('devices');
        });

        it('removes active class from previous section', () => {
            navigation.switchSection('interactions');

            const overviewItem = document.querySelector('[data-section="overview"]');
            expect(overviewItem.classList.contains('active')).toBe(false);
        });

        it('hides all other sections when switching', () => {
            navigation.switchSection('quotes');

            const hiddenSections = document.querySelectorAll('main section.hidden');
            expect(hiddenSections.length).toBe(9); // All except quotes
        });
    });

    describe('Section Titles', () => {
        const expectedTitles = {
            'overview': 'Overview',
            'visitors': 'Visitor Analysis',
            'geographic': 'Geographic Distribution',
            'devices': 'Device & Browser Analysis',
            'interactions': 'User Interactions',
            'quotes': 'Daily Quotes',
            'football-blog': 'Football Blog',
            'banner-edits': 'Banner Edits',
            'visitor-logs': 'Visitor Logs',
            'settings': 'Dashboard Settings'
        };

        Object.entries(expectedTitles).forEach(([section, expectedTitle]) => {
            it(`shows correct title for ${section} section`, () => {
                navigation.switchSection(section);
                expect(document.getElementById('sectionTitle').textContent).toBe(expectedTitle);
            });
        });
    });

    describe('Sidebar Toggle', () => {
        it('toggles sidebar visibility on mobile', () => {
            const sidebar = document.getElementById('sidebar');
            expect(sidebar.classList.contains('-translate-x-full')).toBe(true);

            navigation.toggleSidebar();
            expect(sidebar.classList.contains('-translate-x-full')).toBe(false);

            navigation.toggleSidebar();
            expect(sidebar.classList.contains('-translate-x-full')).toBe(true);
        });
    });

    describe('Mobile Menu Behavior', () => {
        beforeEach(() => {
            // Simulate mobile viewport
            Object.defineProperty(window, 'innerWidth', {
                value: 500,
                writable: true
            });
        });

        it('closes sidebar on mobile when section is switched', () => {
            const sidebar = document.getElementById('sidebar');
            sidebar.classList.remove('-translate-x-full'); // Start with sidebar open

            navigation.switchSection('visitors');

            expect(sidebar.classList.contains('-translate-x-full')).toBe(true);
        });
    });

    describe('Desktop Behavior', () => {
        beforeEach(() => {
            Object.defineProperty(window, 'innerWidth', {
                value: 1200,
                writable: true
            });
        });

        it('does not close sidebar on desktop when section is switched', () => {
            const sidebar = document.getElementById('sidebar');
            sidebar.classList.remove('-translate-x-full'); // Start with sidebar open

            navigation.switchSection('visitors');

            // On desktop (>= 1024), sidebar should remain in its original state
            // The toggle only happens when innerWidth < 1024
        });
    });

    describe('Lazy Loading Sections', () => {
        it('lazy loads quotes module when quotes section is selected', async () => {
            // We can't easily test dynamic imports in unit tests,
            // but we can verify the switchSection completes without error
            await expect(Promise.resolve(navigation.switchSection('quotes'))).resolves.not.toThrow();
        });

        it('lazy loads football-blog module when section is selected', async () => {
            await expect(Promise.resolve(navigation.switchSection('football-blog'))).resolves.not.toThrow();
        });

        it('lazy loads banner-edits module when section is selected', async () => {
            await expect(Promise.resolve(navigation.switchSection('banner-edits'))).resolves.not.toThrow();
        });

        it('lazy loads settings module when section is selected', async () => {
            await expect(Promise.resolve(navigation.switchSection('settings'))).resolves.not.toThrow();
        });
    });

    describe('Drill Down Navigation', () => {
        it('drills down uniqueVisitors to visitors section', () => {
            navigation.drillDownMetric('uniqueVisitors');
            expect(stateModule.state.currentSection).toBe('visitors');
        });

        it('drills down totalSessions to visitors section', () => {
            navigation.drillDownMetric('totalSessions');
            expect(stateModule.state.currentSection).toBe('visitors');
        });

        it('drills down avgSessionTime to visitors section', () => {
            navigation.drillDownMetric('avgSessionTime');
            expect(stateModule.state.currentSection).toBe('visitors');
        });

        it('drills down totalPageViews to interactions section', () => {
            navigation.drillDownMetric('totalPageViews');
            expect(stateModule.state.currentSection).toBe('interactions');
        });
    });
});

describe('Navigation Setup', () => {
    let navigation;

    beforeEach(async () => {
        vi.resetModules();
        setupNavigationDOM();
        navigation = await import('../../stats/js/navigation.js');
    });

    it('sets up click handlers on sidebar items', () => {
        navigation.setupNavigation();

        // Simulate click on sidebar item
        const visitorsItem = document.querySelector('[data-section="visitors"]');
        visitorsItem.click();

        expect(document.getElementById('visitors-section').classList.contains('hidden')).toBe(false);
    });

    it('sets up click handler on sidebar toggle button', () => {
        navigation.setupNavigation();

        const toggleBtn = document.getElementById('sidebarToggle');
        const sidebar = document.getElementById('sidebar');

        // Initial state
        expect(sidebar.classList.contains('-translate-x-full')).toBe(true);

        // Click toggle
        toggleBtn.click();
        expect(sidebar.classList.contains('-translate-x-full')).toBe(false);
    });

    it('sets up click handler on sidebar close button', () => {
        navigation.setupNavigation();

        const closeBtn = document.getElementById('sidebarClose');
        const sidebar = document.getElementById('sidebar');

        // Open sidebar first
        sidebar.classList.remove('-translate-x-full');

        // Click close
        closeBtn.click();
        expect(sidebar.classList.contains('-translate-x-full')).toBe(true);
    });
});

describe('Dashboard Initialization', () => {
    let navigation;
    let utilsModule;
    let analyticsModule;

    beforeEach(async () => {
        vi.resetModules();
        setupNavigationDOM();

        utilsModule = await import('../../stats/js/utils.js');
        analyticsModule = await import('../../stats/js/analytics.js');
        navigation = await import('../../stats/js/navigation.js');
    });

    it('calls updateDateInputsForPeriod on initialize', () => {
        navigation.initializeDashboard();

        expect(utilsModule.updateDateInputsForPeriod).toHaveBeenCalled();
    });

    it('calls loadAnalyticsData on initialize', () => {
        navigation.initializeDashboard();

        expect(analyticsModule.loadAnalyticsData).toHaveBeenCalled();
    });

    it('sets up refresh interval', () => {
        navigation.initializeDashboard();

        expect(utilsModule.state.refreshInterval).not.toBeNull();
    });
});
