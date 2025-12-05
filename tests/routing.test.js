/**
 * Tests for core device routing logic
 *
 * Tests the ONE thing that matters: given device characteristics,
 * does the system route to the correct URL?
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock device-detector before importing conditional-iframe
vi.mock('../js/device-detector.js', () => ({
    deviceDetector: {
        getDeviceInfo: vi.fn()
    }
}));

// Mock supabase-config to avoid real DB calls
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
    }
}));

describe('Device Routing', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();

        // Get mocked device detector
        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;

        // Import fresh module for each test
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    it('Frank device (iOS 18_3_2, 375x667) routes to franklisk.shubadub.com', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            screen: '375x667',
            fingerprint: '18_3_2_375x667',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(true);
        expect(conditionalIframe.isCat()).toBe(false);
        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });

    it('Cat device (iOS 18_7_1, 414x896) routes to a Cat URL (not Frank URL)', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            screen: '414x896',
            fingerprint: '18_7_1_414x896',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(false);
        expect(conditionalIframe.isCat()).toBe(true);

        const url = conditionalIframe.getConditionalIframeUrl();
        expect(url).not.toBe('https://franklisk.shubadub.com');
        expect(url).toMatch(/^https?:\/\//);
    });

    it('Unknown iOS device routes to default URL', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '17_0_0',
            screen: '320x480',
            fingerprint: '17_0_0_320x480',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(false);
        expect(conditionalIframe.isCat()).toBe(false);
        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });

    it('Non-iOS device routes to default URL', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: null,
            screen: '1920x1080',
            fingerprint: 'no-ios_1920x1080',
            isIOS: false
        });

        expect(conditionalIframe.isFrank()).toBe(false);
        expect(conditionalIframe.isCat()).toBe(false);
        expect(conditionalIframe.getConditionalIframeUrl()).toBe('https://franklisk.shubadub.com');
    });

    it('Matching screen but wrong iOS version does not match', () => {
        // Frank's screen resolution but different iOS version
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '17_0_0',
            screen: '375x667',
            fingerprint: '17_0_0_375x667',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('Matching iOS version but wrong screen does not match', () => {
        // Frank's iOS version but different screen
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            screen: '414x896',
            fingerprint: '18_3_2_414x896',
            isIOS: true
        });

        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('DEVICE_CONFIGS exports expected structure', () => {
        expect(conditionalIframe.DEVICE_CONFIGS).toBeDefined();
        expect(conditionalIframe.DEVICE_CONFIGS.frank_devices).toBeInstanceOf(Array);
        expect(conditionalIframe.DEVICE_CONFIGS.cat_devices).toBeInstanceOf(Array);
        expect(conditionalIframe.DEVICE_CONFIGS.frank_url).toBe('https://franklisk.shubadub.com');
        expect(conditionalIframe.DEVICE_CONFIGS.cat_urls).toBeInstanceOf(Array);
        expect(conditionalIframe.DEVICE_CONFIGS.cat_urls.length).toBeGreaterThan(0);
    });
});
