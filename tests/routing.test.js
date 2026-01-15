/**
 * Tests for Device Routing Logic (js/conditional-iframe.js)
 *
 * Tests the device identification and domain detection logic.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock device-detector
vi.mock('../js/device-detector.js', () => ({
    deviceDetector: {
        getDeviceInfo: vi.fn(),
        isChrome: vi.fn(() => true) // Default to Chrome for Frank tests
    }
}));

// Mock supabase-config with DEVICE_DEFAULTS export
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn(() => Promise.resolve(null))
    },
    DEVICE_DEFAULTS: {
        frank_devices: [{ iosVersion: '18_3_2' }],
        cat_devices: [{ iosVersion: '18_7_1' }],
        frank_url: 'https://franklisk.shubadub.com',
        cat_urls: ['https://example.com/cat-resource'],
        default_url: 'https://franklisk.shubadub.com'
    }
}));

describe('Device Identification', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        // Reset isChrome to return true by default (Frank uses Chrome)
        deviceDetector.isChrome.mockReturnValue(true);
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('isFrank returns true for matching iOS version', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(true);
    });

    it('isFrank returns false for non-matching iOS version', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '17_0_0',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('isFrank returns false when using Safari (not Chrome) on real device', () => {
        // Frank's device but not Chrome - should fail (Cat using Safari on Frank's phone)
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true,
            isOverridden: false  // Real device, not override
        });
        deviceDetector.isChrome.mockReturnValue(false);

        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('isFrank returns true when using Chrome on Frank device', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true,
            isOverridden: false
        });
        deviceDetector.isChrome.mockReturnValue(true);

        expect(conditionalIframe.isFrank()).toBe(true);
    });

    it('isFrank returns true with device override even without Chrome (for testing)', () => {
        // When using ?device=frank, Chrome check is bypassed
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true,
            isOverridden: true  // Device override active
        });
        deviceDetector.isChrome.mockReturnValue(false);  // Not Chrome

        expect(conditionalIframe.isFrank()).toBe(true);  // Still returns true!
    });

    it('isCat returns true for matching iOS version', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            isIOS: true
        });

        expect(conditionalIframe.isCat()).toBe(true);
    });

    it('isCat returns false for Frank device using Chrome', () => {
        // Frank's device with Chrome = Frank, not Cat
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true,
            isOverridden: false
        });
        deviceDetector.isChrome.mockReturnValue(true);

        expect(conditionalIframe.isCat()).toBe(false);
    });

    it('isCat returns true for Frank device using Safari (Cat borrowing phone)', () => {
        // Frank's device with Safari = Cat using his phone
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true,
            isOverridden: false
        });
        deviceDetector.isChrome.mockReturnValue(false);  // Safari

        expect(conditionalIframe.isCat()).toBe(true);
    });

    it('isCat returns false for Frank device using Safari when override active (testing)', () => {
        // Device override should bypass Safari=Cat logic for testing
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true,
            isOverridden: true  // Testing mode
        });
        deviceDetector.isChrome.mockReturnValue(false);

        expect(conditionalIframe.isCat()).toBe(false);
    });
});

describe('URL Routing', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        // Reset isChrome to return true by default (Frank uses Chrome)
        deviceDetector.isChrome.mockReturnValue(true);
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('Frank device gets frank_url', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true
        });

        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });

    it('Cat device gets a cat_url', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            isIOS: true
        });

        const url = conditionalIframe.getConditionalIframeUrl();
        expect(url).not.toBe('https://franklisk.shubadub.com');
        expect(url).toMatch(/^https?:\/\//);
    });
});

describe('Domain Detection', () => {
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        detectorModule.deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: null,
            isIOS: false
        });
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('isSeahawksDomain correctly identifies fucktheseahawks.com', () => {
        expect(conditionalIframe.isSeahawksDomain('fucktheseahawks.com')).toBe(true);
        expect(conditionalIframe.isSeahawksDomain('www.fucktheseahawks.com')).toBe(true);
        expect(conditionalIframe.isSeahawksDomain('franklisk.com')).toBe(false);
    });

    it('isFrankPrimaryDomain correctly identifies franklisk.com', () => {
        expect(conditionalIframe.isFrankPrimaryDomain('franklisk.com')).toBe(true);
        expect(conditionalIframe.isFrankPrimaryDomain('www.franklisk.com')).toBe(true);
        expect(conditionalIframe.isFrankPrimaryDomain('fucktheseahawks.com')).toBe(false);
    });
});
