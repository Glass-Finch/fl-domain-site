// Quotes API - Handles fetching and managing quotes from Supabase

class QuotesAPI {
    constructor() {
        this.supabaseUrl = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
        this.supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U';
        this.supabase = null;
        this.initialized = false;
    }

    async init() {
        if (this.initialized) return;

        // Wait for Supabase to load
        if (!window.supabase) {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
            document.head.appendChild(script);

            await new Promise((resolve) => {
                script.onload = resolve;
            });
        }

        // Initialize Supabase client
        const { createClient } = window.supabase;
        this.supabase = createClient(this.supabaseUrl, this.supabaseKey);
        this.initialized = true;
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

                return fallback || { text: 'Contact admin@franklisk.com to claim this domain', author: null, type: 'fallback' };
            }

            return display;
        } catch (error) {
            console.error('Error fetching daily quote:', error);
            return { text: 'Contact admin@franklisk.com to claim this domain', author: null, type: 'fallback' };
        }
    }

    // Set a new daily quote for all users
    async setDailyQuote(quoteId) {
        await this.init();

        try {
            // Update the quote_settings table with the new quote
            const { data, error } = await this.supabase
                .from('quote_settings')
                .update({
                    current_quote_id: quoteId,
                    last_updated: new Date().toISOString()
                })
                .eq('id', 1)
                .select()
                .single();

            if (error) throw error;

            // Get the actual quote to return
            const { data: quote } = await this.supabase
                .from('quotes')
                .select('*')
                .eq('id', quoteId)
                .single();

            return { success: true, data: quote };
        } catch (error) {
            console.error('Error setting daily quote:', error);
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

            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Error fetching all quotes:', error);
            return [];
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

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error creating quote:', error);
            return { success: false, error: error.message };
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

            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            console.error('Error updating quote:', error);
            return { success: false, error: error.message };
        }
    }

    async deleteQuote(id) {
        await this.init();

        try {
            const { error } = await this.supabase
                .from('quotes')
                .delete()
                .eq('id', id);

            if (error) throw error;
            return { success: true };
        } catch (error) {
            console.error('Error deleting quote:', error);
            return { success: false, error: error.message };
        }
    }

    async toggleQuoteActive(id, active) {
        return this.updateQuote(id, { active });
    }
}

// Create and export singleton instance
const quotesAPI = new QuotesAPI();

// Export for ES6 modules
export default quotesAPI;

// Also make it available globally
window.quotesAPI = quotesAPI;