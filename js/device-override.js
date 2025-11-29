/**
 * Device Override Utility for Testing
 * Allows testing conditional iframe with fake device characteristics
 *
 * Usage:
 * - Add ?device=frank or ?device=cat to URL to test
 * - Add ?ios=18_3_2&screen=375x667 for custom device
 * - Add ?device=reset to clear override
 */

export class DeviceOverride {
    constructor() {
        this.storageKey = 'device_override';
        this.loadFromURL();
    }

    /**
     * Load device override from URL parameters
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

            const presets = {
                'frank': { iosVersion: '18_3_2', screen: '375x667' },
                'cat': { iosVersion: '18_7_1', screen: '414x896' },
                'cat-instagram': { iosVersion: '18_7_1', screen: '828x1792' }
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
     * Set device override
     */
    setOverride(characteristics) {
        sessionStorage.setItem(this.storageKey, JSON.stringify(characteristics));
    }

    /**
     * Get device override
     */
    getOverride() {
        const override = sessionStorage.getItem(this.storageKey);
        return override ? JSON.parse(override) : null;
    }

    /**
     * Clear device override
     */
    clearOverride() {
        sessionStorage.removeItem(this.storageKey);
    }

    /**
     * Check if override is active
     */
    isActive() {
        return !!this.getOverride();
    }
}

// Create singleton instance
export const deviceOverride = new DeviceOverride();

// Show override status in console
if (deviceOverride.isActive()) {
    console.log('🔧 DEVICE OVERRIDE ACTIVE:', deviceOverride.getOverride());
    console.log('To reset: add ?device=reset to URL');
}
