// Dashboard Configuration
// Local dashboard config with settings imported from centralized source

import { DASHBOARD_CONFIG as BASE_CONFIG } from '../js/supabase-config.js';

// Dashboard credentials - for local development only
// In production, use proper authentication (Supabase Auth, etc.)
const DASHBOARD_CONFIG = {
    ...BASE_CONFIG,
    credentials: {
        username: 'admin',
        password: 'franklisk2025'
    }
};

console.log('Config module loaded, DASHBOARD_CONFIG:', DASHBOARD_CONFIG);

// Make it globally available for backward compatibility
if (typeof window !== 'undefined') {
    window.DASHBOARD_CONFIG = DASHBOARD_CONFIG;
    console.log('Set window.DASHBOARD_CONFIG:', window.DASHBOARD_CONFIG);
}

export default DASHBOARD_CONFIG;
export { DASHBOARD_CONFIG };