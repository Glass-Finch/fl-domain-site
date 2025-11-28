/**
 * Escape Fund UI Module
 * Manages the escape fund banner UI in the stats dashboard
 */

import { state } from './utils.js';
import { getEscapeFund, replaceTemplateVariables } from '../../js/escape-fund.js';

// Default device specs - same as conditional-iframe.js and device-override.js
// These use real iOS version and screen size for device matching
const DEFAULT_DEVICE_SPECS = {
    frank: { iosVersion: '18_3_2', screen: '375x667' },  // Frank's iPhone SE/8/7
    cat: { iosVersion: '18_7_1', screen: '414x896' }     // Cat's iPhone XR/11
};

/**
 * Load escape fund data and populate UI
 */
export async function loadEscapeFundUI() {
    try {
        const fund = await getEscapeFund();

        // Update displays
        const totalDisplay = document.getElementById('escapeFundTotal');
        const catDisplay = document.getElementById('escapeFundCat');

        if (totalDisplay) {
            totalDisplay.textContent = `$${fund.total_amount.toLocaleString()}`;
        }
        if (catDisplay) {
            catDisplay.textContent = `$${fund.cat_contribution.toLocaleString()}`;
        }

        // Load current banner template
        await loadEscapeFundBanner();

    } catch (error) {
        console.error('Error loading escape fund UI:', error);
    }
}

/**
 * Load escape fund banner template
 */
async function loadEscapeFundBanner() {
    try {
        // Get the escape fund quote/notification from database
        const { data, error } = await state.supabase
            .from('quotes')
            .select('*')
            .eq('type', 'notification')
            .or('text.ilike.%{{total_amount}}%,text.ilike.%{{cat_contribution}}%')
            .limit(1)
            .single();

        const textarea = document.getElementById('escapeFundBannerText');
        if (textarea && data) {
            textarea.value = data.text;
            updateBannerPreview();
        }
    } catch (error) {
        console.error('Error loading escape fund banner:', error);
    }
}

/**
 * Update banner preview with current values
 */
async function updateBannerPreview() {
    const textarea = document.getElementById('escapeFundBannerText');
    const preview = document.getElementById('escapeFundBannerPreview');

    if (!textarea || !preview) return;

    const fund = await getEscapeFund();
    const previewText = replaceTemplateVariables(textarea.value, fund);
    preview.textContent = `Preview: ${previewText}`;
}

/**
 * Update total escape fund amount
 */
export async function updateEscapeFundTotal() {
    const input = document.getElementById('escapeFundTotalInput');
    const status = document.getElementById('escapeFundStatus');

    if (!input || !input.value) {
        showStatus('Please enter an amount', 'error');
        return;
    }

    const newAmount = parseInt(input.value);

    try {
        const { error } = await state.supabase
            .from('escape_fund')
            .update({
                total_amount: newAmount,
                last_updated: new Date().toISOString()
            })
            .eq('id', (await getFirstEscapeFundId()));

        if (error) {
            showStatus('Error updating total: ' + error.message, 'error');
        } else {
            showStatus('Total amount updated successfully', 'success');
            input.value = '';
            await loadEscapeFundUI();
        }
    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Update Cat's contribution amount
 */
export async function updateEscapeFundCat() {
    const input = document.getElementById('escapeFundCatInput');
    const status = document.getElementById('escapeFundStatus');

    if (!input || !input.value) {
        showStatus('Please enter an amount', 'error');
        return;
    }

    const newAmount = parseInt(input.value);

    try {
        const { error } = await state.supabase
            .from('escape_fund')
            .update({
                cat_contribution: newAmount,
                last_updated: new Date().toISOString()
            })
            .eq('id', (await getFirstEscapeFundId()));

        if (error) {
            showStatus('Error updating contribution: ' + error.message, 'error');
        } else {
            showStatus('Cat contribution updated successfully', 'success');
            input.value = '';
            await loadEscapeFundUI();
        }
    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Save escape fund banner template
 */
export async function saveEscapeFundBanner() {
    const textarea = document.getElementById('escapeFundBannerText');

    if (!textarea || !textarea.value.trim()) {
        showStatus('Please enter banner text', 'error');
        return;
    }

    try {
        // Check if escape fund banner already exists
        const { data: existing } = await state.supabase
            .from('quotes')
            .select('id')
            .eq('type', 'notification')
            .or('text.ilike.%{{total_amount}}%,text.ilike.%{{cat_contribution}}%')
            .limit(1)
            .single();

        if (existing) {
            // Update existing
            const { error } = await state.supabase
                .from('quotes')
                .update({
                    text: textarea.value.trim(),
                    updated_at: new Date().toISOString()
                })
                .eq('id', existing.id);

            if (error) {
                showStatus('Error updating banner: ' + error.message, 'error');
            } else {
                showStatus('Banner template saved successfully', 'success');
                await updateBannerPreview();
            }
        } else {
            // Create new
            const { error } = await state.supabase
                .from('quotes')
                .insert({
                    text: textarea.value.trim(),
                    type: 'notification',
                    active: true
                });

            if (error) {
                showStatus('Error creating banner: ' + error.message, 'error');
            } else {
                showStatus('Banner template created successfully', 'success');
                await updateBannerPreview();
            }
        }
    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Test as a specific persona by impersonating their device characteristics
 * Loads device specs from database and stores in sessionStorage for override
 * @param {string} persona - 'frank' or 'cat'
 */
async function testAsPersona(persona) {
    console.log('🧪 testAsPersona called:', persona);

    try {
        // Load device specs from database
        const { data, error } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (error) {
            console.error('❌ Error loading settings:', error);
            showStatus('Error loading settings: ' + error.message, 'error');
            return;
        }

        const deviceKey = `${persona}_devices`;
        let deviceSpecs = data?.setting_value?.[deviceKey]?.[0];

        // Fall back to hardcoded defaults if not in database
        if (!deviceSpecs) {
            deviceSpecs = DEFAULT_DEVICE_SPECS[persona];
            console.log(`📦 Using default device specs for ${persona}:`, deviceSpecs);
        }

        if (!deviceSpecs) {
            console.error(`❌ No ${persona} device configured`);
            showStatus(`No ${persona} device configured`, 'error');
            return;
        }

        console.log(`🧪 Loaded ${persona} device specs:`, deviceSpecs);

        // Store in sessionStorage using the same key as device-override.js
        sessionStorage.setItem('device_override', JSON.stringify({
            iosVersion: deviceSpecs.iosVersion,
            screen: deviceSpecs.screen
        }));

        const personaName = persona.charAt(0).toUpperCase() + persona.slice(1);
        showStatus(`Test mode: Using ${personaName}'s device (${deviceSpecs.iosVersion}, ${deviceSpecs.screen}). Opening franklisk.com...`, 'success');

        // Open test page in new tab
        window.open('https://franklisk.com', '_blank');

    } catch (error) {
        console.error('❌ Exception:', error);
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Clear test mode override
 */
function clearTestMode() {
    console.log('🧪 clearTestMode called');

    // Remove the sessionStorage override
    sessionStorage.removeItem('device_override');

    console.log('✅ Test mode cleared');
    showStatus('Test mode cleared. Device detection will use real browser values.', 'success');
}

/**
 * Test as Cat - impersonate Cat's device characteristics
 */
export function testAsCat() {
    console.log('🧪 testAsCat button clicked');
    testAsPersona('cat');
}

/**
 * Test as Frank - impersonate Frank's device characteristics
 */
export function testAsFrank() {
    console.log('🧪 testAsFrank button clicked');
    testAsPersona('frank');
}

/**
 * Test as Other - clear any device override, use real browser values
 */
export function testAsOther() {
    console.log('🧪 testAsOther button clicked');
    clearTestMode();
    // Open franklisk.com without any override
    window.open('https://franklisk.com', '_blank');
}

/**
 * Helper: Get first escape fund ID
 */
async function getFirstEscapeFundId() {
    const { data } = await state.supabase
        .from('escape_fund')
        .select('id')
        .limit(1)
        .single();
    return data?.id;
}

/**
 * Show status message - logs to console and displays in both testModeStatus and escapeFundStatus
 */
function showStatus(message, type = 'success') {
    // Always log to console
    console.log(`📢 Status (${type}):`, message);

    const statusClass = type === 'error'
        ? 'p-3 rounded-lg text-sm bg-red-900 bg-opacity-20 text-red-400 border border-red-500'
        : 'p-3 rounded-lg text-sm bg-green-900 bg-opacity-20 text-green-400 border border-green-500';

    // Show in testModeStatus (near test buttons in Overview section) if it exists
    const testStatus = document.getElementById('testModeStatus');
    if (testStatus) {
        testStatus.textContent = message;
        testStatus.className = statusClass;
        testStatus.classList.remove('hidden');
        setTimeout(() => testStatus.classList.add('hidden'), 5000);
    }

    // Also show in escapeFundStatus (in Banner Edits section) if it exists
    const escapeFundStatus = document.getElementById('escapeFundStatus');
    if (escapeFundStatus) {
        escapeFundStatus.textContent = message;
        escapeFundStatus.className = statusClass;
        escapeFundStatus.classList.remove('hidden');
        setTimeout(() => escapeFundStatus.classList.add('hidden'), 5000);
    }
}

// Auto-update preview when typing
document.addEventListener('DOMContentLoaded', () => {
    const textarea = document.getElementById('escapeFundBannerText');
    if (textarea) {
        textarea.addEventListener('input', updateBannerPreview);
    }
});

// Export functions globally for onclick handlers
if (typeof window !== 'undefined') {
    window.loadEscapeFundUI = loadEscapeFundUI;
    window.updateEscapeFundTotal = updateEscapeFundTotal;
    window.updateEscapeFundCat = updateEscapeFundCat;
    window.saveEscapeFundBanner = saveEscapeFundBanner;
    window.testAsCat = testAsCat;
    window.testAsFrank = testAsFrank;
    window.testAsOther = testAsOther;
    window.clearTestMode = clearTestMode;
}
