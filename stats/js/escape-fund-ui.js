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
 * Open a test URL with device override parameter
 * @param {string} domain - 'franklisk.com' or 'catmoodyisabusive.com'
 * @param {string} persona - 'frank' or 'cat'
 */
function openTestUrl(domain, persona) {
    const url = `https://${domain}?device=${persona}`;
    console.log(`🧪 Opening test URL: ${url}`);
    window.open(url, '_blank');
}

/**
 * Load and display redirect behavior info in test cards
 * Shows what each persona (Frank, Cat, Others) sees on each domain
 */
export async function loadTestCardInfo() {
    try {
        const { data, error } = await state.supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (error || !data?.setting_value) {
            console.log('Could not load iframe settings for test cards');
            return;
        }

        const settings = data.setting_value;
        const otherDirect = settings.other_direct;

        // Update franklisk.com card helper text
        const frankliskHelper = document.getElementById('frankliskTestHelper');
        if (frankliskHelper) {
            frankliskHelper.innerHTML = `
                <span class="block">Frank → Blog iframe</span>
                <span class="block">Cat → Redirects to catmoodyisabusive.com</span>
                <span class="block">Others → Blog iframe</span>
            `;
        }

        // Update catmoodyisabusive.com card helper text
        const catmoodyHelper = document.getElementById('catmoodyTestHelper');
        if (catmoodyHelper) {
            const othersDestination = otherDirect
                ? `Redirects to ${new URL(otherDirect).hostname}`
                : 'Banner + rotating URLs';

            catmoodyHelper.innerHTML = `
                <span class="block">Frank → Redirects to franklisk.com</span>
                <span class="block">Cat → Banner + rotating URLs</span>
                <span class="block">Others → ${othersDestination}</span>
            `;
        }
    } catch (error) {
        console.error('Error loading test card info:', error);
    }
}

/**
 * Test franklisk.com as Frank
 */
export function testFrankOnFranklisk() {
    openTestUrl('franklisk.com', 'frank');
}

/**
 * Test franklisk.com as Cat (will redirect to catmoodyisabusive.com)
 */
export function testCatOnFranklisk() {
    openTestUrl('franklisk.com', 'cat');
}

/**
 * Test catmoodyisabusive.com as Frank (will redirect to franklisk.com)
 */
export function testFrankOnCatmoody() {
    openTestUrl('catmoodyisabusive.com', 'frank');
}

/**
 * Test catmoodyisabusive.com as Cat
 */
export function testCatOnCatmoody() {
    openTestUrl('catmoodyisabusive.com', 'cat');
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
    window.testFrankOnFranklisk = testFrankOnFranklisk;
    window.testCatOnFranklisk = testCatOnFranklisk;
    window.testFrankOnCatmoody = testFrankOnCatmoody;
    window.testCatOnCatmoody = testCatOnCatmoody;
    window.loadTestCardInfo = loadTestCardInfo;
}
