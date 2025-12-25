/**
 * Admin Dashboard App
 * Tab navigation, config editing, and live preview
 */

import supabaseConfig from '../js/supabase-config.js';
import { initContacts } from './contacts.js';
import { initConfigEditor, getConfig, triggerSave } from './config-editor.js';
import { initArrayEditor } from './array-editor.js';
import { initPreview } from './preview.js';
import { initDeploy } from './deploy.js';

let supabase = null;

/**
 * Initialize app after authentication
 */
async function initApp() {
    supabase = await supabaseConfig.getClient();
    initTabs();
    initPreview();
    initDeploy();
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
        });
    });
}

// Initialize on auth event
window.addEventListener('admin:authenticated', initApp);

// Export for testing
export { initTabs };
