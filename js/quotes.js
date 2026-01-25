// Quotes API - Handles fetching and managing quotes from Supabase

import supabaseConfig from './supabase-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Centralized email config
const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.emails.admin;

class QuotesAPI {
    constructor() {
        this.supabase = null;
    }

    async init() {
        if (this.supabase) {return;}
        this.supabase = await supabaseConfig.getClient();
    }

    // Get the daily quote from the database
    async getDailyQuote() {
        await this.init();

        try {
            // Use the current_banner_display view which handles priority
            const { data: display, error } = await this.supabase
                .from('current_banner_display')
                .select('*')
                .limit(1)
                .single();

            if (error || !display) {
                // Fallback to any active quote
                const { data: fallback } = await this.supabase
                    .from('quotes')
                    .select('*')
                    .eq('active', true)
                    .eq('type', 'quote')
                    .limit(1)
                    .single();

                return fallback || { text: `Contact ${ADMIN_EMAIL} to claim this domain`, author: null, type: 'fallback' };
            }

            return display;
        } catch {
            return { text: `Contact ${ADMIN_EMAIL} to claim this domain`, author: null, type: 'fallback' };
        }
    }

    // Set a new daily quote for all users
    async setDailyQuote(quoteId) {
        await this.init();

        try {
            // Update the quote_settings table with the new quote
            const { error } = await this.supabase
                .from('quote_settings')
                .update({
                    current_quote_id: quoteId,
                    last_updated: new Date().toISOString()
                })
                .eq('id', 1)
                .select()
                .single();

            if (error) {throw error;}

            // Get the actual quote to return
            const { data: quote } = await this.supabase
                .from('quotes')
                .select('*')
                .eq('id', quoteId)
                .single();

            return { success: true, data: quote };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    // Admin CRUD operations
    async getAllQuotes() {
        await this.init();

        try {
            const { data, error } = await this.supabase
                .from('quotes')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {throw error;}
            return { success: true, data, error: null };
        } catch (error) {
            return { success: false, data: [], error: error.message };
        }
    }

    async createQuote(quote) {
        await this.init();

        try {
            const { data, error } = await this.supabase
                .from('quotes')
                .insert([quote])
                .select()
                .single();

            if (error) {throw error;}
            return { success: true, data };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }

    async updateQuote(id, updates) {
        await this.init();

        try {
            const { data, error } = await this.supabase
                .from('quotes')
                .update(updates)
                .eq('id', id)
                .select()
                .single();

            if (error) {throw error;}
            return { success: true, data };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }

    async deleteQuote(id) {
        await this.init();

        try {
            const { error } = await this.supabase
                .from('quotes')
                .delete()
                .eq('id', id);

            if (error) {throw error;}
            return { success: true, data: null, error: null };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }

    async toggleQuoteActive(id, active) {
        return this.updateQuote(id, { active });
    }

    // User banner text methods
    async getUserBannerText() {
        await this.init();

        try {
            // Get the most recent user banner text that's less than 24 hours old
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

            const { data, error } = await this.supabase
                .from('user_banner_text')
                .select('*')
                .gte('created_at', twentyFourHoursAgo)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (error) {throw error;}

            return { success: true, data };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }

    async saveUserBannerText(text, author = null, ipAddress = null, location = {}) {
        await this.init();

        try {
            const insertData = {
                text,
                author: author || null,
                ip_address: ipAddress,
                country: location.country || null,
                region: location.region || null,
                city: location.city || null
            };

            const { data, error } = await this.supabase
                .from('user_banner_text')
                .insert([insertData])
                .select()
                .single();

            if (error) {throw error;}

            return { success: true, data };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }

    async getUserBannerHistory(limit = 50) {
        await this.init();

        try {
            const { data, error } = await this.supabase
                .from('user_banner_history')
                .select('*')
                .limit(limit);

            if (error) {throw error;}

            return { success: true, data };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }

    // Banner settings (editing enabled/disabled)
    async getBannerSettings() {
        await this.init();

        try {
            const { data, error } = await this.supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'banner_settings')
                .maybeSingle();

            if (error) {throw error;}

            // Default to editing enabled if no setting exists
            return {
                success: true,
                data: data?.setting_value || { editing_enabled: true }
            };
        } catch (error) {
            return { success: false, data: { editing_enabled: true }, error: error.message };
        }
    }

    async setBannerSettings(settings) {
        await this.init();

        try {
            // Upsert the banner_settings
            const { data, error } = await this.supabase
                .from('app_settings')
                .upsert({
                    setting_key: 'banner_settings',
                    setting_value: settings
                }, {
                    onConflict: 'setting_key'
                })
                .select()
                .single();

            if (error) {throw error;}

            return { success: true, data: data.setting_value };
        } catch (error) {
            return { success: false, data: null, error: error.message };
        }
    }
}

// Create and export singleton instance
const quotesAPI = new QuotesAPI();

// Export for ES6 modules
export default quotesAPI;

// Also make it available globally
window.quotesAPI = quotesAPI;