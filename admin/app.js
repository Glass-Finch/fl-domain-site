/**
 * Admin Dashboard App
 * Tab navigation, config editing, and live preview
 */

import supabaseConfig from '../js/supabase-config.js';
import { initContacts } from './contacts.js';
import { initConfigEditor, getConfig, triggerSave, undoChanges } from './config-editor.js';
import { initArrayEditor } from './array-editor.js';
import { initPreview, reloadPreview } from './preview.js';
import { initDeploy, clearTrackedChanges } from './deploy.js';
import { initAnalytics } from './analytics.js';
import { BUTTON_STATES } from './constants.js';

let supabase = null;

/**
 * Initialize app after authentication
 */
async function initApp() {
    supabase = await supabaseConfig.getClient();
    initTabs();
    initPreview();
    initDeploy();
    initHeaderButtons();
    await initContacts(supabase);
    await initConfigEditor(supabase);
    initArrayEditor(getConfig(), triggerSave);
    await initAnalytics(supabase);
}

/**
 * Set up tab navigation
 */
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;

            // Update button states (visual + ARIA)
            tabBtns.forEach(b => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');

            // Update panel visibility
            tabPanels.forEach(panel => {
                panel.classList.toggle('hidden', panel.id !== `tab-${tabId}`);
                panel.classList.toggle('active', panel.id === `tab-${tabId}`);
            });

            // Update header button visibility based on active tab
            updateHeaderButtons(tabId);
        });
    });
}

/**
 * Initialize header button visibility and click handlers
 */
function initHeaderButtons() {
    // Set initial state based on active tab
    const activeTab = document.querySelector('.tab-btn.active');
    if (activeTab) {
        updateHeaderButtons(activeTab.dataset.tab);
    }

    // Undo button - clears draft, reloads from Supabase
    const undoBtn = document.getElementById('undo-btn');
    undoBtn?.addEventListener('click', async () => {
        await undoChanges();
        clearTrackedChanges();
        reloadPreview();
    });
}

/**
 * Update header button visibility based on active tab
 * - Mail tab: No buttons (just viewing/replying)
 * - Edit tab: Undo, Preview, Publish all active
 * - Search tab: Preview, Publish active
 * - Analytics tab: No buttons (read-only)
 */
function updateHeaderButtons(tabId) {
    const undoBtn = document.getElementById('undo-btn');
    const previewBtn = document.getElementById('preview-btn');
    const publishBtn = document.getElementById('publish-btn');

    const state = BUTTON_STATES[tabId] || BUTTON_STATES.edit;

    // Apply visibility using CSS classes (not inline styles)
    setButtonState(undoBtn, state.undo);
    setButtonState(previewBtn, state.preview);
    setButtonState(publishBtn, state.publish);
}

/**
 * Set button enabled/disabled state using CSS classes
 */
function setButtonState(btn, enabled) {
    if (!btn) {return;}
    btn.disabled = !enabled;
    btn.classList.toggle('btn-disabled', !enabled);
}

// Initialize on auth event
window.addEventListener('admin:authenticated', initApp);

// Export for testing
export { initTabs, updateHeaderButtons };
