/**
 * Admin Authentication Module
 * Device detection (isFrank) + password fallback
 *
 * Auth flow:
 * 1. Check if device is Frank's (auto-authenticate)
 * 2. If not Frank, show password form
 * 3. Password validated against hash in app_settings
 * 4. Session stored in localStorage (24hr expiry)
 */

import supabaseConfig from '../js/supabase-config.js';
import { isFrank, loadDeviceConfigs } from '../js/conditional-iframe.js';
import { AUTH, STORAGE_KEYS } from './constants.js';

const SESSION_DURATION_MS = AUTH.SESSION_DURATION_MS;

// Auth state
let isAuthenticated = false;

/**
 * Initialize authentication
 * Called on page load
 */
export async function initAuth() {
    const authScreen = document.getElementById('auth-screen');
    const app = document.getElementById('app');
    const statusEl = document.getElementById('auth-status');
    const passwordForm = document.getElementById('password-form');
    const passwordError = document.getElementById('password-error');

    // Load device configs from database
    await loadDeviceConfigs();

    // Check for existing valid session
    if (hasValidSession()) {
        statusEl.textContent = AUTH.MESSAGES.SESSION_VALID;
        await showApp();
        return;
    }

    // Check if this is Frank's device (auto-authenticate)
    if (isFrank()) {
        statusEl.textContent = AUTH.MESSAGES.DEVICE_RECOGNIZED;
        saveSession('device');
        await showApp();
        return;
    }

    // Not Frank's device - show password form
    statusEl.textContent = AUTH.MESSAGES.ENTER_PASSWORD;
    passwordForm.classList.remove('hidden');

    // Handle password submission
    passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        passwordError.classList.add('hidden');

        const password = document.getElementById('password').value;
        const submitBtn = passwordForm.querySelector('button[type="submit"]');

        submitBtn.textContent = AUTH.MESSAGES.CHECKING;
        submitBtn.disabled = true;

        const isValid = await validatePassword(password);

        if (isValid) {
            saveSession('password');
            await showApp();
        } else {
            passwordError.textContent = `${AUTH.MESSAGES.INCORRECT_PASSWORD}. Hint: ${AUTH.PASSWORD_HINT}`;
            passwordError.classList.remove('hidden');
            submitBtn.textContent = AUTH.MESSAGES.SIGN_IN;
            submitBtn.disabled = false;
        }
    });
}

/**
 * Check if there's a valid session in localStorage
 * @returns {boolean}
 */
function hasValidSession() {
    try {
        const session = localStorage.getItem(STORAGE_KEYS.SESSION);
        if (!session) return false;

        const { expires, method } = JSON.parse(session);
        const expiresDate = new Date(expires);

        if (expiresDate < new Date()) {
            // Session expired
            localStorage.removeItem(STORAGE_KEYS.SESSION);
            return false;
        }

        return true;
    } catch {
        return false;
    }
}

/**
 * Save session to localStorage
 * @param {string} method - 'device' or 'password'
 */
function saveSession(method) {
    const session = {
        method,
        created: new Date().toISOString(),
        expires: new Date(Date.now() + SESSION_DURATION_MS).toISOString()
    };
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
    isAuthenticated = true;
}

/**
 * Clear session (logout)
 */
export function clearSession() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    isAuthenticated = false;
    window.location.reload();
}

/**
 * Validate password against hash stored in app_settings
 * @param {string} password - User-entered password
 * @returns {Promise<boolean>}
 */
async function validatePassword(password) {
    try {
        const supabase = await supabaseConfig.getClient();

        // Get password hash from app_settings
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'admin_password')
            .single();

        if (error || !data?.setting_value) {
            console.error('Failed to fetch admin password config');
            return false;
        }

        const config = data.setting_value;

        // Simple password check (plaintext for MVP, case-insensitive)
        // TODO: Upgrade to bcrypt hash comparison via edge function
        if (config.password) {
            return password.toLowerCase() === config.password.toLowerCase();
        }

        // Future: bcrypt hash comparison
        // if (config.hash) {
        //     return await verifyBcryptHash(password, config.hash);
        // }

        return false;
    } catch (error) {
        console.error('Password validation error:', error);
        return false;
    }
}

/**
 * Show the main app (hide auth screen)
 */
async function showApp() {
    const authScreen = document.getElementById('auth-screen');
    const app = document.getElementById('app');

    // Fade transition
    authScreen.style.opacity = '0';
    authScreen.style.transition = 'opacity 0.3s ease';

    setTimeout(() => {
        authScreen.classList.add('hidden');
        app.classList.remove('hidden');
        app.style.opacity = '0';
        app.style.transition = 'opacity 0.3s ease';

        // Trigger fade in
        requestAnimationFrame(() => {
            app.style.opacity = '1';
        });

        // Dispatch custom event for app initialization
        window.dispatchEvent(new CustomEvent('admin:authenticated'));
    }, 300);
}

/**
 * Check if user is authenticated
 * @returns {boolean}
 */
export function isUserAuthenticated() {
    return isAuthenticated || hasValidSession();
}

/**
 * Get current session info
 * @returns {Object|null}
 */
export function getSessionInfo() {
    try {
        const session = localStorage.getItem(STORAGE_KEYS.SESSION);
        if (!session) return null;
        return JSON.parse(session);
    } catch {
        return null;
    }
}

// Initialize auth on module load
initAuth().catch(console.error);

// Export internal functions for testing
export { hasValidSession, saveSession, SESSION_DURATION_MS };
