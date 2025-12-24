/**
 * Admin Dashboard App - Phase 1
 * Tab navigation only. Content coming in future phases.
 */

import supabaseConfig from '../js/supabase-config.js';

let supabase = null;

/**
 * Initialize app after authentication
 */
async function initApp() {
    supabase = await supabaseConfig.getClient();
    initTabs();
    initHeaderButtons();
    showPlaceholders();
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

/**
 * Show placeholder content in tabs
 */
function showPlaceholders() {
    // Contact tab - show coming soon
    const contactList = document.getElementById('contact-list');
    if (contactList) {
        contactList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">&#x1F4EC;</div>
                <p>Contact viewer coming soon</p>
            </div>
        `;
    }
}

// Initialize on auth event
window.addEventListener('admin:authenticated', initApp);
