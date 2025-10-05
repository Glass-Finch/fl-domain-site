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
export default supabaseConfig;