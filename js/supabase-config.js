// Shared Supabase Configuration
// Single source of truth for Supabase client initialization

class SupabaseConfig {
    constructor() {
        this.supabaseUrl = 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
        this.supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U';
        this.client = null;
        this.initialized = false;
    }

    async getClient() {
        if (this.client) return this.client;

        await this.init();
        return this.client;
    }

    async init() {
        if (this.initialized) return;

        // Load Supabase if not already loaded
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
        this.client = createClient(this.supabaseUrl, this.supabaseKey);
        this.initialized = true;
    }
}

// Export singleton instance
const supabaseConfig = new SupabaseConfig();

// Export dashboard config separately for easier access
export const DASHBOARD_CONFIG = {
    // Authentication credentials
    credentials: {
        username: 'admin',
        password: 'franklisk2025'
    },
    // Dashboard settings
    settings: {
        autoRefreshInterval: 5 * 60 * 1000, // 5 minutes in milliseconds
        defaultDateRange: 30, // days
        maxRecentSessions: 50,
        sessionTimeout: 24 * 60 * 60 * 1000 // 24 hours in milliseconds
    }
};

// Sports blog default configuration (fallback if database fetch fails)
// Primary config stored in app_settings table with key 'sports_blog_config'
export const SPORTS_BLOG_DEFAULTS = {
    seahawks: {
        site: {
            name: 'Fuck The Seahawks',
            url: 'https://fucktheseahawks.com',
            tagline: 'A sharp, stat-driven blog for everyone who loves beating Seattle.'
        },
        persona: {
            name: 'The 12th Man Hater',
            bio: 'Die-hard NFC West fan. Fantasy football degenerate. Professional Seahawks antagonist since 2013.',
            voiceInstructions: `Write as a passionate, knowledgeable football fan who genuinely despises the Seattle Seahawks.

Key traits:
- Deep knowledge of NFL stats, history, and strategy
- Particular hatred for the "12th Man" culture and noise complaints
- Enjoys when Seattle loses, especially divisional games
- References fantasy football and betting angles naturally
- Uses casual, conversational language with occasional profanity
- Can be sarcastic and biting, but backs up hot takes with stats
- Never neutral - always has a strong opinion
- Occasionally references being a 49ers/Cardinals/Rams fan (pick one contextually)`,
            tone: 'humorous, sharp, opinionated'
        },
        generation: {
            model: 'claude-sonnet-4-20250514',
            maxTokens: 3000,
            temperature: 0.8,
            minHoursBetweenPosts: 6,
            tavilyMaxResults: 5
        },
        display: {
            postsPerPage: 10,
            featuredPostCount: 1
        }
    }
};

// Also attach to the instance for consistency
supabaseConfig.dashboard = DASHBOARD_CONFIG;
supabaseConfig.sportsBlogDefaults = SPORTS_BLOG_DEFAULTS;

export default supabaseConfig;