/**
 * Escape Fund Module
 * Tracks Frank's escape fund and Cat's contributions
 * Increments by $100 each time Cat visits
 */

import supabaseConfig from './supabase-config.js';
// Import isCat from conditional-iframe to use shared device array logic
import { isCat } from './conditional-iframe.js';
import { deviceOverride } from './device-override.js';

// Re-export isCat for backwards compatibility
export { isCat };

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
            return { total_amount: 0, cat_contribution: 0 };
        }

        return {
            total_amount: data?.total_amount || 0,
            cat_contribution: data?.cat_contribution || 0
        };
    } catch (error) {
        console.error('Error in getEscapeFund:', error);
        return { total_amount: 0, cat_contribution: 0 };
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

    // Skip increment for simulated visits (#278)
    if (deviceOverride.isActive()) {
        console.log('Skipping escape fund increment for simulated Cat visit');
        return false;
    }

    // Increment the fund (session-based deduplication happens in incrementEscapeFund)
    const result = await incrementEscapeFund(sessionId);

    return result && !result.already_incremented;
}

/**
 * Check if escape fund banner is enabled in admin settings
 * @returns {Promise<boolean>}
 */
export async function isEscapeFundBannerEnabled() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'escape_fund_settings')
            .maybeSingle();

        if (error || !data) {
            // Default to enabled if no setting exists
            return true;
        }

        return data.setting_value?.banner_enabled !== false;
    } catch (error) {
        console.error('Error checking escape fund banner setting:', error);
        return true; // Default to enabled on error
    }
}

/**
 * Replace template variables in text with actual values
 * @param {string} text - Text with template variables
 * @param {Object} fund - Fund amounts {total_amount, cat_contribution}
 * @returns {string} Text with replaced values
 */
export function replaceTemplateVariables(text, fund) {
    if (!text) {return text;}

    const totalFormatted = fund.total_amount.toLocaleString();
    const catFormatted = fund.cat_contribution.toLocaleString();

    return text
        .replace(/\{\{total_amount\}\}/g, `$${totalFormatted}`)
        .replace(/\{\{cat_contribution\}\}/g, `$${catFormatted}`);
}
