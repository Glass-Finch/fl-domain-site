/**
 * Seahawks Blog Configuration
 * Frontend-specific settings for the decoy blog
 *
 * Master config stored in: js/supabase-config.js (SPORTS_BLOG_DEFAULTS)
 * Database config stored in: app_settings table with key 'sports_blog_config'
 */

export const BLOG_CONFIG = {
    // Site info
    siteName: 'Fuck The Seahawks',
    siteUrl: 'https://fucktheseahawks.com',
    tagline: 'A sharp, stat-driven blog for everyone who loves beating Seattle.',

    // Persona info (display only - generation config in edge function)
    persona: {
        name: 'The 12th Man Hater',
        bio: 'Die-hard NFC West fan. Fantasy football degenerate. Professional Seahawks antagonist since 2013.'
    },

    // Supabase connection (same as js/supabase-config.js)
    supabase: {
        url: 'https://qgyxffmvtnjgwdnrpvaz.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U'
    },

    // Display settings
    postsPerPage: 10,
    featuredPostCount: 1
};
