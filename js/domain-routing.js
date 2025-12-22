/**
 * Domain Routing Module
 *
 * Determines redirect URLs based on the current domain.
 * Used by index.html to route visitors to the correct content.
 *
 * WARNING: This logic is duplicated in index.html inline script.
 * If you change routing logic here, update index.html too!
 * The inline script must run synchronously before modules load.
 */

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

    // fucktheseahawks.com → /updates/
    if (hostname.includes('fucktheseahawks.com')) {
        return deviceParam ? `/updates/?device=${deviceParam}` : '/updates/';
    }

    // catmoodyisabusive.com → /blog/
    if (hostname.includes('catmoodyisabusive.com')) {
        return deviceParam ? `/blog/?device=${deviceParam}` : '/blog/';
    }

    // franklisk.com and others → no redirect (show portfolio)
    return null;
}
