/**
 * Admin Config Editor Module
 * Handles simple text field editing with auto-save
 */

import { updatePreview, updatePreviewDebounced } from './preview.js';
import { STATUS, STORAGE_KEYS, TIMING } from './constants.js';

let supabase = null;
let config = null;
let notificationConfig = null;
let saveTimeout = null;
let notificationSaveTimeout = null;
const SAVE_DELAY = TIMING.SAVE_DELAY_MS;
const BACKUP_KEY = STORAGE_KEYS.CONFIG_BACKUP;
const NOTIFICATION_CONFIG_KEY = 'portfolio_contact_config';

// Field mappings: HTML ID -> config path
const FIELD_MAPPINGS = {
    // About (basic fields)
    'about-fullName': 'about.fullName',
    'about-title': 'about.title',
    'about-location': 'about.location',
    // Hero
    'hero-name': 'hero.name',
    'hero-headline': 'hero.headline',
    'hero-subtitle': 'hero.subtitle',
    'hero-tagline': 'hero.tagline',
    'hero-cta': 'hero.ctaButton',
    // Footer
    'footer-location': 'footer.location',
    'footer-copyright': 'footer.copyright',
    'footer-copyrightUrl': 'footer.copyrightUrl',
    // SEO
    'seo-title': 'seo.title',
    'seo-description': 'seo.description',
    'seo-keywords': 'seo.keywords',
    'seo-author': 'seo.author',
    'seo-canonical': 'seo.canonicalUrl',
    'og-title': 'seo.og.title',
    'og-description': 'seo.og.description',
    'og-siteName': 'seo.og.siteName',
    'og-type': 'seo.og.type'
};

// Visibility toggle mappings: checkbox ID -> config path
const VISIBILITY_MAPPINGS = {
    'visibility-about': 'visibility.about',
    'visibility-contact': 'visibility.contact',
    'visibility-social': 'visibility.social',
    'visibility-searchEngines': 'visibility.searchEngines'
};

/**
 * Initialize config editor module
 * @param {Object} supabaseClient - Supabase client instance
 */
export async function initConfigEditor(supabaseClient) {
    supabase = supabaseClient;
    await loadConfig();
    await loadNotificationConfig();
    setupInputListeners();
    setupVisibilityListeners();
    setupNotificationListener();
}

/**
 * Load portfolio_config from Supabase
 */
async function loadConfig() {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        if (error) throw error;
        config = data.setting_value;

        // Check for pending backup (offline changes)
        const backup = getBackup();
        if (backup && backup.pendingSave) {
            // Restore pending changes
            config = backup.config;
            showStatus('saving', STATUS.RESTORING);
            // Trigger save to sync with database
            setTimeout(() => saveConfig(), 500);
        }

        populateFields();
    } catch (error) {
        console.error('Failed to load config:', error);

        // Try to use backup if database unavailable
        const backup = getBackup();
        if (backup?.config) {
            config = backup.config;
            populateFields();
            showStatus('error', STATUS.OFFLINE);
        } else {
            showStatus('error', STATUS.FAILED_TO_SAVE);
        }
    }
}

/**
 * Populate form fields with config values
 */
function populateFields() {
    for (const [id, path] of Object.entries(FIELD_MAPPINGS)) {
        const input = document.getElementById(id);
        if (input) {
            input.value = getNestedValue(config, path) || '';
        }
    }

    // Sync footer location from about.location (footer-location is disabled/display-only)
    const footerLocationInput = document.getElementById('footer-location');
    if (footerLocationInput) {
        footerLocationInput.value = getNestedValue(config, 'about.location') || '';
    }

    // Populate visibility toggles (default to true/checked if not set)
    for (const [id, path] of Object.entries(VISIBILITY_MAPPINGS)) {
        const checkbox = document.getElementById(id);
        if (checkbox) {
            const value = getNestedValue(config, path);
            checkbox.checked = value !== false; // Default to true
        }
    }
}

/**
 * Load notification config from Supabase
 */
async function loadNotificationConfig() {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', NOTIFICATION_CONFIG_KEY)
            .single();

        if (error) throw error;
        notificationConfig = data.setting_value;
        populateNotificationFields();
    } catch (error) {
        console.error('Failed to load notification config:', error);
        // Initialize with defaults if not found
        notificationConfig = { recipients: [], from_name: 'Frank Lisk', from_email: 'noreply@franklisk.com' };
    }
}

/**
 * Populate notification email field
 */
function populateNotificationFields() {
    const emailInput = document.getElementById('notification-emails');
    if (emailInput && notificationConfig?.recipients) {
        emailInput.value = notificationConfig.recipients.join(', ');
    }
}

/**
 * Set up listener for notification email changes
 */
function setupNotificationListener() {
    const emailInput = document.getElementById('notification-emails');
    if (emailInput) {
        emailInput.addEventListener('input', handleNotificationChange);
    }
}

/**
 * Handle notification email changes
 */
function handleNotificationChange(e) {
    const value = e.target.value;
    // Parse comma-separated emails
    const emails = value.split(',')
        .map(email => email.trim())
        .filter(email => email.length > 0);

    notificationConfig.recipients = emails;

    // Debounced save
    clearTimeout(notificationSaveTimeout);
    showStatus('saving');
    notificationSaveTimeout = setTimeout(() => saveNotificationConfig(), SAVE_DELAY);
}

/**
 * Save notification config to Supabase
 */
async function saveNotificationConfig() {
    try {
        const { error } = await supabase
            .from('app_settings')
            .update({ setting_value: notificationConfig })
            .eq('setting_key', NOTIFICATION_CONFIG_KEY);

        if (error) throw error;
        showStatus('saved');
    } catch (error) {
        console.error('Failed to save notification config:', error);
        showStatus('error', STATUS.FAILED_TO_SAVE);
    }
}

/**
 * Set up input listeners for auto-save
 */
function setupInputListeners() {
    for (const id of Object.keys(FIELD_MAPPINGS)) {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', handleInputChange);
        }
    }
}

/**
 * Set up visibility toggle listeners
 */
function setupVisibilityListeners() {
    for (const id of Object.keys(VISIBILITY_MAPPINGS)) {
        const checkbox = document.getElementById(id);
        if (checkbox) {
            checkbox.addEventListener('change', handleVisibilityChange);
        }
    }
}

/**
 * Handle visibility toggle change
 */
function handleVisibilityChange(e) {
    const id = e.target.id;
    const path = VISIBILITY_MAPPINGS[id];
    const value = e.target.checked;

    // Ensure visibility object exists
    if (!config.visibility) {
        config.visibility = {};
    }

    // Update local config
    setNestedValue(config, path, value);

    // Backup immediately
    saveBackup(true);

    // Debounced save
    clearTimeout(saveTimeout);
    showStatus('saving');
    saveTimeout = setTimeout(() => saveConfig(), SAVE_DELAY);
}

// Fields that sync to multiple locations
const SYNC_FIELDS = {
    'about.location': ['footer.location']  // about.location syncs to footer.location
};

/**
 * Handle input change - update local config and trigger debounced save
 */
function handleInputChange(e) {
    const id = e.target.id;
    const path = FIELD_MAPPINGS[id];
    const value = e.target.value;

    // Update local config
    setNestedValue(config, path, value);

    // Sync to related fields (e.g., about.location -> footer.location)
    const syncTargets = SYNC_FIELDS[path];
    if (syncTargets) {
        for (const targetPath of syncTargets) {
            setNestedValue(config, targetPath, value);
            updatePreview(targetPath, value);
        }
    }

    // Update disabled footer-location display when about.location changes
    if (path === 'about.location') {
        const footerLocationInput = document.getElementById('footer-location');
        if (footerLocationInput) {
            footerLocationInput.value = value;
        }
    }

    // Backup immediately to localStorage (survives connection loss)
    saveBackup(true);

    // Notify preview with debounce (reduces flicker during typing)
    updatePreviewDebounced(path, value);

    // Debounced save
    clearTimeout(saveTimeout);
    showStatus('saving');
    saveTimeout = setTimeout(() => saveConfig(), SAVE_DELAY);
}

/**
 * Save config to Supabase
 */
async function saveConfig() {
    try {
        const { error } = await supabase
            .from('app_settings')
            .update({ setting_value: config })
            .eq('setting_key', 'portfolio_config');

        if (error) throw error;

        // Clear pending flag on successful save
        saveBackup(false);
        showStatus('saved');
    } catch (error) {
        console.error('Failed to save config:', error);
        // Keep backup with pending flag for retry
        showStatus('error', STATUS.FAILED_TO_SAVE);
    }
}

/**
 * Show status in status bar
 */
function showStatus(state, message) {
    const statusBar = document.getElementById('status-bar');
    const statusText = document.getElementById('status-text');
    if (!statusBar || !statusText) return;

    statusBar.classList.remove('hidden', 'saving', 'saved', 'error');
    statusBar.classList.add(state);

    switch (state) {
        case 'saving':
            statusText.textContent = STATUS.SAVING;
            break;
        case 'saved':
            statusText.textContent = `${STATUS.SAVED} · ${STATUS.PUBLISH_HINT}`;
            setTimeout(() => statusBar.classList.add('hidden'), 4000); // Longer to read hint
            break;
        case 'error':
            statusText.textContent = message || STATUS.ERROR;
            break;
    }
}

/**
 * Get nested value from object using dot notation path
 */
export function getNestedValue(obj, path) {
    return path.split('.').reduce((o, k) => o?.[k], obj);
}

/**
 * Set nested value in object using dot notation path
 */
export function setNestedValue(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const parent = keys.reduce((o, k) => o[k] = o[k] || {}, obj);
    parent[last] = value;
}

/**
 * Get config reference for array-editor
 */
export function getConfig() {
    return config;
}

/**
 * Trigger debounced save (for array-editor)
 */
export function triggerSave() {
    // Backup immediately (for array-editor changes)
    saveBackup(true);

    clearTimeout(saveTimeout);
    showStatus('saving');
    saveTimeout = setTimeout(() => saveConfig(), SAVE_DELAY);
}

/**
 * Save config backup to localStorage
 * @param {boolean} pendingSave - Whether changes are pending database save
 */
function saveBackup(pendingSave) {
    try {
        localStorage.setItem(BACKUP_KEY, JSON.stringify({
            config,
            pendingSave,
            timestamp: Date.now()
        }));
    } catch (e) {
        console.warn('Failed to save backup:', e);
    }
}

/**
 * Get config backup from localStorage
 * @returns {Object|null} Backup object with config, pendingSave, timestamp
 */
function getBackup() {
    try {
        const data = localStorage.getItem(BACKUP_KEY);
        return data ? JSON.parse(data) : null;
    } catch (e) {
        console.warn('Failed to read backup:', e);
        return null;
    }
}
