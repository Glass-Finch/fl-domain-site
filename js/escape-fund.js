/**
 * Escape Fund Module
 * Tracks Frank's escape fund and Cat's contributions
 * Increments by $100 each time Cat visits
 */

import { deviceDetector } from './device-detector.js';
import supabaseConfig from './supabase-config.js';

const DEVICE_CONFIGS = {
    cat: {
        iosVersion: '18_7_1',
        screen: '414x896'
    }
};

/**
 * Check if current visitor is Cat
 * @returns {boolean}
 */
function isCat() {
    const deviceInfo = deviceDetector.getDeviceInfo();
    return deviceInfo.iosVersion === DEVICE_CONFIGS.cat.iosVersion &&
           deviceInfo.screen === DEVICE_CONFIGS.cat.screen;
}

/**
 * Get current escape fund amounts
 * @returns {Promise<Object>} {total_amount, cat_contribution}
 */
export async function getEscapeFund() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('escape_fund')
            .select('*')
            .limit(1)
            .single();

        if (error) {
            console.error('Error fetching escape fund:', error);
            return {
                total_amount: 0,
                cat_contribution: 0,
                banner_template: 'Frank\'s Escape Fund: {{total_amount}} (+{{cat_contribution}} from Cat\'s contributions)'
            };
        }

        return {
            total_amount: data?.total_amount || 0,
            cat_contribution: data?.cat_contribution || 0,
            banner_template: data?.banner_template || 'Frank\'s Escape Fund: {{total_amount}} (+{{cat_contribution}} from Cat\'s contributions)'
        };
    } catch (error) {
        console.error('Error in getEscapeFund:', error);
        return {
            total_amount: 0,
            cat_contribution: 0,
            banner_template: 'Frank\'s Escape Fund: {{total_amount}} (+{{cat_contribution}} from Cat\'s contributions)'
        };
    }
}

/**
 * Increment escape fund when Cat visits
 * @param {string} sessionId - Current session ID
 * @returns {Promise<Object>} Updated amounts
 */
export async function incrementEscapeFund(sessionId) {
    try {
        const supabase = await supabaseConfig.getClient();

        // Get current fund
        const { data: currentFund } = await supabase
            .from('escape_fund')
            .select('*')
            .limit(1)
            .single();

        if (!currentFund) {
            console.error('No escape fund record found');
            return null;
        }

        // Check if this session already incremented the fund
        if (currentFund.last_cat_session_id === sessionId) {
            return {
                total_amount: currentFund.total_amount,
                cat_contribution: currentFund.cat_contribution,
                already_incremented: true
            };
        }

        // Increment both amounts by $100
        const newTotal = currentFund.total_amount + 100;
        const newCatContribution = currentFund.cat_contribution + 100;

        const { data, error } = await supabase
            .from('escape_fund')
            .update({
                total_amount: newTotal,
                cat_contribution: newCatContribution,
                last_updated: new Date().toISOString(),
                last_cat_session_id: sessionId
            })
            .eq('id', currentFund.id)
            .select()
            .single();

        if (error) {
            console.error('Error updating escape fund:', error);
            return null;
        }

        return {
            total_amount: data.total_amount,
            cat_contribution: data.cat_contribution,
            incremented: true
        };
    } catch (error) {
        console.error('Error in incrementEscapeFund:', error);
        return null;
    }
}

/**
 * Handle Cat visit detection and fund increment
 * @param {string} sessionId - Current session ID
 * @returns {Promise<boolean>} True if Cat visited and fund was incremented
 */
export async function handleCatVisit(sessionId) {
    if (!isCat()) {
        return false;
    }

    // Check if already shown today (24 hour persistence)
    const lastShown = localStorage.getItem('escape_fund_last_shown');
    const now = Date.now();

    if (lastShown) {
        const lastShownTime = parseInt(lastShown);
        const hoursSinceLastShown = (now - lastShownTime) / (1000 * 60 * 60);

        // If shown within last 24 hours, don't increment again
        if (hoursSinceLastShown < 24) {
            return false;
        }
    }

    // Increment the fund
    const result = await incrementEscapeFund(sessionId);

    if (result && !result.already_incremented) {
        // Store timestamp to show banner for 24 hours
        localStorage.setItem('escape_fund_last_shown', now.toString());
        localStorage.setItem('escape_fund_show_banner', 'true');
        return true;
    }

    return false;
}

/**
 * Check if escape fund banner should be shown
 * @returns {boolean}
 */
export function shouldShowEscapeFundBanner() {
    const showBanner = localStorage.getItem('escape_fund_show_banner');
    const lastShown = localStorage.getItem('escape_fund_last_shown');

    if (!showBanner || !lastShown) {
        return false;
    }

    const now = Date.now();
    const lastShownTime = parseInt(lastShown);
    const hoursSinceLastShown = (now - lastShownTime) / (1000 * 60 * 60);

    // Show banner for 24 hours after Cat's visit
    if (hoursSinceLastShown < 24) {
        return true;
    }

    // Clear expired banner
    localStorage.removeItem('escape_fund_show_banner');
    return false;
}

/**
 * Replace template variables in text with actual values
 * @param {string} text - Text with template variables
 * @param {Object} fund - Fund amounts {total_amount, cat_contribution}
 * @returns {string} Text with replaced values
 */
export function replaceTemplateVariables(text, fund) {
    if (!text) return text;

    const totalFormatted = fund.total_amount.toLocaleString();
    const catFormatted = fund.cat_contribution.toLocaleString();

    return text
        .replace(/\{\{total_amount\}\}/g, `$${totalFormatted}`)
        .replace(/\{\{cat_contribution\}\}/g, `$${catFormatted}`);
}
