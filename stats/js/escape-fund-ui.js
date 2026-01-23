/**
 * Escape Fund UI Module
 * Manages the escape fund banner UI in the stats dashboard
 */

import { state, populateDomainDropdowns } from './utils.js';
import { getEscapeFund, replaceTemplateVariables } from '../../js/escape-fund.js';
import { DOMAIN_ROUTING_CONFIG } from '../../domain-routing-config.js';

// Centralized domain config
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.domains.cat_redirect;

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
 * Open a test URL with device override parameter
 * @param {string} domain - 'franklisk.com' or CAT_REDIRECT
 * @param {string} persona - 'frank' or 'cat'
 */
function openTestUrl(domain, persona) {
    const url = `https://${domain}?device=${persona}`;
    console.log(`🧪 Opening test URL: ${url}`);
    window.open(url, '_blank');
}

// Cache for iframe settings
let iframeSettings = null;

/**
 * Load iframe settings from database for test card helper text
 */
async function loadIframeSettings() {
    if (iframeSettings) return iframeSettings;

    try {
        const { data, error } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (!error && data?.setting_value) {
            iframeSettings = data.setting_value;
        }
    } catch (error) {
        console.error('Error loading iframe settings:', error);
    }
    return iframeSettings;
}

/**
 * Get helper text for all personas on a specific domain
 * Shows what Frank, Cat, and Others will see - all values from database
 */
function getHelperTextForDomain(domain) {
    const isCatDomain = domain === CAT_REDIRECT;

    // Get URLs from database settings
    const frankUrl = iframeSettings?.frank || 'Not set';
    const catUrls = iframeSettings?.cat || [];
    const defaultUrl = iframeSettings?.default || 'Not set';
    const otherRedirectCatDomain = iframeSettings?.other_direct_cat_domain;
    const otherRedirectOtherDomains = iframeSettings?.other_direct_other_domains;

    let frankText, catText, otherText;

    if (isCatDomain) {
        // On catmoodyisabusive.com: Frank redirects away (if configured), Cat sees rotating URLs
        const frankRedirect = iframeSettings?.frank_redirect_from_cat_domain;
        frankText = frankRedirect
            ? `Frank → Redirects to ${frankRedirect}`
            : `Frank → Stays on page (default iframe)`;
        catText = `Cat → ${catUrls.length} rotating URLs`;
        // Others: use catmoodyisabusive.com-specific redirect, or default iframe
        otherText = otherRedirectCatDomain
            ? `Others → Redirects to ${otherRedirectCatDomain}`
            : `Others → ${defaultUrl}`;
    } else {
        // On other domains: Frank stays, Cat redirects to catmoodyisabusive.com
        frankText = `Frank → ${frankUrl}`;
        catText = `Cat → Redirects to https://${CAT_REDIRECT}`;
        // Others: use other-domains-specific redirect, or default iframe
        otherText = otherRedirectOtherDomains
            ? `Others → Redirects to ${otherRedirectOtherDomains}`
            : `Others → ${defaultUrl}`;
    }

    return { frankText, catText, otherText };
}

/**
 * Update Frank test card helper text when domain changes
 */
export function updateFrankHelper() {
    const domain = document.getElementById('frankDomainSelect')?.value;
    const helper = document.getElementById('frankTestHelper');
    if (domain && helper) {
        const { frankText, catText, otherText } = getHelperTextForDomain(domain);
        helper.innerHTML = `
            <span class="block">${frankText}</span>
            <span class="block">${catText}</span>
            <span class="block">${otherText}</span>
        `;
    }
}

/**
 * Update Cat test card helper text when domain changes
 */
export function updateCatHelper() {
    const domain = document.getElementById('catDomainSelect')?.value;
    const helper = document.getElementById('catTestHelper');
    if (domain && helper) {
        const { frankText, catText, otherText } = getHelperTextForDomain(domain);
        helper.innerHTML = `
            <span class="block">${frankText}</span>
            <span class="block">${catText}</span>
            <span class="block">${otherText}</span>
        `;
    }
}

/**
 * Initialize test card helper text on page load
 */
export async function initTestCardHelpers() {
    populateDomainDropdowns();
    await loadIframeSettings();
    updateFrankHelper();
    updateCatHelper();
}

/**
 * Test selected domain as Frank
 */
export function testAsFrank() {
    const domain = document.getElementById('frankDomainSelect').value;
    openTestUrl(domain, 'frank');
}

/**
 * Test selected domain as Cat
 */
export function testAsCat() {
    const domain = document.getElementById('catDomainSelect').value;
    openTestUrl(domain, 'cat');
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
 * Show status message in escapeFundStatus element
 */
function showStatus(message, type = 'success') {
    console.log(`📢 Status (${type}):`, message);

    const escapeFundStatus = document.getElementById('escapeFundStatus');
    if (escapeFundStatus) {
        const statusClass = type === 'error'
            ? 'p-3 rounded-lg text-sm bg-red-900 bg-opacity-20 text-red-400 border border-red-500'
            : 'p-3 rounded-lg text-sm bg-green-900 bg-opacity-20 text-green-400 border border-green-500';
        escapeFundStatus.textContent = message;
        escapeFundStatus.className = statusClass;
        escapeFundStatus.classList.remove('hidden');
        setTimeout(() => escapeFundStatus.classList.add('hidden'), 5000);
    }
}

/**
 * Load escape fund banner toggle state
 */
export async function loadEscapeFundBannerToggle() {
    try {
        const { data, error } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'escape_fund_settings')
            .maybeSingle();

        const toggle = document.getElementById('escapeFundBannerToggle');
        if (toggle) {
            // Default to enabled if no setting exists
            const enabled = !data || data.setting_value?.banner_enabled !== false;
            toggle.checked = enabled;
        }
    } catch (error) {
        console.error('Error loading escape fund banner toggle:', error);
    }
}

/**
 * Toggle escape fund banner enabled/disabled
 */
export async function toggleEscapeFundBanner(enabled) {
    try {
        // Upsert the escape_fund_settings
        const { error } = await state.supabase
            .from('app_settings')
            .upsert({
                setting_key: 'escape_fund_settings',
                setting_value: { banner_enabled: enabled }
            }, {
                onConflict: 'setting_key'
            });

        if (error) {
            showStatus('Error updating banner toggle: ' + error.message, 'error');
            // Revert toggle
            const toggle = document.getElementById('escapeFundBannerToggle');
            if (toggle) toggle.checked = !enabled;
        } else {
            showStatus(`Escape Fund banner ${enabled ? 'enabled' : 'disabled'}`, 'success');
        }
    } catch (error) {
        showStatus('Error: ' + error.message, 'error');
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
    window.testAsFrank = testAsFrank;
    window.testAsCat = testAsCat;
    window.updateFrankHelper = updateFrankHelper;
    window.updateCatHelper = updateCatHelper;
    window.initTestCardHelpers = initTestCardHelpers;
    window.loadEscapeFundBannerToggle = loadEscapeFundBannerToggle;
    window.toggleEscapeFundBanner = toggleEscapeFundBanner;
}
