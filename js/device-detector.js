/**
 * Client-Side Device Detector
 * Detects device characteristics for conditional content rendering
 * Used to show different content based on device (Frank vs Cat)
 */

import { deviceOverride } from './device-override.js';

export class DeviceDetector {
    constructor() {
        // Check for override first (for testing)
        const override = deviceOverride.getOverride();

        if (override) {
            // Use override values
            this.userAgent = navigator.userAgent;
            this.screen = {
                width: parseInt(override.screen.split('x')[0]),
                height: parseInt(override.screen.split('x')[1])
            };
            this.iosVersion = override.iosVersion;
            this.screenResolution = override.screen;
            this.browserOverride = override.browser || null; // Use browser from override if provided
            this.fingerprint = this.generateFingerprint();
            this.isOverridden = true;
            console.log('🔧 Using device override:', { iosVersion: this.iosVersion, screen: this.screenResolution, browser: this.browserOverride });
        } else {
            // Use actual device characteristics
            this.userAgent = navigator.userAgent;
            this.screen = {
                width: window.screen.width,
                height: window.screen.height
            };
            this.iosVersion = this.parseIOSVersion();
            this.screenResolution = `${this.screen.width}x${this.screen.height}`;
            this.browserOverride = null; // No override - will parse from userAgent
            this.fingerprint = this.generateFingerprint();
            this.isOverridden = false;
        }
    }

    /**
     * Parse iOS version from user agent
     * @returns {string|null} iOS version like "18_3_2" or null if not iOS
     */
    parseIOSVersion() {
        const match = this.userAgent.match(/iPhone OS (\d+)[_.](\d+)(?:[_.](\d+))?/);
        if (match) {
            const major = match[1];
            const minor = match[2];
            const patch = match[3] || '0';
            return `${major}_${minor}_${patch}`;
        }
        return null;
    }

    /**
     * Generate device fingerprint
     * @returns {string} Unique fingerprint key
     */
    generateFingerprint() {
        return `${this.iosVersion || 'no-ios'}_${this.screenResolution}`;
    }

    /**
     * Check if this device matches specific characteristics
     * @param {Object} characteristics - Device characteristics to match
     * @param {string} characteristics.iosVersion - iOS version to match (e.g., "18_3_2")
     * @param {string} characteristics.screen - Screen resolution to match (e.g., "375x667")
     * @returns {boolean} True if device matches
     */
    matches(characteristics) {
        if (characteristics.iosVersion && this.iosVersion !== characteristics.iosVersion) {
            return false;
        }
        if (characteristics.screen && this.screenResolution !== characteristics.screen) {
            return false;
        }
        return true;
    }

    /**
     * Check if device is iOS
     * @returns {boolean}
     */
    isIOS() {
        return this.iosVersion !== null;
    }

    /**
     * Check if browser is Chrome (on iOS uses CriOS identifier)
     * Used to add extra layer of security for Frank detection
     * @returns {boolean}
     */
    isChrome() {
        // CriOS = Chrome on iOS, Chrome = Chrome on desktop
        return this.userAgent.includes('CriOS') ||
               (this.userAgent.includes('Chrome') && !this.userAgent.includes('Edg'));
    }

    /**
     * Get browser name for device matching
     * Uses override browser if set, otherwise parses from userAgent
     * @returns {string} 'chrome', 'safari', or 'other'
     */
    getBrowser() {
        // Use browser from override if available
        if (this.browserOverride) {
            return this.browserOverride;
        }
        if (this.isChrome()) {
            return 'chrome';
        }
        // Safari on iOS (but not Chrome which also contains Safari)
        if (this.userAgent.includes('Safari') && !this.userAgent.includes('CriOS') && !this.userAgent.includes('Chrome')) {
            return 'safari';
        }
        return 'other';
    }

    /**
     * Get formatted iOS version for display
     * @returns {string} Formatted version like "18.3.2" or "N/A"
     */
    getFormattedIOSVersion() {
        if (!this.iosVersion) {return 'N/A';}
        return this.iosVersion.replace(/_/g, '.');
    }

    /**
     * Get all device info
     * @returns {Object} Device information
     */
    getDeviceInfo() {
        return {
            userAgent: this.userAgent,
            iosVersion: this.iosVersion,
            formattedIOSVersion: this.getFormattedIOSVersion(),
            screen: this.screenResolution,
            fingerprint: this.fingerprint,
            isIOS: this.isIOS(),
            isChrome: this.isChrome(),
            browser: this.getBrowser(),
            isOverridden: this.isOverridden || false
        };
    }
}

// Create a singleton instance for easy access
export const deviceDetector = new DeviceDetector();

// Export for backward compatibility
export default DeviceDetector;
