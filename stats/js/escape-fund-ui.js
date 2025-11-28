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
    console.log('🧪 getCurrentDeviceInfo - User agent:', ua);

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

    console.log('🧪 getCurrentDeviceInfo - Result:', { iosVersion, screen });
    return { iosVersion, screen };
}

/**
 * Add current device to a persona's device list for testing
 * Uses auto-detected device info (iOS only)
 * @param {string} persona - 'frank' or 'cat'
 * @param {number} minutes - How many minutes until expiration
 */
async function addMyDeviceAs(persona, minutes = 5) {
    console.log('🧪 addMyDeviceAs called:', { persona, minutes });

    const deviceInfo = getCurrentDeviceInfo();

    if (!deviceInfo.iosVersion) {
        console.log('⚠️ No iOS version detected - use manual input fields on desktop');
        showStatus('No iOS detected. Use manual device entry below for desktop testing.', 'error');
        return;
    }

    await addDeviceToPersona(persona, deviceInfo, minutes);
}

/**
 * Add a device to a persona's device list in the database
 * @param {string} persona - 'frank' or 'cat'
 * @param {Object} deviceInfo - { iosVersion, screen }
 * @param {number} minutes - How many minutes until expiration
 */
async function addDeviceToPersona(persona, deviceInfo, minutes) {
    console.log('🧪 addDeviceToPersona:', { persona, deviceInfo, minutes });

    try {
        // Load current settings
        const { data, error: fetchError } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (fetchError) {
            console.error('❌ Error loading settings:', fetchError);
            showStatus('Error loading settings: ' + fetchError.message, 'error');
            return;
        }

        console.log('🧪 Current settings:', data?.setting_value);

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
            console.log('🧪 Device already exists, updating expiration');
            settings[deviceKey][existingIndex].expires = expires;
        } else {
            console.log('🧪 Adding new device entry');
            // Add new device with expiration
            settings[deviceKey].push({
                iosVersion: deviceInfo.iosVersion,
                screen: deviceInfo.screen,
                expires: expires
            });
        }

        console.log('🧪 Saving updated settings:', settings);

        // Save back to database
        const { error: updateError } = await state.supabase
            .from('app_settings')
            .update({ setting_value: settings })
            .eq('setting_key', 'iframe_urls');

        if (updateError) {
            console.error('❌ Error saving:', updateError);
            showStatus('Error saving: ' + updateError.message, 'error');
            return;
        }

        const personaName = persona.charAt(0).toUpperCase() + persona.slice(1);
        console.log(`✅ Successfully added device as ${personaName}`);
        showStatus(`Added device (${deviceInfo.iosVersion}, ${deviceInfo.screen}) as ${personaName} for ${minutes} minutes. Test at franklisk.com`, 'success');

        // Open test page in new tab
        window.open('https://franklisk.com', '_blank');

    } catch (error) {
        console.error('❌ Exception:', error);
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Test with manually entered device info (for desktop testing)
 * @param {string} persona - 'frank' or 'cat'
 */
async function testWithManualDevice(persona) {
    console.log('🧪 testWithManualDevice called:', persona);

    const iosVersion = document.getElementById('manualIosVersion')?.value?.trim();
    const screen = document.getElementById('manualScreen')?.value?.trim();

    console.log('🧪 Manual values:', { iosVersion, screen });

    if (!iosVersion || !screen) {
        showStatus('Please enter both iOS version (e.g. 18_6_2) and screen resolution (e.g. 402x874)', 'error');
        return;
    }

    // Use manual values instead of auto-detected
    const deviceInfo = { iosVersion, screen };
    await addDeviceToPersona(persona, deviceInfo, 5);
}

/**
 * Remove current device from all persona device lists
 */
async function clearTestMode() {
    console.log('🧪 clearTestMode called');
    const deviceInfo = getCurrentDeviceInfo();
    console.log('🧪 Device to remove:', deviceInfo);

    try {
        // Load current settings
        const { data, error: fetchError } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (fetchError) {
            console.error('❌ Error loading settings:', fetchError);
            showStatus('Error loading settings: ' + fetchError.message, 'error');
            return;
        }

        console.log('🧪 Current settings:', data?.setting_value);

        const settings = data?.setting_value || {};
        let removed = false;

        // Remove from frank_devices
        if (settings.frank_devices && Array.isArray(settings.frank_devices)) {
            const before = settings.frank_devices.length;
            settings.frank_devices = settings.frank_devices.filter(
                d => !(d.iosVersion === deviceInfo.iosVersion && d.screen === deviceInfo.screen && d.expires)
            );
            if (settings.frank_devices.length < before) {
                console.log('🧪 Removed from frank_devices');
                removed = true;
            }
        }

        // Remove from cat_devices
        if (settings.cat_devices && Array.isArray(settings.cat_devices)) {
            const before = settings.cat_devices.length;
            settings.cat_devices = settings.cat_devices.filter(
                d => !(d.iosVersion === deviceInfo.iosVersion && d.screen === deviceInfo.screen && d.expires)
            );
            if (settings.cat_devices.length < before) {
                console.log('🧪 Removed from cat_devices');
                removed = true;
            }
        }

        if (!removed) {
            console.log('⚠️ No test device found to remove');
            showStatus('No test device found to remove', 'error');
            return;
        }

        console.log('🧪 Saving updated settings:', settings);

        // Save back to database
        const { error: updateError } = await state.supabase
            .from('app_settings')
            .update({ setting_value: settings })
            .eq('setting_key', 'iframe_urls');

        if (updateError) {
            console.error('❌ Error saving:', updateError);
            showStatus('Error saving: ' + updateError.message, 'error');
            return;
        }

        console.log('✅ Test mode cleared successfully');
        showStatus('Test mode cleared. Your device will no longer be detected as Frank/Cat.', 'success');

    } catch (error) {
        console.error('❌ Exception:', error);
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Test as Cat - adds current device to cat_devices for 5 minutes
 */
export function testAsCat() {
    console.log('🧪 testAsCat button clicked');
    addMyDeviceAs('cat', 5);
}

/**
 * Test as Frank - adds current device to frank_devices for 5 minutes
 */
export function testAsFrank() {
    console.log('🧪 testAsFrank button clicked');
    addMyDeviceAs('frank', 5);
}

/**
 * Clear test mode - removes current device from all persona lists
 */
export function testAsOther() {
    console.log('🧪 testAsOther (clearTestMode) button clicked');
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
    window.testWithManualDevice = testWithManualDevice;
}
