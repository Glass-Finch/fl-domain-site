/**
 * Domain Routing Module
 *
 * Determines redirect URLs based on the current domain.
 * This is the SOURCE OF TRUTH for domain routing.
 *
 * The build script (npm run build) extracts routes from this file
 * and generates the inline script in index.html automatically.
 *
 * After editing this file, run: npm run build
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

    // catmoodyisabusive.com → /blog/ (handled by conditional-iframe.js)
    if (hostname.includes('catmoodyisabusive.com')) {
        return deviceParam ? `/blog/?device=${deviceParam}` : '/blog/';
    }

    // notfranklisk.com → /not-frank.html
    if (hostname.includes('notfranklisk.com')) {
        return deviceParam ? `/not-frank.html?device=${deviceParam}` : '/not-frank.html';
    }

    // summersavefile.com → /blog/
    if (hostname.includes('summersavefile.com')) {
        return deviceParam ? `/blog/?device=${deviceParam}` : '/blog/';
    }

    // rsvp.franklisk.com → /rsvp/
    if (hostname.includes('rsvp.franklisk.com')) {
        return deviceParam ? `/rsvp/?device=${deviceParam}` : '/rsvp/';
    }

    // franklisk.com and others → no redirect (show portfolio)
    return null;
}
