// Iframe Settings Module
// Handles loading and saving iframe URL configuration

import { state } from './utils.js';

/**
 * Load iframe settings from database and populate form
 */
export async function loadIframeSettings() {
    try {
        const { data, error } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (error) {
            console.error('Error loading iframe settings:', error);
            return;
        }

        const settings = data?.setting_value || {};

        // Populate form fields
        const frankInput = document.getElementById('frankIframeUrl');
        const catTextarea = document.getElementById('catIframeUrls');
        const defaultInput = document.getElementById('defaultIframeUrl');
        const catDirectInput = document.getElementById('catDirectUrl');
        const otherDirectInput = document.getElementById('otherDirectUrl');

        if (frankInput && settings.frank) {
            frankInput.value = settings.frank;
        }

        if (catTextarea && settings.cat && Array.isArray(settings.cat)) {
            catTextarea.value = settings.cat.join('\n');
        }

        if (defaultInput && settings.default) {
            defaultInput.value = settings.default;
        }

        if (catDirectInput && settings.cat_direct) {
            catDirectInput.value = settings.cat_direct;
        }

        if (otherDirectInput && settings.other_direct) {
            otherDirectInput.value = settings.other_direct;
        }

    } catch (error) {
        console.error('Error in loadIframeSettings:', error);
    }
}

/**
 * Save iframe settings to database
 */
export async function saveIframeSettings() {
    const frankInput = document.getElementById('frankIframeUrl');
    const catTextarea = document.getElementById('catIframeUrls');
    const defaultInput = document.getElementById('defaultIframeUrl');
    const catDirectInput = document.getElementById('catDirectUrl');
    const otherDirectInput = document.getElementById('otherDirectUrl');
    const status = document.getElementById('iframeSettingsStatus');

    if (!frankInput || !catTextarea || !defaultInput || !status) return;

    try {
        // Parse Cat's URLs (one per line)
        const catUrls = catTextarea.value
            .split('\n')
            .map(url => url.trim())
            .filter(url => url.length > 0);

        // Validate URLs
        if (!frankInput.value.trim()) {
            showStatus("Frank's URL is required", 'error');
            return;
        }

        if (catUrls.length === 0) {
            showStatus("At least one Cat URL is required", 'error');
            return;
        }

        if (!defaultInput.value.trim()) {
            showStatus('Default URL is required', 'error');
            return;
        }

        // Prepare settings object
        const settings = {
            frank: frankInput.value.trim(),
            cat: catUrls,
            default: defaultInput.value.trim()
        };

        // Add optional redirect URLs
        if (catDirectInput && catDirectInput.value.trim()) {
            settings.cat_direct = catDirectInput.value.trim();
        }

        if (otherDirectInput && otherDirectInput.value.trim()) {
            settings.other_direct = otherDirectInput.value.trim();
        }

        // Save to database
        const { error } = await state.supabase
            .from('app_settings')
            .update({
                setting_value: settings,
                updated_at: new Date().toISOString()
            })
            .eq('setting_key', 'iframe_urls');

        if (error) {
            showStatus('Error saving: ' + error.message, 'error');
        } else {
            showStatus('Iframe settings saved successfully', 'success');
        }

    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
    }
}

/**
 * Show status message
 */
function showStatus(message, type = 'success') {
    const status = document.getElementById('iframeSettingsStatus');
    if (!status) return;

    status.textContent = message;
    status.className = `text-sm ${type === 'error' ? 'text-red-400' : 'text-green-400'}`;
    status.classList.remove('hidden');

    setTimeout(() => {
        status.classList.add('hidden');
    }, 5000);
}

// Export functions globally for onclick handlers
if (typeof window !== 'undefined') {
    window.loadIframeSettings = loadIframeSettings;
    window.saveIframeSettings = saveIframeSettings;
}
