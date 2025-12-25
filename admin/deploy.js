/**
 * Admin Deploy Module
 * Triggers Vercel rebuild via deploy hook
 */

import supabaseConfig from '../js/supabase-config.js';
import { TIMING } from './constants.js';

// Deploy states
const STATES = {
    IDLE: 'idle',
    PUBLISHING: 'publishing',
    SUCCESS: 'success',
    ERROR: 'error'
};

// Button text
const BUTTON_TEXT = {
    IDLE: 'Publish',
    PUBLISHING: 'Publishing...',
    SUCCESS: 'Published!',
    ERROR: 'Failed'
};

let publishBtn = null;
let currentState = STATES.IDLE;
let initialized = false; // Guard against re-initialization

/**
 * Initialize deploy module
 */
export function initDeploy() {
    publishBtn = document.getElementById('publish-btn');
    if (!publishBtn) return;

    // Only set up event listener once to prevent memory leaks
    if (initialized) return;

    publishBtn.addEventListener('click', handlePublish);
    initialized = true;
}

/**
 * Handle publish button click
 */
async function handlePublish() {
    if (currentState === STATES.PUBLISHING) return;

    setState(STATES.PUBLISHING);

    try {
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

        setState(STATES.SUCCESS);

        // Reset to idle after delay
        setTimeout(() => setState(STATES.IDLE), TIMING.DEPLOY_RESET_DELAY_MS);

    } catch (error) {
        console.error('Deploy error:', error);
        setState(STATES.ERROR);

        // Reset to idle after delay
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

    // Update button text
    publishBtn.textContent = BUTTON_TEXT[state.toUpperCase()] || BUTTON_TEXT.IDLE;

    // Update button classes
    publishBtn.classList.remove('publishing', 'success', 'error');
    if (state !== STATES.IDLE) {
        publishBtn.classList.add(state);
    }

    // Disable during publishing
    publishBtn.disabled = state === STATES.PUBLISHING;
}
