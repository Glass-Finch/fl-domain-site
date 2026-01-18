/**
 * Admin Config Editor Module
 * Handles simple text field editing with localStorage draft
 *
 * Architecture:
 * - Edits save to localStorage only (draft)
 * - Publish commits draft to Supabase + triggers deploy
 * - Undo clears draft, reloads from Supabase
 */

import { updatePreview, updatePreviewDebounced } from './preview.js';
import { trackChange } from './deploy.js';
import { STORAGE_KEYS, TIMING } from './constants.js';
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

// Centralized email config
const NOREPLY_EMAIL = DOMAIN_ROUTING_CONFIG.emails.noreply;

let supabase = null;
let config = null;
let publishedConfig = null; // Last published state from Supabase
let notificationConfig = null;
let notificationSaveTimeout = null; // Debounce notification saves
const DRAFT_KEY = STORAGE_KEYS.CONFIG_BACKUP; // Reuse existing key for compatibility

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
 * Load portfolio_config from Supabase, then apply localStorage draft if exists
 */
async function loadConfig() {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        if (error) throw error;

        // Store the published state
        publishedConfig = JSON.parse(JSON.stringify(data.setting_value));
        config = data.setting_value;

        // Apply localStorage draft if exists
        const draft = getDraft();
        if (draft?.config) {
            config = draft.config;
        }

        populateFields();
    } catch (error) {
        console.error('Failed to load config:', error);

        // Try to use draft if database unavailable
        const draft = getDraft();
        if (draft?.config) {
            config = draft.config;
            populateFields();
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
 * Note: Notification config saves immediately (not part of draft system)
 */
async function loadNotificationConfig() {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_contact_config')
            .single();

        if (error) throw error;
        notificationConfig = data.setting_value;
        populateNotificationFields();
    } catch (error) {
        console.error('Failed to load notification config:', error);
        notificationConfig = { recipients: [], from_name: 'Frank Lisk', from_email: NOREPLY_EMAIL };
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
 * Handle notification email changes - debounced save to Supabase
 * (Notification settings are operational, not part of the draft/publish flow)
 */
function handleNotificationChange(e) {
    const value = e.target.value;
    const emails = value.split(',')
        .map(email => email.trim())
        .filter(email => email.length > 0);

    // Store previous value for rollback
    const previousRecipients = [...(notificationConfig.recipients || [])];
    notificationConfig.recipients = emails;

    // Debounced save
    clearTimeout(notificationSaveTimeout);
    notificationSaveTimeout = setTimeout(async () => {
        try {
            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: notificationConfig })
                .eq('setting_key', 'portfolio_contact_config');

            if (error) throw error;
        } catch (error) {
            console.error('Failed to save notification config:', error);
            // Rollback on failure
            notificationConfig.recipients = previousRecipients;
            e.target.value = previousRecipients.join(', ');
        }
    }, TIMING.SAVE_DELAY_MS);
}

/**
 * Set up input listeners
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
 * Handle visibility toggle change - saves to localStorage draft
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

    // Track change for publish summary
    trackChange(path);

    // Save to localStorage draft
    saveDraft();

    // Notify preview immediately (toggles should update in real-time)
    updatePreview(path, value);
}

// Fields that sync to multiple locations
const SYNC_FIELDS = {
    'about.location': ['footer.location']
};

/**
 * Handle input change - saves to localStorage draft only
 */
function handleInputChange(e) {
    const id = e.target.id;
    const path = FIELD_MAPPINGS[id];
    const value = e.target.value;

    // Update local config
    setNestedValue(config, path, value);

    // Track change for publish summary
    trackChange(path);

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

    // Save to localStorage draft
    saveDraft();

    // Notify preview with debounce (reduces flicker during typing)
    updatePreviewDebounced(path, value);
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
 * Trigger save to localStorage draft (for array-editor)
 */
export function triggerSave() {
    saveDraft();
}

/**
 * Save current config to localStorage draft
 */
function saveDraft() {
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
            config,
            timestamp: Date.now()
        }));
    } catch (e) {
        console.warn('Failed to save draft:', e);
    }
}

/**
 * Get draft from localStorage
 * @returns {Object|null} Draft object with config, timestamp
 */
function getDraft() {
    try {
        const data = localStorage.getItem(DRAFT_KEY);
        return data ? JSON.parse(data) : null;
    } catch (e) {
        console.warn('Failed to read draft:', e);
        return null;
    }
}

/**
 * Clear localStorage draft (called on successful publish or undo)
 */
export function clearDraft() {
    try {
        localStorage.removeItem(DRAFT_KEY);
    } catch (e) {
        console.warn('Failed to clear draft:', e);
    }
}

/**
 * Get current config for publishing to Supabase
 * @returns {Object} Current config object
 */
export function getConfigForPublish() {
    return config;
}

/**
 * Save config to Supabase (called by deploy.js on publish)
 * @returns {Promise<boolean>} Success status
 */
export async function saveConfigToSupabase() {
    try {
        const { error } = await supabase
            .from('app_settings')
            .update({ setting_value: config })
            .eq('setting_key', 'portfolio_config');

        if (error) throw error;

        // Update published state
        publishedConfig = JSON.parse(JSON.stringify(config));

        // Clear draft on successful save
        clearDraft();

        return true;
    } catch (error) {
        console.error('Failed to save config:', error);
        return false;
    }
}

/**
 * Undo all draft changes - reload from last published state
 */
export async function undoChanges() {
    // Clear the draft
    clearDraft();

    // Reload from Supabase
    await loadConfig();
}

/**
 * Check if there are unsaved draft changes
 * @returns {boolean}
 */
export function hasDraftChanges() {
    const draft = getDraft();
    return draft !== null;
}
