/**
 * Device Override Utility for Testing
 * Allows testing conditional iframe with fake device characteristics
 *
 * Usage:
 * - Add ?device=frank or ?device=cat to URL to test
 * - Add ?ios=18_3_2&screen=375x667 for custom device
 * - Add ?device=reset to clear override
 *
 * Note: Device presets derive from Supabase device_fingerprints (via generated config).
 * Screen dimensions are hardcoded since Supabase doesn't store screen data.
 */

import { DEVICE_CONFIG } from '../config/device-config.js';

export class DeviceOverride {
    constructor() {
        this.currentOverride = null; // Memory only - no persistence
        this.loadFromURL();
    }

    /**
     * Load device override from URL parameters
     * Only active for current page view - does NOT persist
     */
    loadFromURL() {
        const params = new URLSearchParams(window.location.search);

        // Check for preset device names
        const devicePreset = params.get('device');
        if (devicePreset) {
            if (devicePreset === 'reset') {
                this.clearOverride();
                console.log('Device override cleared');
                return;
            }

            // Presets derived from Supabase device_fingerprints (single source of truth)
            // Screen dimensions are hardcoded since Supabase doesn't store screen data
            const frankDevice = DEVICE_CONFIG.frank_devices[0] || {};
            const catDevice = DEVICE_CONFIG.cat_devices[0] || {};
            const presets = {
                'frank': { ...frankDevice, screen: '375x667' },
                'cat': { ...catDevice, screen: '414x896' },
                'cat-instagram': { ...catDevice, screen: '828x1792' }
            };

            if (presets[devicePreset]) {
                this.setOverride(presets[devicePreset]);
                console.log(`Device override set to: ${devicePreset}`, presets[devicePreset]);
            }
        }

        // Check for custom iOS and screen
        const ios = params.get('ios');
        const screen = params.get('screen');
        if (ios && screen) {
            this.setOverride({ iosVersion: ios, screen: screen });
            console.log('Custom device override set:', { ios, screen });
        }
    }

    /**
     * Set device override (memory only - current page view)
     */
    setOverride(characteristics) {
        this.currentOverride = characteristics;
    }

    /**
     * Get device override
     */
    getOverride() {
        return this.currentOverride;
    }

    /**
     * Clear device override
     */
    clearOverride() {
        this.currentOverride = null;
    }

    /**
     * Check if override is active
     */
    isActive() {
        return !!this.currentOverride;
    }
}

// Create singleton instance
export const deviceOverride = new DeviceOverride();

// Show override status in console
if (deviceOverride.isActive()) {
    console.log('🔧 DEVICE OVERRIDE ACTIVE:', deviceOverride.getOverride());
    console.log('To reset: add ?device=reset to URL');
}
