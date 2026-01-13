/**
 * Admin Deploy Module
 * Commits localStorage draft to Supabase, then triggers Vercel rebuild
 *
 * Publish flow:
 * 1. Save config to Supabase
 * 2. Trigger Vercel deploy hook
 * 3. Clear localStorage draft
 */

import supabaseConfig from '../js/supabase-config.js';
import { saveConfigToSupabase, clearDraft, getNestedValue, getConfig, getPublishedConfig } from './config-editor.js';
import { TIMING, DEPLOY, FIELD_LABELS } from './constants.js';

// Deploy states
const STATES = {
    IDLE: 'idle',
    PUBLISHING: 'publishing',
    SUCCESS: 'success',
    ERROR: 'error'
};

// Track changes made during session
const changedFields = new Set();

let publishBtn = null;
let publishModal = null;
let publishConfirmBtn = null;
let publishCancelBtn = null;
let changesListEl = null;
let currentState = STATES.IDLE;
let initialized = false;

/**
 * Initialize deploy module
 */
export function initDeploy() {
    publishBtn = document.getElementById('publish-btn');
    publishModal = document.getElementById('publish-modal');
    publishConfirmBtn = document.getElementById('publish-confirm');
    publishCancelBtn = document.getElementById('publish-cancel');
    changesListEl = document.getElementById('publish-changes-list');

    if (!publishBtn) return;
    if (initialized) return;

    publishBtn.addEventListener('click', showConfirmModal);
    publishConfirmBtn?.addEventListener('click', handleConfirmedPublish);
    publishCancelBtn?.addEventListener('click', hideModal);

    // Close modal on overlay click
    publishModal?.addEventListener('click', (e) => {
        if (e.target === publishModal) hideModal();
    });

    initialized = true;
}

/**
 * Track a field change (called from config-editor)
 */
export function trackChange(path) {
    // Group array changes by parent
    const basePath = path.split('.').slice(0, 2).join('.');
    changedFields.add(basePath);
}

/**
 * Clear tracked changes (called on undo)
 */
export function clearTrackedChanges() {
    changedFields.clear();
}

/**
 * Show confirmation modal with changes summary
 */
function showConfirmModal() {
    if (currentState === STATES.PUBLISHING) return;

    // Populate changes list - filter to actual value changes
    if (changesListEl) {
        const config = getConfig();
        const published = getPublishedConfig();

        // Filter to fields where value actually differs from published
        const actualChanges = Array.from(changedFields).filter(path => {
            const current = getNestedValue(config, path);
            const pub = getNestedValue(published, path);
            return JSON.stringify(current) !== JSON.stringify(pub);
        });

        if (actualChanges.length === 0) {
            changesListEl.innerHTML = `<div class="publish-no-changes">${DEPLOY.NO_CHANGES}</div>`;
        } else {
            const changeItems = actualChanges.map(path => {
                const label = FIELD_LABELS[path] || path;
                return `<div class="publish-change-item">${label}</div>`;
            }).join('');
            changesListEl.innerHTML = changeItems;
        }
    }

    publishModal?.classList.remove('hidden');
}

/**
 * Hide confirmation modal
 */
function hideModal() {
    publishModal?.classList.add('hidden');
}

/**
 * Handle confirmed publish
 */
async function handleConfirmedPublish() {
    hideModal();
    await executePublish();
}

/**
 * Execute the actual publish:
 * 1. Save config to Supabase
 * 2. Trigger Vercel deploy hook
 * 3. Clear localStorage draft
 */
async function executePublish() {
    if (currentState === STATES.PUBLISHING) return;

    setState(STATES.PUBLISHING);

    try {
        // Step 1: Save config to Supabase
        const saveSuccess = await saveConfigToSupabase();
        if (!saveSuccess) {
            throw new Error('Failed to save config to database');
        }

        // Step 2: Trigger Vercel deploy hook
        const hookUrl = await getDeployHookUrl();
        if (!hookUrl) {
            throw new Error('Deploy hook not configured');
        }

        const response = await fetch(hookUrl, {
            method: 'POST'
        });

        if (!response.ok) {
            throw new Error(`Deploy failed: ${response.status}`);
        }

        // Step 3: Clear tracked changes (draft already cleared by saveConfigToSupabase)
        changedFields.clear();

        setState(STATES.SUCCESS);
        setTimeout(() => setState(STATES.IDLE), TIMING.DEPLOY_RESET_DELAY_MS);

    } catch (error) {
        console.error('Deploy error:', error);
        setState(STATES.ERROR);
        setTimeout(() => setState(STATES.IDLE), TIMING.DEPLOY_RESET_DELAY_MS);
    }
}

/**
 * Get deploy hook URL from app_settings
 */
async function getDeployHookUrl() {
    try {
        const supabase = await supabaseConfig.getClient();

        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'deploy_hook')
            .single();

        if (error || !data?.setting_value?.url) {
            return null;
        }

        return data.setting_value.url;
    } catch (error) {
        console.error('Failed to get deploy hook:', error);
        return null;
    }
}

/**
 * Set button state
 */
function setState(state) {
    currentState = state;

    if (!publishBtn) return;

    // Update button text using DEPLOY constants
    const buttonTextMap = {
        [STATES.IDLE]: DEPLOY.BUTTON_IDLE,
        [STATES.PUBLISHING]: DEPLOY.BUTTON_PUBLISHING,
        [STATES.SUCCESS]: DEPLOY.BUTTON_SUCCESS,
        [STATES.ERROR]: DEPLOY.BUTTON_ERROR
    };
    publishBtn.textContent = buttonTextMap[state] || DEPLOY.BUTTON_IDLE;

    // Update button classes
    publishBtn.classList.remove('publishing', 'success', 'error');
    if (state !== STATES.IDLE) {
        publishBtn.classList.add(state);
    }

    // Disable during publishing
    publishBtn.disabled = state === STATES.PUBLISHING;
}
