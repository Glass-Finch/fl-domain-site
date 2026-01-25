/**
 * Device Utilities - Parse device characteristics from session data
 * Lightweight utility for extracting iOS version and creating device fingerprints
 */

/**
 * Parse iOS version from user agent string
 * @param {string} userAgent - The user agent string
 * @returns {string|null} iOS version like "18_3_2" or null if not iOS
 */
export function parseIOSVersion(userAgent) {
    if (!userAgent) {return null;}

    // Look for "iPhone OS X_Y_Z" or "iPhone OS X_Y" pattern
    const match = userAgent.match(/iPhone OS (\d+)[_.](\d+)(?:[_.](\d+))?/);

    if (match) {
        const major = match[1];
        const minor = match[2];
        const patch = match[3] || '0';
        return `${major}_${minor}_${patch}`;
    }

    return null;
}

/**
 * Get device fingerprint from session data
 * @param {Object} session - Session object with user_agent and screen_resolution
 * @returns {Object} Device fingerprint with ios_version, screen, and fingerprint key
 */
export function getDeviceFingerprint(session) {
    const iosVersion = parseIOSVersion(session.user_agent);
    const screen = session.screen_resolution || 'unknown';

    // Create a unique fingerprint key
    const fingerprintKey = `${iosVersion || 'no-ios'}_${screen}`;

    return {
        ios_version: iosVersion,
        screen: screen,
        fingerprint_key: fingerprintKey,
        has_ios: !!iosVersion
    };
}

/**
 * Check if two sessions have matching device fingerprints
 * @param {Object} session1 - First session
 * @param {Object} session2 - Second session
 * @returns {boolean} True if fingerprints match
 */
export function deviceFingerprintsMatch(session1, session2) {
    const fp1 = getDeviceFingerprint(session1);
    const fp2 = getDeviceFingerprint(session2);
    return fp1.fingerprint_key === fp2.fingerprint_key;
}

/**
 * Format iOS version for display
 * @param {string} iosVersion - iOS version like "18_3_2"
 * @returns {string} Formatted version like "18.3.2"
 */
export function formatIOSVersion(iosVersion) {
    if (!iosVersion) {return 'N/A';}
    return iosVersion.replace(/_/g, '.');
}
