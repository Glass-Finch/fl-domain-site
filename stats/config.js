// Dashboard Configuration
// Imports configuration from centralized source

import { DASHBOARD_CONFIG } from '../js/supabase-config.js';

console.log('Config module loaded, DASHBOARD_CONFIG:', DASHBOARD_CONFIG);

// Make it globally available for backward compatibility
if (typeof window !== 'undefined') {
    window.DASHBOARD_CONFIG = DASHBOARD_CONFIG;
    console.log('Set window.DASHBOARD_CONFIG:', window.DASHBOARD_CONFIG);
}

export default DASHBOARD_CONFIG;
export { DASHBOARD_CONFIG };