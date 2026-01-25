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
        const otherDirectCatDomainInput = document.getElementById('otherDirectCatDomain');
        const otherDirectOtherDomainsInput = document.getElementById('otherDirectOtherDomains');

        if (frankInput && settings.frank) {
            frankInput.value = settings.frank;
        }

        if (catTextarea && settings.cat && Array.isArray(settings.cat)) {
            catTextarea.value = settings.cat.join('\n');
        }

        if (defaultInput && settings.default) {
            defaultInput.value = settings.default;
        }

        // Load redirect for other visitors on catmoodyisabusive.com
        if (otherDirectCatDomainInput && settings.other_direct_cat_domain) {
            otherDirectCatDomainInput.value = settings.other_direct_cat_domain;
        }

        // Load redirect for other visitors on other domains (unknown visitors)
        // Fallback to old key name during migration period
        const unknownVisitorRedirect = settings.unknown_visitor_redirect_url
            || settings.other_direct_other_domains;
        if (otherDirectOtherDomainsInput && unknownVisitorRedirect) {
            otherDirectOtherDomainsInput.value = unknownVisitorRedirect;
        }

        // Load Frank's redirect from catmoodyisabusive.com
        const frankRedirectInput = document.getElementById('frankRedirectFromCatDomain');
        if (frankRedirectInput && settings.frank_redirect_from_cat_domain) {
            frankRedirectInput.value = settings.frank_redirect_from_cat_domain;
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
    const otherDirectCatDomainInput = document.getElementById('otherDirectCatDomain');
    const otherDirectOtherDomainsInput = document.getElementById('otherDirectOtherDomains');
    const status = document.getElementById('iframeSettingsStatus');

    if (!frankInput || !catTextarea || !defaultInput || !status) {return;}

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

        // Add optional redirect URL for other visitors on catmoodyisabusive.com
        if (otherDirectCatDomainInput && otherDirectCatDomainInput.value.trim()) {
            settings.other_direct_cat_domain = otherDirectCatDomainInput.value.trim();
        }

        // Add optional redirect URL for unknown visitors on other domains
        if (otherDirectOtherDomainsInput && otherDirectOtherDomainsInput.value.trim()) {
            settings.unknown_visitor_redirect_url = otherDirectOtherDomainsInput.value.trim();
        }

        // Add optional redirect URL for Frank on catmoodyisabusive.com
        const frankRedirectInput = document.getElementById('frankRedirectFromCatDomain');
        if (frankRedirectInput && frankRedirectInput.value.trim()) {
            settings.frank_redirect_from_cat_domain = frankRedirectInput.value.trim();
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
    if (!status) {return;}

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
