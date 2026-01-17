/**
 * Conditional iframe Module
 * Sets iframe URL based on device characteristics
 * Different content for Frank vs Cat vs others
 *
 * IMPORTANT: Device characteristics work across different IP addresses.
 * The system identifies devices by iOS version + screen resolution,
 * NOT by IP address. This means Frank and Cat will be recognized
 * even when visiting from different networks.
 *
 * NOTE: iOS versions may change with OS updates. Update the iosVersion
 * values below as needed. You can check current device info in the
 * stats dashboard under "Recent Sessions" → "iOS Ver" column.
 */

import { deviceDetector } from './device-detector.js';
import supabaseConfig, { DEVICE_DEFAULTS } from './supabase-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

// Domain configuration (from Supabase domain_routing_config)
const CAT_REDIRECT_DOMAIN = DOMAIN_ROUTING_CONFIG.cat_redirect_domain;
const FRANK_PRIMARY_DOMAIN = DOMAIN_ROUTING_CONFIG.frank_primary_domain;
const SEAHAWKS_DOMAIN = DOMAIN_ROUTING_CONFIG.seahawks_domain;
const SUMMER_SAVE_FILE_DOMAIN = DOMAIN_ROUTING_CONFIG.summer_save_file_domain;

// Active configuration (loaded from database or DEVICE_DEFAULTS from supabase-config.js)
let DEVICE_CONFIGS = { ...DEVICE_DEFAULTS };

/**
 * Load iframe URLs and device configs from database
 * Falls back to hardcoded defaults if database is unavailable
 */
async function loadIframeUrls() {
    try {
        const supabase = await supabaseConfig.getClient();
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        if (!error && data?.setting_value) {
            const settings = data.setting_value;

            // Load device arrays (for test device support)
            if (settings.frank_devices && Array.isArray(settings.frank_devices)) {
                DEVICE_CONFIGS.frank_devices = settings.frank_devices;
            }
            if (settings.cat_devices && Array.isArray(settings.cat_devices)) {
                DEVICE_CONFIGS.cat_devices = settings.cat_devices;
            }

            // Load URLs
            if (settings.frank) {
                DEVICE_CONFIGS.frank_url = settings.frank;
            }
            if (settings.cat && Array.isArray(settings.cat)) {
                DEVICE_CONFIGS.cat_urls = settings.cat;
            }
            if (settings.default) {
                DEVICE_CONFIGS.default_url = settings.default;
            }
            // Load redirect URL for other visitors on catmoodyisabusive.com
            if (settings.other_direct_cat_domain) {
                DEVICE_CONFIGS.other_direct_cat_domain = settings.other_direct_cat_domain;
            }
            // Load redirect URL for other visitors on other domains
            if (settings.other_direct_other_domains) {
                DEVICE_CONFIGS.other_direct_other_domains = settings.other_direct_other_domains;
            }
            // Load Frank's redirect from catmoodyisabusive.com
            if (settings.frank_redirect_from_cat_domain) {
                DEVICE_CONFIGS.frank_redirect_from_cat_domain = settings.frank_redirect_from_cat_domain;
            }
        }
    } catch (error) {
        // Database unavailable - using defaults
    }
}

/**
 * Check if current device matches any device in an array
 * Filters out expired test devices
 * Checks: iosVersion (required), screen (optional), browser (optional)
 * @param {Array} deviceArray - Array of device configs
 * @returns {boolean} True if current device matches any non-expired device in array
 */
function matchesAnyDevice(deviceArray) {
    if (!deviceArray || !Array.isArray(deviceArray)) {
        return false;
    }

    const deviceInfo = deviceDetector.getDeviceInfo();
    const now = new Date();

    return deviceArray.some(device => {
        // Skip expired test devices
        if (device.expires) {
            const expiresDate = new Date(device.expires);
            if (expiresDate < now) {
                return false;
            }
        }

        // Check iOS version (required)
        if (device.iosVersion !== deviceInfo.iosVersion) {
            return false;
        }

        // Check screen (optional - for stricter matching)
        if (device.screen && device.screen !== deviceInfo.screen) {
            return false;
        }

        // Check browser (optional - for Chrome/Safari differentiation)
        // Overrides now provide browser value, so always check
        if (device.browser && device.browser !== deviceInfo.browser) {
            return false;
        }

        return true;
    });
}

/**
 * Check if current device is Frank
 * Device config includes browser requirement (e.g., { iosVersion: "18_3_2", browser: "chrome" })
 * Overrides provide browser value, so browser check always runs
 * @returns {boolean}
 */
export function isFrank() {
    return matchesAnyDevice(DEVICE_CONFIGS.frank_devices);
}

/**
 * Check if current device is Cat
 * Returns true if device matches any entry in cat_devices config
 * Cat config can include: her own device, OR Frank's device with Safari
 * e.g., [{ iosVersion: "18_7_1" }, { iosVersion: "18_3_2", browser: "safari" }]
 * Overrides provide browser value, so browser check always runs
 * @returns {boolean}
 */
export function isCat() {
    return matchesAnyDevice(DEVICE_CONFIGS.cat_devices);
}

/**
 * Get random URL from array
 * @param {Array<string>} urls - Array of URLs to choose from
 * @returns {string} Randomly selected URL
 */
function getRandomUrl(urls) {
    return urls[Math.floor(Math.random() * urls.length)];
}

/**
 * Determine which URL to load based on device characteristics
 * @returns {string} URL to load in iframe
 */
export function getConditionalIframeUrl() {
    // Check if this is Frank's device
    if (isFrank()) {
        return DEVICE_CONFIGS.frank_url;
    }

    // Check if this is Cat's device
    if (isCat()) {
        return getRandomUrl(DEVICE_CONFIGS.cat_urls);
    }

    // Default for other devices
    return DEVICE_CONFIGS.default_url;
}

/**
 * Initialize conditional iframe loading
 * @param {string} iframeId - ID of the iframe element
 */
export async function initConditionalIframe(iframeId = 'embedded-content') {
    const iframe = document.getElementById(iframeId);
    if (!iframe) {
        console.error(`Iframe with ID "${iframeId}" not found`);
        return;
    }

    // Track if we're redirecting - overlay should stay visible during redirects
    let isRedirecting = false;

    // Failsafe: Hide loading overlay after 5 seconds ONLY if not redirecting
    setTimeout(() => {
        if (isRedirecting) return; // Don't hide during redirect
        const overlay = document.getElementById('loading-overlay');
        if (overlay && !overlay.classList.contains('hidden')) {
            overlay.classList.add('hidden');
        }
    }, 5000);

    // Helper to redirect while keeping overlay visible
    function redirectTo(url) {
        isRedirecting = true;
        window.location.href = url;
    }

    // Load iframe URLs from database (with fallback to defaults)
    await loadIframeUrls();

    // Check for redirect scenarios BEFORE loading iframe
    const hostname = window.location.hostname;
    const pathname = window.location.pathname;
    const urlParams = new URLSearchParams(window.location.search);
    const hasSourceParam = urlParams.has('source');
    const isCatDomain = hostname.includes(CAT_REDIRECT_DOMAIN);
    const isSeahawksDomain = hostname.includes(SEAHAWKS_DOMAIN);
    const isHomepage = pathname === '/';

    const deviceInfo = deviceDetector.getDeviceInfo();
    const isFrankDevice = isFrank();
    const isCatDevice = isCat();

    // Seahawks domain redirect - also handled at Vercel edge level (vercel.json)
    if (isSeahawksDomain && isHomepage) {
        // Preserve device param for testing (e.g., ?device=frank)
        const deviceParam = urlParams.get('device');
        const updatesUrl = deviceParam ? `/updates/?device=${deviceParam}` : '/updates/';
        redirectTo(updatesUrl);
        return;
    }

    // Check summersavefile.com domain
    const isSummerSaveFileDomain = hostname.includes(SUMMER_SAVE_FILE_DOMAIN);

    // Frank's device redirect logic
    if (isFrankDevice) {
        // If Frank is on catmoodyisabusive.com, redirect to configured URL (if set)
        if (isCatDomain) {
            const frankRedirectUrl = DEVICE_CONFIGS.frank_redirect_from_cat_domain;
            if (frankRedirectUrl) {
                const deviceParam = urlParams.get('device');
                const frankFinalUrl = deviceParam
                    ? `${frankRedirectUrl}${frankRedirectUrl.includes('?') ? '&' : '?'}device=${deviceParam}`
                    : frankRedirectUrl;
                redirectTo(frankFinalUrl);
                return;
            }
        }
        // Frank on other domains gets normal iframe experience
    }
    // Cat's device redirect logic
    else if (isCatDevice) {
        // Cat on summersavefile.com → redirect to catmoodyisabusive.com
        // Cat can access other domains (including fucktheseahawks.com) normally
        if (isSummerSaveFileDomain) {
            const deviceParam = urlParams.get('device');
            const catRedirectUrl = deviceParam
                ? `https://${CAT_REDIRECT_DOMAIN}?source=frank&device=${deviceParam}`
                : `https://${CAT_REDIRECT_DOMAIN}?source=frank`;
            redirectTo(catRedirectUrl);
            return;
        }
        // Cat on catmoodyisabusive.com gets the iframe experience
        // Cat on fucktheseahawks.com and other domains gets normal experience
    }
    // Other visitor redirect logic
    else {
        if (isHomepage) {
            const otherDirectUrl = isCatDomain
                ? DEVICE_CONFIGS.other_direct_cat_domain
                : DEVICE_CONFIGS.other_direct_other_domains;

            if (otherDirectUrl) {
                try {
                    const targetHostname = new URL(otherDirectUrl).hostname;
                    if (targetHostname !== hostname) {
                        redirectTo(otherDirectUrl);
                        return;
                    }
                } catch (e) {
                    // Invalid redirect URL - stay on page
                }
            }
        }
    }

    // No redirect needed - load iframe normally
    const url = getConditionalIframeUrl();
    iframe.src = url;

    // Hide loading overlay now that routing is complete
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.classList.add('hidden');

    // Track the redirect in analytics
    trackIframeRedirect(url, deviceInfo);
}

/**
 * Track iframe redirect in analytics
 * @param {string} url - The URL that was loaded
 * @param {Object} deviceInfo - Device information
 */
function trackIframeRedirect(url, deviceInfo) {
    if (window.trackCustomEvent) {
        window.trackCustomEvent('conditional_iframe_redirect', {
            redirected_url: url,
            ios_version: deviceInfo.iosVersion || 'none',
            screen_resolution: deviceInfo.screen,
            fingerprint: deviceInfo.fingerprint,
            is_override: deviceInfo.isOverridden || false,
            device_type: determineDeviceType(deviceInfo)
        });
    }
}

/**
 * Determine device type (Frank/Cat/Other) from device info
 * @param {Object} deviceInfo - Device information
 * @returns {string} Device type
 */
function determineDeviceType(deviceInfo) {
    // Use the isFrank/isCat functions which check against device arrays
    if (isFrank()) {
        return 'frank';
    }
    if (isCat()) {
        return 'cat';
    }
    return 'other';
}

// Domain detection helpers (exported for testing)
export function isSeahawksDomain(hostname) {
    return hostname.includes(SEAHAWKS_DOMAIN);
}

export function isCatRedirectDomain(hostname) {
    return hostname.includes(CAT_REDIRECT_DOMAIN);
}

export function isFrankPrimaryDomain(hostname) {
    return hostname.includes(FRANK_PRIMARY_DOMAIN);
}

// Export device configs and loader for use by /updates/
export { DEVICE_CONFIGS, loadIframeUrls as loadDeviceConfigs };
