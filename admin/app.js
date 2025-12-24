/**
 * Admin Dashboard App - Phase 1
 * Tab navigation only. Content coming in future phases.
 */

import supabaseConfig from '../js/supabase-config.js';
import { initContacts } from './contacts.js';
import { initConfigEditor, getConfig, triggerSave } from './config-editor.js';
import { initArrayEditor } from './array-editor.js';

let supabase = null;

/**
 * Initialize app after authentication
 */
async function initApp() {
    supabase = await supabaseConfig.getClient();
    initTabs();
    initHeaderButtons();
    await initContacts(supabase);
    await initConfigEditor(supabase);
    initArrayEditor(getConfig(), triggerSave);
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
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            tabPanels.forEach(panel => {
                panel.classList.toggle('hidden', panel.id !== `tab-${tabId}`);
                panel.classList.toggle('active', panel.id === `tab-${tabId}`);
            });
        });
    });
}

/**
 * Set up header buttons
 */
function initHeaderButtons() {
    // Preview button - opens portfolio site
    document.getElementById('preview-btn')?.addEventListener('click', () => {
        window.open('https://franklisk.com', '_blank');
    });

    // Publish button - Phase 5
    document.getElementById('publish-btn')?.addEventListener('click', () => {
        alert('Publishing coming soon');
    });
}

// Initialize on auth event
window.addEventListener('admin:authenticated', initApp);
