// Authentication Module
// Handles login, logout, and session management

import { state, showError, initializeSupabase } from './utils.js';
import { StorageUtils } from '../../shared/utils.js';
import DASHBOARD_CONFIG from '../config.js';

export function setupAuth() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleLogin();
        });
    }

    // Check if already logged in
    if (StorageUtils.getItem('analyticsLoggedIn', false)) {
        showDashboard();
    }

    // Setup logout function globally
    window.logout = logout;
}

function handleLogin() {
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    // Use module import or fallback to window.DASHBOARD_CONFIG
    const config = DASHBOARD_CONFIG || window.DASHBOARD_CONFIG;

    console.log('Login attempt - config available:', !!config);
    console.log('DASHBOARD_CONFIG:', DASHBOARD_CONFIG);
    console.log('window.DASHBOARD_CONFIG:', window.DASHBOARD_CONFIG);

    if (!config) {
        showError('Configuration error. Please refresh the page.');
        return;
    }

    console.log('Checking credentials:', username, 'against', config.credentials.username);

    if (username === config.credentials.username &&
        password === config.credentials.password) {
        console.log('Login successful');
        StorageUtils.setItem('analyticsLoggedIn', true);
        showDashboard();
    } else {
        console.log('Login failed - invalid credentials');
        showError('Invalid credentials. Please try again.');
    }
}

export function logout() {
    StorageUtils.removeItem('analyticsLoggedIn');
    if (state.refreshInterval) clearInterval(state.refreshInterval);
    document.getElementById('loginContainer').classList.remove('hidden');
    document.getElementById('dashboard').classList.add('hidden');
}

export function showDashboard() {
    document.getElementById('loginContainer').classList.add('hidden');
    document.getElementById('dashboard').classList.remove('hidden');

    const config = DASHBOARD_CONFIG || window.DASHBOARD_CONFIG;

    // Import and initialize dashboard data loading
    import('./analytics.js').then(module => {
        module.loadAnalyticsData();
        if (config && config.settings) {
            state.refreshInterval = setInterval(module.loadAnalyticsData, config.settings.autoRefreshInterval);
        }
    });
}