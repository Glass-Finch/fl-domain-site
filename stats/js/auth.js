// Authentication Module
// Handles login, logout, and session management

import { state, showError, initializeSupabase } from './utils.js';
import DASHBOARD_CONFIG from '../config.js';

console.log('Auth module loaded, DASHBOARD_CONFIG:', DASHBOARD_CONFIG);

export function setupAuth() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        console.log('Setting up login form listener');
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            console.log('Login form submitted');
            handleLogin();
        });
    } else {
        console.error('Login form not found');
    }

    // Check if already logged in
    if (localStorage.getItem('analyticsLoggedIn') === 'true') {
        showDashboard();
    }

    // Setup logout function globally
    window.logout = logout;
}

function handleLogin() {
    console.log('handleLogin called');
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    // Use module import or fallback to window.DASHBOARD_CONFIG
    const config = DASHBOARD_CONFIG || window.DASHBOARD_CONFIG;

    console.log('Attempting login with:', username);
    console.log('Config available:', !!config);
    console.log('DASHBOARD_CONFIG from module:', DASHBOARD_CONFIG);
    console.log('window.DASHBOARD_CONFIG:', window.DASHBOARD_CONFIG);

    if (!config) {
        console.error('DASHBOARD_CONFIG not available!');
        showError('Configuration error. Please refresh the page.');
        return;
    }

    console.log('Expected credentials:', config.credentials.username, config.credentials.password);

    if (username === config.credentials.username &&
        password === config.credentials.password) {
        console.log('Login successful');
        localStorage.setItem('analyticsLoggedIn', 'true');
        showDashboard();
    } else {
        console.log('Login failed - invalid credentials');
        showError('Invalid credentials. Please try again.');
    }
}

export function logout() {
    localStorage.removeItem('analyticsLoggedIn');
    if (state.refreshInterval) clearInterval(state.refreshInterval);
    document.getElementById('loginContainer').classList.remove('hidden');
    document.getElementById('dashboard').classList.add('hidden');
}

export function showDashboard() {
    console.log('Showing dashboard...');
    document.getElementById('loginContainer').classList.add('hidden');
    document.getElementById('dashboard').classList.remove('hidden');

    const config = DASHBOARD_CONFIG || window.DASHBOARD_CONFIG;

    console.log('Loading analytics data...');
    // Import and initialize dashboard data loading
    import('./analytics.js').then(module => {
        module.loadAnalyticsData();
        if (config && config.settings) {
            state.refreshInterval = setInterval(module.loadAnalyticsData, config.settings.autoRefreshInterval);
        }
    });
}