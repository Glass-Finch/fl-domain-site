// Dashboard Configuration
// Change these credentials for security!

const DASHBOARD_CONFIG = {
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
    },
    
};