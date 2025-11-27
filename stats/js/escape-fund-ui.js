/**
 * Escape Fund UI Module
 * Manages the escape fund banner UI in the stats dashboard
 */

import { state } from './utils.js';
import { getEscapeFund, replaceTemplateVariables } from '../../js/escape-fund.js';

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
 * Get current device info for testing
 * Parses iOS version from user agent and gets screen resolution
 */
function getCurrentDeviceInfo() {
    const ua = navigator.userAgent;

    // Parse iOS version from user agent
    let iosVersion = null;
    const match = ua.match(/iPhone OS (\d+)[_.](\d+)(?:[_.](\d+))?/);
    if (match) {
        const major = match[1];
        const minor = match[2];
        const patch = match[3] || '0';
        iosVersion = `${major}_${minor}_${patch}`;
    }

    const screen = `${window.screen.width}x${window.screen.height}`;

    return { iosVersion, screen };
}

/**
 * Add current device to a persona's device list for testing
 * @param {string} persona - 'frank' or 'cat'
 * @param {number} minutes - How many minutes until expiration
 */
async function addMyDeviceAs(persona, minutes = 5) {
    const deviceInfo = getCurrentDeviceInfo();

    if (!deviceInfo.iosVersion) {
        showStatus('Could not detect iOS version. Are you on an iOS device?', 'error');
        return;
    }

    try {
        // Load current settings
        const { data, error: fetchError } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (fetchError) {
            showStatus('Error loading settings: ' + fetchError.message, 'error');
            return;
        }

        const settings = data?.setting_value || {};
        const deviceKey = `${persona}_devices`;

        // Initialize array if needed
        if (!settings[deviceKey]) {
            settings[deviceKey] = [];
        }

        // Calculate expiration time
        const expires = new Date(Date.now() + minutes * 60 * 1000).toISOString();

        // Check if device already exists (update expiration if so)
        const existingIndex = settings[deviceKey].findIndex(
            d => d.iosVersion === deviceInfo.iosVersion && d.screen === deviceInfo.screen
        );

        if (existingIndex >= 0) {
            settings[deviceKey][existingIndex].expires = expires;
        } else {
            // Add new device with expiration
            settings[deviceKey].push({
                iosVersion: deviceInfo.iosVersion,
                screen: deviceInfo.screen,
                expires: expires
            });
        }

        // Save back to database
        const { error: updateError } = await state.supabase
            .from('app_settings')
            .update({ setting_value: settings })
            .eq('setting_key', 'iframe_urls');

        if (updateError) {
            showStatus('Error saving: ' + updateError.message, 'error');
            return;
        }

        const personaName = persona.charAt(0).toUpperCase() + persona.slice(1);
        showStatus(`Added your device as ${personaName} for ${minutes} minutes. Test at franklisk.com`, 'success');

        // Open test page in new tab
        window.open('https://franklisk.com', '_blank');

    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Remove current device from all persona device lists
 */
async function clearTestMode() {
    const deviceInfo = getCurrentDeviceInfo();

    try {
        // Load current settings
        const { data, error: fetchError } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (fetchError) {
            showStatus('Error loading settings: ' + fetchError.message, 'error');
            return;
        }

        const settings = data?.setting_value || {};
        let removed = false;

        // Remove from frank_devices
        if (settings.frank_devices && Array.isArray(settings.frank_devices)) {
            const before = settings.frank_devices.length;
            settings.frank_devices = settings.frank_devices.filter(
                d => !(d.iosVersion === deviceInfo.iosVersion && d.screen === deviceInfo.screen && d.expires)
            );
            if (settings.frank_devices.length < before) removed = true;
        }

        // Remove from cat_devices
        if (settings.cat_devices && Array.isArray(settings.cat_devices)) {
            const before = settings.cat_devices.length;
            settings.cat_devices = settings.cat_devices.filter(
                d => !(d.iosVersion === deviceInfo.iosVersion && d.screen === deviceInfo.screen && d.expires)
            );
            if (settings.cat_devices.length < before) removed = true;
        }

        if (!removed) {
            showStatus('No test device found to remove', 'error');
            return;
        }

        // Save back to database
        const { error: updateError } = await state.supabase
            .from('app_settings')
            .update({ setting_value: settings })
            .eq('setting_key', 'iframe_urls');

        if (updateError) {
            showStatus('Error saving: ' + updateError.message, 'error');
            return;
        }

        showStatus('Test mode cleared. Your device will no longer be detected as Frank/Cat.', 'success');

    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Test as Cat - adds current device to cat_devices for 5 minutes
 */
export function testAsCat() {
    addMyDeviceAs('cat', 5);
}

/**
 * Test as Frank - adds current device to frank_devices for 5 minutes
 */
export function testAsFrank() {
    addMyDeviceAs('frank', 5);
}

/**
 * Clear test mode - removes current device from all persona lists
 */
export function testAsOther() {
    clearTestMode();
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
 * Show status message
 */
function showStatus(message, type = 'success') {
    const status = document.getElementById('escapeFundStatus');
    if (!status) return;

    status.textContent = message;
    status.className = `p-3 rounded-lg text-sm ${type === 'error' ? 'bg-red-900 bg-opacity-20 text-red-400 border border-red-500' : 'bg-green-900 bg-opacity-20 text-green-400 border border-green-500'}`;
    status.classList.remove('hidden');

    setTimeout(() => {
        status.classList.add('hidden');
    }, 5000);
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
