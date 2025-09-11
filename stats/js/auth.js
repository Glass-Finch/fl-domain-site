// Authentication Module
// Handles login, logout, and session management

import { state, showError, initializeSupabase } from './utils.js';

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
    
    console.log('Attempting login with:', username);
    console.log('Expected credentials:', DASHBOARD_CONFIG.credentials.username, DASHBOARD_CONFIG.credentials.password);
    
    if (username === DASHBOARD_CONFIG.credentials.username && 
        password === DASHBOARD_CONFIG.credentials.password) {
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
    
    console.log('Loading analytics data...');
    // Import and initialize dashboard data loading
    import('./analytics.js').then(module => {
        module.loadAnalyticsData();
        state.refreshInterval = setInterval(module.loadAnalyticsData, DASHBOARD_CONFIG.settings.autoRefreshInterval);
    });
}