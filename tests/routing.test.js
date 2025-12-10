/**
 * Tests for Device Routing Logic (js/conditional-iframe.js)
 *
 * Tests the device identification and domain detection logic.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock device-detector
vi.mock('../js/device-detector.js', () => ({
    deviceDetector: {
        getDeviceInfo: vi.fn()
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

    it('isCat returns true for matching iOS version', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            isIOS: true
        });

        expect(conditionalIframe.isCat()).toBe(true);
    });

    it('isCat returns false for non-matching iOS version', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            isIOS: true
        });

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
