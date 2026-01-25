// Authentication Module
// Uses Supabase Auth for secure authentication

import { state, showError } from './utils.js';
import { refreshSupabaseSession } from './services/state-manager.js';
import DASHBOARD_CONFIG from '../config.js';
import supabaseConfig from '../../js/supabase-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../../config/domain-routing-config.js';

// Only these emails can access the dashboard
const ALLOWED_EMAILS = [DOMAIN_ROUTING_CONFIG.emails.dashboard_auth];

export function setupAuth() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            handleLogin();
        });
    }

    // Check for existing Supabase session
    checkSession();

    // Setup logout function globally
    window.logout = logout;
}

async function checkSession() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data: { session } } = await supabase.auth.getSession();

        if (session && ALLOWED_EMAILS.includes(session.user.email)) {
            showDashboard();
        }
    } catch (error) {
        console.error('Session check failed:', error);
        // Fall back to showing login
    }
}

async function handleLogin() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const submitButton = document.querySelector('#loginForm button[type="submit"]');

    // Disable button during auth
    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Signing in...';
    }

    try {
        const supabase = await supabaseConfig.getClient();

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            showError(error.message);
            return;
        }

        // Check allowlist
        if (!ALLOWED_EMAILS.includes(data.user.email)) {
            await supabase.auth.signOut();
            showError('Access denied. Email not authorized.');
            return;
        }

        showDashboard();
    } catch (error) {
        console.error('Login error:', error);
        showError('Login failed. Please try again.');
    } finally {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Access Dashboard';
        }
    }
}

export async function logout() {
    try {
        const supabase = await supabaseConfig.getClient();
        await supabase.auth.signOut();
    } catch (error) {
        console.error('Logout error:', error);
    }

    if (state.refreshInterval) {clearInterval(state.refreshInterval);}
    document.getElementById('loginContainer').classList.remove('hidden');
    document.getElementById('dashboard').classList.add('hidden');
}

export async function showDashboard() {
    document.getElementById('loginContainer').classList.add('hidden');
    document.getElementById('dashboard').classList.remove('hidden');

    const config = DASHBOARD_CONFIG || window.DASHBOARD_CONFIG;

    // CRITICAL: Refresh the Supabase client's session after login
    // This ensures the cached client picks up the new auth token for RLS
    const session = await refreshSupabaseSession();
    if (!session) {
        console.error('No active session - data will be blocked by RLS');
        showError('Session not found. Please log in again.');
        return;
    }
    console.log('Session active for:', session.user.email);

    // Import and initialize dashboard data loading
    import('./analytics.js').then(module => {
        module.loadAnalyticsData();
        if (config && config.settings) {
            state.refreshInterval = setInterval(module.loadAnalyticsData, config.settings.autoRefreshInterval);
        }
    });
}
