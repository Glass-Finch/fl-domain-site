/**
 * Domain Routing Module
 *
 * Determines redirect URLs based on the current domain.
 * Routes are defined in Supabase domain_routing_config and
 * loaded via domain-routing-config.js.
 *
 * This module is used by:
 * - build.js to generate inline routing script in index.html
 * - Tests to verify routing behavior
 *
 * After changing routes in Supabase, run: npm run build
 */

import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

/**
 * Determine redirect URL based on domain
 * @param {string} hostname - e.g., 'fucktheseahawks.com'
 * @param {string} pathname - e.g., '/'
 * @param {string|null} deviceParam - e.g., 'frank' or null
 * @returns {string|null} - Redirect URL or null if no redirect needed
 */
export function getDomainRedirect(hostname, pathname, deviceParam) {
    hostname = hostname.toLowerCase();

    // Only redirect homepage
    if (pathname !== '/') return null;

    // Loop through configured routes
    const routes = DOMAIN_ROUTING_CONFIG.routes || {};
    for (const [key, route] of Object.entries(routes)) {
        if (hostname.includes(route.domain)) {
            return deviceParam ? `${route.path}?device=${deviceParam}` : route.path;
        }
    }

    // franklisk.com and others → no redirect (show portfolio)
    return null;
}
