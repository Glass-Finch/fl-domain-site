/**
 * Admin Preview Module
 * Handles live preview iframe with PostMessage communication
 * Mobile-first design for iPhone SE (375x667)
 */

import { TIMING } from './constants.js';

let previewIframe = null;
let previewContainer = null;
let previewDebounceTimeout = null;
let initialized = false; // Guard against re-initialization
const PREVIEW_DEBOUNCE_MS = TIMING.PREVIEW_DEBOUNCE_MS;

/**
 * Initialize preview module
 */
export function initPreview() {
    previewIframe = document.getElementById('preview-iframe');
    previewContainer = document.getElementById('device-preview-container');

    // Only set up event listeners once to prevent memory leaks
    if (initialized) return;

    // Preview button (header)
    document.getElementById('preview-btn')?.addEventListener('click', togglePreview);

    // Close button
    document.getElementById('close-preview')?.addEventListener('click', closePreview);

    // Mode toggle buttons (bottom bar)
    setupModeToggle();

    initialized = true;
}

/**
 * Set up mode toggle bar listeners
 */
function setupModeToggle() {
    const modeButtons = document.querySelectorAll('.mode-toggle-btn');

    modeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const mode = btn.dataset.mode;

            // Update button states
            modeButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Toggle body class for preview mode
            if (mode === 'preview') {
                document.body.classList.add('preview-mode');
                previewContainer?.classList.remove('hidden');
            } else {
                document.body.classList.remove('preview-mode');
                previewContainer?.classList.add('hidden');
            }
        });
    });
}

/**
 * Toggle preview overlay visibility
 */
export function togglePreview() {
    previewContainer?.classList.toggle('hidden');
}

/**
 * Close preview overlay
 */
function closePreview() {
    previewContainer?.classList.add('hidden');
}

/**
 * Send config update to preview iframe (immediate)
 * @param {string} path - Config path (e.g., 'hero.name')
 * @param {*} value - New value
 */
export function updatePreview(path, value) {
    if (!previewIframe?.contentWindow) return;

    previewIframe.contentWindow.postMessage({
        type: 'config-update',
        path,
        value
    }, window.location.origin);
}

/**
 * Send config update to preview iframe (debounced for typing)
 * @param {string} path - Config path (e.g., 'hero.name')
 * @param {*} value - New value
 */
export function updatePreviewDebounced(path, value) {
    clearTimeout(previewDebounceTimeout);
    previewDebounceTimeout = setTimeout(() => {
        updatePreview(path, value);
    }, PREVIEW_DEBOUNCE_MS);
}

/**
 * Reload preview iframe (for complex changes like arrays)
 */
export function reloadPreview() {
    if (!previewIframe) return;
    previewIframe.src = previewIframe.src;
}
