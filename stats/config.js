// Dashboard Configuration
// Change these credentials for security!

const DASHBOARD_CONFIG = {
    // Authentication credentials
    credentials: {
        username: 'admin',
        password: 'franklisk2025'
    },
    
    // Supabase connection
    supabase: {
        url: 'https://qgyxffmvtnjgwdnrpvaz.supabase.co',
        key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U'
    },
    
    // Dashboard settings
    settings: {
        autoRefreshInterval: 5 * 60 * 1000, // 5 minutes in milliseconds
        defaultDateRange: 30, // days
        maxRecentSessions: 50,
        sessionTimeout: 24 * 60 * 60 * 1000 // 24 hours in milliseconds
    },
    
    // Color scheme matching main site
    colors: {
        primary: '#FF4E8A',
        primaryGradientEnd: '#E91E63',
        secondary: '#516CF1',
        blueGradientStart: '#5F7BF1',
        blueGradientEnd: '#8D4FF1',
        success: '#43e97b',
        warning: '#f5576c',
        info: '#4facfe',
        light: '#f8f9fa',
        dark: '#343a40'
    }
};