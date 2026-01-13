/**
 * Admin Preview Module
 * Handles live preview iframe with PostMessage communication
 * Supports device presets and auto-fit scaling
 */

import { TIMING } from './constants.js';

let previewIframe = null;
let previewContainer = null;
let previewFrame = null;
let previewBody = null;
let previewDebounceTimeout = null;
let initialized = false;
const PREVIEW_DEBOUNCE_MS = TIMING.PREVIEW_DEBOUNCE_MS;

// Current preview state
let currentWidth = 375;
let currentHeight = 667;
let autoFit = true;

/**
 * Initialize preview module
 */
export function initPreview() {
    previewIframe = document.getElementById('preview-iframe');
    previewContainer = document.getElementById('device-preview-container');
    previewFrame = document.getElementById('preview-frame');
    previewBody = document.querySelector('.preview-body');

    // Only set up event listeners once to prevent memory leaks
    if (initialized) return;

    // Preview button (header)
    document.getElementById('preview-btn')?.addEventListener('click', togglePreview);

    // Close button
    document.getElementById('close-preview')?.addEventListener('click', closePreview);

    // FAB Publish button - triggers the main publish button
    document.getElementById('preview-publish-btn')?.addEventListener('click', () => {
        document.getElementById('publish-btn')?.click();
    });

    // Device preset buttons
    document.querySelectorAll('.preview-device-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            // Update active state
            document.querySelectorAll('.preview-device-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Update size
            currentWidth = parseInt(btn.dataset.w, 10);
            currentHeight = parseInt(btn.dataset.h, 10);
            updatePreviewSize();
        });
    });

    // Auto-fit toggle
    const autoFitCheckbox = document.getElementById('preview-autofit');
    if (autoFitCheckbox) {
        autoFitCheckbox.addEventListener('change', () => {
            autoFit = autoFitCheckbox.checked;
            updatePreviewSize();
        });
    }

    // Window resize (only matters when auto-fit is on)
    window.addEventListener('resize', () => {
        if (autoFit && !previewContainer?.classList.contains('hidden')) {
            updatePreviewSize();
        }
    });

    initialized = true;
}

/**
 * Update preview frame size based on current settings
 */
function updatePreviewSize() {
    if (!previewFrame || !previewBody) return;

    // Set the frame to the device size
    previewFrame.style.width = `${currentWidth}px`;
    previewFrame.style.height = `${currentHeight}px`;

    if (autoFit) {
        // Calculate scale to fit in viewport
        const bodyRect = previewBody.getBoundingClientRect();
        const availableWidth = bodyRect.width - 32; // padding
        const availableHeight = bodyRect.height - 32;

        const scaleX = availableWidth / currentWidth;
        const scaleY = availableHeight / currentHeight;
        const scale = Math.min(scaleX, scaleY, 1); // Don't scale up, only down

        previewFrame.style.transform = `scale(${scale})`;
        previewFrame.style.transformOrigin = 'center center';
        previewBody.style.overflow = 'hidden';
    } else {
        // Show at actual size, allow scrolling
        previewFrame.style.transform = 'none';
        previewBody.style.overflow = 'auto';
    }
}

/**
 * Toggle preview overlay visibility
 */
export function togglePreview() {
    previewContainer?.classList.toggle('hidden');

    // Calculate size when showing
    if (!previewContainer?.classList.contains('hidden')) {
        // Small delay to allow DOM to update
        requestAnimationFrame(() => updatePreviewSize());
    }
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
