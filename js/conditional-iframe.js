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
import supabaseConfig from './supabase-config.js';

// Domain configuration
const CAT_REDIRECT_DOMAIN = 'catmoodyisabusive.com';
const FRANK_PRIMARY_DOMAIN = 'franklisk.com';
const SEAHAWKS_DOMAIN = 'fucktheseahawks.com';

// Default configuration for device-specific URLs
// These are used as fallback if database is unavailable
const DEFAULT_DEVICE_CONFIGS = {
    // Device arrays - each person can have multiple devices (for testing)
    // Devices with 'expires' field are temporary test devices
    frank_devices: [
        { iosVersion: '18_3_2', screen: '375x667' }  // Frank's iPhone SE/8/7
    ],
    cat_devices: [
        { iosVersion: '18_7_1', screen: '414x896' }  // Cat's iPhone XR/11
    ],
    // URLs
    frank_url: 'https://franklisk.shubadub.com',
    cat_urls: [
        'https://respectphoneline.org.uk/resources/resources-for-perpetrators/self-help-guide-for-heterosexual-women-using-abusive-behaviours-in-intimate-relationships/',
        'https://ecr.umbc.edu/wp-content/uploads/sites/609/2021/06/Gender-Neutral-Power-and-Control-Wheel.pdf',
        'https://safety.utk.edu/police/wp-content/uploads/sites/2/2013/01/Signs-to-Look-for-in-an-Abusive-Personality.pdf',
        'https://transformharm.org/ca_resource/9-ways-to-be-accountable-when-youve-been-abusive/',
        'https://www.ananiasfoundation.org/reconciliation-after-domestic-violence/',
        'https://mankind.org.uk/wp-content/uploads/2021/07/Male-Victims-of-Coercive-Control-2021-Summary.pdf',
        'https://www.bexleydomesticabuseservices.org.uk/am-i-an-abuser/',
        'https://www.waypointservices.org/what-we-do/domestic-violence-victim-services/10-red-flags-domestic-or-dating-violence-1',
        'https://youtu.be/CTFiP6jBVvo?si=zQ-QglWnu4tm4XHW',
        'https://www.gottman.com/blog/the-four-horsemen-recognizing-criticism-contempt-defensiveness-and-stonewalling/'
    ],
    default_url: 'https://franklisk.shubadub.com'
};

// Active configuration (loaded from database or defaults)
let DEVICE_CONFIGS = { ...DEFAULT_DEVICE_CONFIGS };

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

        console.log('📦 loadIframeUrls - Database response:', { data, error });

        if (!error && data?.setting_value) {
            const settings = data.setting_value;
            console.log('📦 loadIframeUrls - Settings from DB:', settings);

            // Load device arrays (for test device support)
            if (settings.frank_devices && Array.isArray(settings.frank_devices)) {
                DEVICE_CONFIGS.frank_devices = settings.frank_devices;
                console.log('📦 Loaded frank_devices:', settings.frank_devices);
            }
            if (settings.cat_devices && Array.isArray(settings.cat_devices)) {
                DEVICE_CONFIGS.cat_devices = settings.cat_devices;
                console.log('📦 Loaded cat_devices:', settings.cat_devices);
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
                console.log('📦 Loaded other_direct_cat_domain:', settings.other_direct_cat_domain);
            }
            // Load redirect URL for other visitors on other domains
            if (settings.other_direct_other_domains) {
                DEVICE_CONFIGS.other_direct_other_domains = settings.other_direct_other_domains;
                console.log('📦 Loaded other_direct_other_domains:', settings.other_direct_other_domains);
            }
            // Load Frank's redirect from catmoodyisabusive.com
            if (settings.frank_redirect_from_cat_domain) {
                DEVICE_CONFIGS.frank_redirect_from_cat_domain = settings.frank_redirect_from_cat_domain;
                console.log('📦 Loaded frank_redirect_from_cat_domain:', settings.frank_redirect_from_cat_domain);
            }

            console.log('✅ Loaded iframe URLs and device configs from database');
        } else {
            console.log('⚠️ No iframe_urls settings found in database, using defaults');
        }
    } catch (error) {
        console.log('❌ Error loading iframe URLs from database:', error);
        console.log('Using default iframe URLs (database unavailable)');
    }
}

/**
 * Check if current device matches any device in an array
 * Filters out expired test devices
 * @param {Array} deviceArray - Array of device configs
 * @returns {boolean} True if current device matches any non-expired device in array
 */
function matchesAnyDevice(deviceArray) {
    if (!deviceArray || !Array.isArray(deviceArray)) {
        console.log('🔎 matchesAnyDevice: No valid device array provided');
        return false;
    }

    const deviceInfo = deviceDetector.getDeviceInfo();
    const now = new Date();

    console.log('🔎 matchesAnyDevice - Checking current device:', {
        iosVersion: deviceInfo.iosVersion,
        screen: deviceInfo.screen
    });
    console.log('🔎 matchesAnyDevice - Against array:', deviceArray);

    const result = deviceArray.some(device => {
        // Skip expired test devices
        if (device.expires) {
            const expiresDate = new Date(device.expires);
            if (expiresDate < now) {
                console.log('🔎 matchesAnyDevice - Skipping expired device:', device);
                return false;
            }
        }
        // Check if iOS version and screen match
        const matches = device.iosVersion === deviceInfo.iosVersion &&
               device.screen === deviceInfo.screen;
        console.log('🔎 matchesAnyDevice - Comparing:', {
            deviceInArray: device,
            currentDevice: { iosVersion: deviceInfo.iosVersion, screen: deviceInfo.screen },
            matches
        });
        return matches;
    });

    console.log('🔎 matchesAnyDevice - Final result:', result);
    return result;
}

/**
 * Check if current device is Frank
 * @returns {boolean}
 */
export function isFrank() {
    return matchesAnyDevice(DEVICE_CONFIGS.frank_devices);
}

/**
 * Check if current device is Cat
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
    const device = deviceDetector.getDeviceInfo();

    // Check if this is Frank's device
    if (isFrank()) {
        console.log('Detected Frank\'s device - loading blog');
        return DEVICE_CONFIGS.frank_url;
    }

    // Check if this is Cat's device
    if (isCat()) {
        const randomUrl = getRandomUrl(DEVICE_CONFIGS.cat_urls);
        console.log('Detected Cat\'s device - loading random URL:', randomUrl);
        return randomUrl;
    }

    // Default for other devices
    console.log('Unknown device - loading default URL');
    console.log('Device info:', device);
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

    // DEBUG: Log all decision variables
    const deviceInfo = deviceDetector.getDeviceInfo();
    const isFrankDevice = isFrank();
    const isCatDevice = isCat();

    console.log('🔍 REDIRECT DEBUG - Decision Variables:', {
        hostname,
        pathname,
        hasSourceParam,
        isCatDomain,
        isSeahawksDomain,
        isHomepage,
        isFrankDevice,
        isCatDevice,
        deviceInfo: {
            iosVersion: deviceInfo.iosVersion,
            screen: deviceInfo.screen
        }
    });

    console.log('🔍 REDIRECT DEBUG - Loaded configs:', {
        frank_devices: DEVICE_CONFIGS.frank_devices,
        cat_devices: DEVICE_CONFIGS.cat_devices,
        frank_redirect_from_cat_domain: DEVICE_CONFIGS.frank_redirect_from_cat_domain,
        other_direct_cat_domain: DEVICE_CONFIGS.other_direct_cat_domain,
        other_direct_other_domains: DEVICE_CONFIGS.other_direct_other_domains,
        default_url: DEVICE_CONFIGS.default_url
    });

    // Cat's device redirect logic
    if (isCatDevice) {
        console.log('🐱 Device detected as CAT');

        // If Cat is on any domain OTHER than catmoodyisabusive.com, redirect there
        if (!isCatDomain) {
            console.log(`🐱 BRANCH: Cat on non-${CAT_REDIRECT_DOMAIN} domain → redirecting`);
            // Preserve device override param for cross-origin testing
            const deviceParam = urlParams.get('device');
            const redirectUrl = deviceParam
                ? `https://${CAT_REDIRECT_DOMAIN}?source=frank&device=${deviceParam}`
                : `https://${CAT_REDIRECT_DOMAIN}?source=frank`;
            console.log('🐱 Redirect URL:', redirectUrl);
            window.location.href = redirectUrl;
            return;
        }

        // Cat on catmoodyisabusive.com always gets the iframe experience
        // (rotating URLs + banner, regardless of entry point)
        console.log(`🐱 Cat on ${CAT_REDIRECT_DOMAIN} → loading iframe with rotating URLs`);
    }
    // Frank's device redirect logic
    else if (isFrankDevice) {
        console.log('👤 Device detected as FRANK');

        // If Frank is on catmoodyisabusive.com, redirect to configured URL (if set)
        if (isCatDomain) {
            const frankRedirectUrl = DEVICE_CONFIGS.frank_redirect_from_cat_domain;
            if (frankRedirectUrl) {
                console.log(`👤 BRANCH: Frank on ${CAT_REDIRECT_DOMAIN} → redirecting to ${frankRedirectUrl}`);
                // Preserve device override param for cross-origin testing
                const deviceParam = urlParams.get('device');
                const redirectUrl = deviceParam
                    ? `${frankRedirectUrl}${frankRedirectUrl.includes('?') ? '&' : '?'}device=${deviceParam}`
                    : frankRedirectUrl;
                window.location.href = redirectUrl;
                return;
            }
            console.log('👤 No Frank redirect configured - staying on catmoodyisabusive.com');
        }

        // Frank on fucktheseahawks.com gets normal iframe experience
        if (isSeahawksDomain) {
            console.log(`🏈 BRANCH: Frank on ${SEAHAWKS_DOMAIN} → loading iframe normally`);
        }

        console.log('👤 BRANCH: Frank on current domain → loading iframe normally');
    }
    // Other visitor redirect logic - Seahawks domain special handling
    else if (isSeahawksDomain && isHomepage) {
        console.log(`🏈 Device detected as OTHER on ${SEAHAWKS_DOMAIN}`);
        // Redirect other visitors to the Seahawks decoy blog
        console.log('🏈 BRANCH: Other visitor on Seahawks domain → redirecting to decoy blog');
        window.location.href = '/seahawks/';
        return;
    }
    // Other visitor redirect logic - non-Seahawks domains
    else {
        console.log('👤 Device detected as OTHER (not Frank or Cat)');

        // On homepage, optionally redirect based on which domain they're on
        if (isHomepage) {
            // Choose the correct redirect URL based on current domain
            const otherDirectUrl = isCatDomain
                ? DEVICE_CONFIGS.other_direct_cat_domain
                : DEVICE_CONFIGS.other_direct_other_domains;

            console.log('👤 Checking redirect for domain:', hostname);
            console.log('👤 isCatDomain:', isCatDomain);
            console.log('👤 Applicable redirect URL:', otherDirectUrl || 'none set');

            if (otherDirectUrl) {
                try {
                    const targetHostname = new URL(otherDirectUrl).hostname;
                    if (targetHostname !== hostname) {
                        console.log('👤 BRANCH: Other visitor → redirecting');
                        console.log('👤 Redirect URL:', otherDirectUrl);
                        window.location.href = otherDirectUrl;
                        return;
                    }
                    console.log('👤 Redirect URL is same domain - staying on page');
                } catch (e) {
                    console.log('👤 Invalid redirect URL - staying on page');
                }
            } else {
                console.log('👤 No redirect URL configured for this domain - staying on page');
            }
        }

        console.log('👤 BRANCH: Other visitor → loading iframe normally');
    }

    // No redirect needed - load iframe normally
    const url = getConditionalIframeUrl();
    iframe.src = url;

    console.log('✅ Conditional iframe initialized:', {
        device: deviceInfo,
        url: url
    });

    // Track the redirect in analytics
    trackIframeRedirect(url, deviceInfo);
}

/**
 * Track iframe redirect in analytics
 * @param {string} url - The URL that was loaded
 * @param {Object} deviceInfo - Device information
 */
function trackIframeRedirect(url, deviceInfo) {
    // Use the global analytics tracker if available
    if (window.trackCustomEvent) {
        window.trackCustomEvent('conditional_iframe_redirect', {
            redirected_url: url,
            ios_version: deviceInfo.iosVersion || 'none',
            screen_resolution: deviceInfo.screen,
            fingerprint: deviceInfo.fingerprint,
            is_override: deviceInfo.isOverridden || false,
            device_type: determineDeviceType(deviceInfo)
        });

        console.log('📊 Tracked iframe redirect:', { url, device: deviceInfo.fingerprint });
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

// Export device configs for easy updating
export { DEVICE_CONFIGS };
