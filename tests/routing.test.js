/**
 * Tests for core device routing logic
 *
 * Tests the critical paths:
 * 1. Device identification (Frank vs Cat vs unknown)
 * 2. URL routing based on device
 * 3. Domain-specific routing (Seahawks, Cat domain, Frank domain)
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Device defaults that match actual production config
const MOCK_DEVICE_DEFAULTS = {
    frank_devices: [
        { iosVersion: '18_3_2' }
    ],
    cat_devices: [
        { iosVersion: '18_7_1' }
    ],
    frank_url: 'https://franklisk.shubadub.com',
    cat_urls: [
        'https://example.com/cat-resource-1',
        'https://example.com/cat-resource-2'
    ],
    default_url: 'https://franklisk.shubadub.com'
};

// Mock device-detector before importing conditional-iframe
vi.mock('../js/device-detector.js', () => ({
    deviceDetector: {
        getDeviceInfo: vi.fn()
    }
}));

// Mock supabase-config with DEVICE_DEFAULTS export
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn(() => Promise.resolve({
            from: () => ({
                select: () => ({
                    eq: () => ({
                        single: () => Promise.resolve({ data: null, error: null })
                    })
                })
            })
        }))
    },
    DEVICE_DEFAULTS: {
        frank_devices: [{ iosVersion: '18_3_2' }],
        cat_devices: [{ iosVersion: '18_7_1' }],
        frank_url: 'https://franklisk.shubadub.com',
        cat_urls: [
            'https://example.com/cat-resource-1',
            'https://example.com/cat-resource-2'
        ],
        default_url: 'https://franklisk.shubadub.com'
    }
}));

describe('Device Routing', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();

        // Re-import mocks fresh
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;

        // Import fresh module for each test
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    describe('Device Identification', () => {
        it('correctly identifies Frank device by iOS version 18_3_2', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_3_2',
                screen: '375x667',
                fingerprint: '18_3_2_375x667',
                isIOS: true
            });

            expect(conditionalIframe.isFrank()).toBe(true);
            expect(conditionalIframe.isCat()).toBe(false);
        });

        it('correctly identifies Cat device by iOS version 18_7_1', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_7_1',
                screen: '414x896',
                fingerprint: '18_7_1_414x896',
                isIOS: true
            });

            expect(conditionalIframe.isFrank()).toBe(false);
            expect(conditionalIframe.isCat()).toBe(true);
        });

        it('unknown iOS device is neither Frank nor Cat', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '17_0_0',
                screen: '320x480',
                fingerprint: '17_0_0_320x480',
                isIOS: true
            });

            expect(conditionalIframe.isFrank()).toBe(false);
            expect(conditionalIframe.isCat()).toBe(false);
        });

        it('non-iOS device is neither Frank nor Cat', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: null,
                screen: '1920x1080',
                fingerprint: 'no-ios_1920x1080',
                isIOS: false
            });

            expect(conditionalIframe.isFrank()).toBe(false);
            expect(conditionalIframe.isCat()).toBe(false);
        });

        it('iOS version alone determines device identity (screen is secondary)', () => {
            // Frank's iOS version with different screen should still be Frank
            // (based on current config that only checks iosVersion)
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_3_2',
                screen: '414x896', // Cat's screen resolution
                fingerprint: '18_3_2_414x896',
                isIOS: true
            });

            // This depends on whether screen is checked - current config only checks iosVersion
            expect(conditionalIframe.isFrank()).toBe(true);
        });
    });

    describe('URL Routing', () => {
        it('Frank device routes to franklisk.shubadub.com', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_3_2',
                screen: '375x667',
                fingerprint: '18_3_2_375x667',
                isIOS: true
            });

            expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
        });

        it('Cat device routes to a Cat URL (random from array)', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_7_1',
                screen: '414x896',
                fingerprint: '18_7_1_414x896',
                isIOS: true
            });

            const url = conditionalIframe.getConditionalIframeUrl();
            // Should NOT be Frank's URL
            expect(url).not.toBe('https://franklisk.shubadub.com');
            // Should be a valid URL
            expect(url).toMatch(/^https?:\/\//);
        });

        it('unknown device routes to default URL', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '17_0_0',
                screen: '320x480',
                fingerprint: '17_0_0_320x480',
                isIOS: true
            });

            expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
        });

        it('non-iOS device routes to default URL', () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: null,
                screen: '1920x1080',
                fingerprint: 'no-ios_1920x1080',
                isIOS: false
            });

            expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
        });
    });

    describe('Config Structure', () => {
        it('DEVICE_CONFIGS exports expected structure', () => {
            expect(conditionalIframe.DEVICE_CONFIGS).toBeDefined();
            expect(conditionalIframe.DEVICE_CONFIGS.frank_devices).toBeInstanceOf(Array);
            expect(conditionalIframe.DEVICE_CONFIGS.cat_devices).toBeInstanceOf(Array);
            expect(conditionalIframe.DEVICE_CONFIGS.frank_url).toBe('https://franklisk.shubadub.com');
            expect(conditionalIframe.DEVICE_CONFIGS.cat_urls).toBeInstanceOf(Array);
            expect(conditionalIframe.DEVICE_CONFIGS.cat_urls.length).toBeGreaterThan(0);
        });

        it('frank_devices array contains iOS version config', () => {
            expect(conditionalIframe.DEVICE_CONFIGS.frank_devices[0]).toHaveProperty('iosVersion');
        });

        it('cat_devices array contains iOS version config', () => {
            expect(conditionalIframe.DEVICE_CONFIGS.cat_devices[0]).toHaveProperty('iosVersion');
        });
    });
});

describe('Domain Detection', () => {
    let conditionalIframe;
    let deviceDetector;

    beforeEach(async () => {
        vi.resetModules();

        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: null,
            screen: '1920x1080',
            fingerprint: 'no-ios_1920x1080',
            isIOS: false
        });

        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('isSeahawksDomain returns true for fucktheseahawks.com', () => {
        expect(conditionalIframe.isSeahawksDomain('fucktheseahawks.com')).toBe(true);
    });

    it('isSeahawksDomain returns true for www.fucktheseahawks.com', () => {
        expect(conditionalIframe.isSeahawksDomain('www.fucktheseahawks.com')).toBe(true);
    });

    it('isSeahawksDomain returns false for franklisk.com', () => {
        expect(conditionalIframe.isSeahawksDomain('franklisk.com')).toBe(false);
    });

    it('isCatRedirectDomain returns true for catmoodyisabusive.com', () => {
        expect(conditionalIframe.isCatRedirectDomain('catmoodyisabusive.com')).toBe(true);
    });

    it('isCatRedirectDomain returns false for franklisk.com', () => {
        expect(conditionalIframe.isCatRedirectDomain('franklisk.com')).toBe(false);
    });

    it('isFrankPrimaryDomain returns true for franklisk.com', () => {
        expect(conditionalIframe.isFrankPrimaryDomain('franklisk.com')).toBe(true);
    });

    it('isFrankPrimaryDomain returns true for www.franklisk.com', () => {
        expect(conditionalIframe.isFrankPrimaryDomain('www.franklisk.com')).toBe(true);
    });

    it('isFrankPrimaryDomain returns false for fucktheseahawks.com', () => {
        expect(conditionalIframe.isFrankPrimaryDomain('fucktheseahawks.com')).toBe(false);
    });
});

describe('Test Device Expiration', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('expired test device is not recognized as Frank', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '16_0_0', // A test device iOS version
            screen: '375x667',
            fingerprint: '16_0_0_375x667',
            isIOS: true
        });

        // Even with matching iosVersion, the default config only has 18_3_2
        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('expired test device is not recognized as Cat', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '15_0_0', // An old test device
            screen: '414x896',
            fingerprint: '15_0_0_414x896',
            isIOS: true
        });

        expect(conditionalIframe.isCat()).toBe(false);
    });

    it('non-array device config returns false for isFrank', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            screen: '375x667',
            fingerprint: '18_3_2_375x667',
            isIOS: true
        });

        // Temporarily corrupt the config
        const originalFrankDevices = conditionalIframe.DEVICE_CONFIGS.frank_devices;
        conditionalIframe.DEVICE_CONFIGS.frank_devices = null;

        expect(conditionalIframe.isFrank()).toBe(false);

        // Restore
        conditionalIframe.DEVICE_CONFIGS.frank_devices = originalFrankDevices;
    });
});

describe('Screen Resolution Matching', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('device with matching iOS but no screen requirement matches', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            screen: '999x999', // Different screen
            fingerprint: '18_3_2_999x999',
            isIOS: true
        });

        // Default config only checks iosVersion, not screen
        expect(conditionalIframe.isFrank()).toBe(true);
    });

    it('device with both iOS and screen configured requires both to match', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            screen: '375x667',
            fingerprint: '18_3_2_375x667',
            isIOS: true
        });

        // Add screen requirement to config
        const originalConfig = [...conditionalIframe.DEVICE_CONFIGS.frank_devices];
        conditionalIframe.DEVICE_CONFIGS.frank_devices = [
            { iosVersion: '18_3_2', screen: '375x667' }
        ];

        expect(conditionalIframe.isFrank()).toBe(true);

        // Now test with mismatched screen
        conditionalIframe.DEVICE_CONFIGS.frank_devices = [
            { iosVersion: '18_3_2', screen: '414x896' }
        ];

        expect(conditionalIframe.isFrank()).toBe(false);

        // Restore
        conditionalIframe.DEVICE_CONFIGS.frank_devices = originalConfig;
    });
});

describe('Default URL Behavior', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('returns default URL when no device matches', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '12_0_0', // Old unknown iOS
            screen: '100x100',
            fingerprint: '12_0_0_100x100',
            isIOS: true
        });

        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });

    it('frank_url is used when Frank device detected', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            screen: '375x667',
            fingerprint: '18_3_2_375x667',
            isIOS: true
        });

        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });
});