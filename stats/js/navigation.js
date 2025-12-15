// Navigation Module
// Handles sidebar navigation, section switching, and mobile menu

import { state, updateDateInputsForPeriod } from './utils.js';
import { loadAnalyticsData } from './analytics.js';
import DASHBOARD_CONFIG from '../config.js';

// Track which sections have been initialized (for lazy loading)
const initializedSections = new Set();

export function setupNavigation() {
    // Sidebar navigation
    document.querySelectorAll('.sidebar-item').forEach(item => {
        item.addEventListener('click', function() {
            const section = this.getAttribute('data-section');
            switchSection(section);
        });
    });

    // Mobile menu
    document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);
    document.getElementById('sidebarClose').addEventListener('click', toggleSidebar);
}

export function initializeDashboard() {
    updateDateInputsForPeriod();
    loadAnalyticsData();
    state.refreshInterval = setInterval(loadAnalyticsData, DASHBOARD_CONFIG.settings.autoRefreshInterval);
}

export function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');

    if (sidebar.classList.contains('-translate-x-full')) {
        sidebar.classList.remove('-translate-x-full');
    } else {
        sidebar.classList.add('-translate-x-full');
    }
}

export function switchSection(section) {
    // Update active sidebar item
    document.querySelectorAll('.sidebar-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector(`[data-section="${section}"]`).classList.add('active');

    // Hide all sections
    document.querySelectorAll('main section').forEach(sec => {
        sec.classList.add('hidden');
    });

    // Show selected section
    document.getElementById(`${section}-section`).classList.remove('hidden');

    // Update title
    const titles = {
        overview: 'Overview',
        visitors: 'Visitor Analysis',
        geographic: 'Geographic Distribution',
        devices: 'Device & Browser Analysis',
        interactions: 'User Interactions',
        quotes: 'Daily Quotes',
        'football-blog': 'Football Blog',
        'banner-edits': 'Banner Edits',
        'visitor-logs': 'Visitor Logs',
        settings: 'Dashboard Settings'
    };
    document.getElementById('sectionTitle').textContent = titles[section];

    state.currentSection = section;

    // Load quotes data when switching to quotes section
    if (section === 'quotes') {
        import('./quotes.js').then(module => {
            module.loadQuotesData();
        });
    }

    // Load banner edits data when switching to banner edits section
    if (section === 'banner-edits') {
        import('./banner-edits.js').then(module => {
            module.loadBannerEditsData();
            module.loadBannerEditingToggle();
        });
        import('./escape-fund-ui.js').then(module => {
            module.loadEscapeFundBannerToggle();
        });
    }

    // Load iframe settings when switching to settings section
    if (section === 'settings') {
        import('./iframe-settings.js').then(module => {
            module.loadIframeSettings();
        });
    }

    // Load football blog data when switching to football blog section
    if (section === 'football-blog') {
        import('./football-blog.js').then(module => {
            module.loadFootballBlogData();
        });
    }

    // Lazy-load visitor logs when switching to visitor-logs section (first time only)
    if (section === 'visitor-logs' && !initializedSections.has('visitor-logs')) {
        initializedSections.add('visitor-logs');
        import('./visitor-logs.js').then(module => {
            module.initializeVisitorLogs();
        });
    }

    // Close mobile menu if open
    if (window.innerWidth < 1024) {
        toggleSidebar();
    }
}

export function drillDownMetric(metricType) {
    switch(metricType) {
        case 'uniqueVisitors':
        case 'totalSessions':
            switchSection('visitors');
            break;
        case 'avgSessionTime':
            switchSection('visitors');
            break;
        case 'totalPageViews':
            switchSection('interactions');
            break;
    }
}