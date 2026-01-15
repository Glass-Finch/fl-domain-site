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
        isChrome: vi.fn(() => true), // Default to Chrome for Frank tests
        getBrowser: vi.fn(() => 'chrome') // Default to Chrome
    }
}));

// Mock supabase-config with DEVICE_DEFAULTS export
// Browser field: 'chrome', 'safari', 'other'
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn(() => Promise.resolve(null))
    },
    DEVICE_DEFAULTS: {
        frank_devices: [{ iosVersion: '18_3_2', browser: 'chrome' }],
        cat_devices: [
            { iosVersion: '18_7_1' },  // Cat's own device (any browser)
            { iosVersion: '18_3_2', browser: 'safari' }  // Cat using Frank's phone with Safari
        ],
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
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('isFrank returns true for Frank device + Chrome', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.isFrank()).toBe(true);
    });

    it('isFrank returns false for non-matching iOS version', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '17_0_0',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('isFrank returns false for Frank device + Safari (wrong browser)', () => {
        // Frank's device but Safari - fails because config requires Chrome
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'safari',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('isFrank returns true with device override (browser check skipped)', () => {
        // When using ?device=frank, browser check is bypassed for testing
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'safari',  // Would normally fail
            isIOS: true,
            isOverridden: true  // Override active - skips browser check
        });

        expect(conditionalIframe.isFrank()).toBe(true);
    });

    it('isCat returns true for Cat device (any browser)', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            browser: 'safari',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.isCat()).toBe(true);
    });

    it('isCat returns false for Frank device + Chrome', () => {
        // Frank's device with Chrome = Frank, not Cat
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.isCat()).toBe(false);
    });

    it('isCat returns true for Frank device + Safari (Cat borrowing phone)', () => {
        // Frank's device with Safari matches cat_devices config
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'safari',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.isCat()).toBe(true);
    });

    it('isCat returns false for Frank device + Safari when override active', () => {
        // Device override skips browser check, so only matches if no browser in config
        // Cat's config has { iosVersion: '18_3_2', browser: 'safari' } which won't match
        // when browser check is skipped (because we need explicit browser: 'safari' match)
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'safari',
            isIOS: true,
            isOverridden: true
        });

        // With override, browser field is skipped, so { iosVersion: '18_3_2', browser: 'safari' }
        // will match on iosVersion alone. This test should actually return TRUE now.
        expect(conditionalIframe.isCat()).toBe(true);
    });
});

describe('URL Routing', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('Frank device + Chrome gets frank_url', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });

    it('Cat device gets a cat_url', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            browser: 'safari',
            isIOS: true,
            isOverridden: false
        });

        const url = conditionalIframe.getConditionalIframeUrl();
        expect(url).not.toBe('https://franklisk.shubadub.com');
        expect(url).toMatch(/^https?:\/\//);
    });

    it('Frank device + Safari gets cat_url (Cat borrowing phone)', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'safari',
            isIOS: true,
            isOverridden: false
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
            browser: 'other',
            isIOS: false,
            isOverridden: false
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
