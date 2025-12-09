/**
 * Tests for Device Detector Module (js/device-detector.js)
 *
 * Tests:
 * 1. parseIOSVersion() - iOS version regex parsing
 * 2. generateFingerprint() - Fingerprint generation
 * 3. matches() - Device characteristic matching
 * 4. isIOS() - iOS detection
 * 5. getFormattedIOSVersion() - Display formatting
 * 6. getDeviceInfo() - Full device info object
 * 7. Device override integration
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock device-override module
vi.mock('../js/device-override.js', () => ({
    deviceOverride: {
        getOverride: vi.fn(() => null)
    }
}));

describe('DeviceDetector', () => {
    let DeviceDetector;
    let deviceOverride;

    beforeEach(async () => {
        vi.resetModules();

        // Reset navigator and screen mocks
        Object.defineProperty(global, 'navigator', {
            value: {
                userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3_2 like Mac OS X) AppleWebKit/605.1.15'
            },
            writable: true,
            configurable: true
        });

        Object.defineProperty(global, 'window', {
            value: {
                screen: { width: 375, height: 667 }
            },
            writable: true,
            configurable: true
        });

        deviceOverride = await import('../js/device-override.js');
        deviceOverride.deviceOverride.getOverride = vi.fn(() => null);

        const module = await import('../js/device-detector.js');
        DeviceDetector = module.DeviceDetector;
    });

    describe('parseIOSVersion', () => {
        it('parses iOS version with all three segments', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3_2 like Mac OS X)' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.iosVersion).toBe('18_3_2');
        });

        it('parses iOS version with two segments (adds 0)', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X)' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.iosVersion).toBe('18_3_0');
        });

        it('parses iOS version with dots instead of underscores', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17.5.1 like Mac OS X)' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.iosVersion).toBe('17_5_1');
        });

        it('returns null for non-iOS user agent', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.iosVersion).toBeNull();
        });

        it('returns null for Android user agent', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.iosVersion).toBeNull();
        });
    });

    describe('generateFingerprint', () => {
        it('generates fingerprint with iOS version and screen', async () => {
            const detector = new DeviceDetector();

            expect(detector.fingerprint).toBe('18_3_2_375x667');
        });

        it('generates fingerprint with no-ios for non-iOS devices', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.fingerprint).toBe('no-ios_375x667');
        });
    });

    describe('matches', () => {
        it('matches when iOS version matches', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({ iosVersion: '18_3_2' })).toBe(true);
        });

        it('matches when screen resolution matches', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({ screen: '375x667' })).toBe(true);
        });

        it('matches when both iOS version and screen match', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({ iosVersion: '18_3_2', screen: '375x667' })).toBe(true);
        });

        it('does not match when iOS version differs', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({ iosVersion: '17_0_0' })).toBe(false);
        });

        it('does not match when screen differs', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({ screen: '414x896' })).toBe(false);
        });

        it('does not match when iOS matches but screen differs', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({ iosVersion: '18_3_2', screen: '414x896' })).toBe(false);
        });

        it('matches empty characteristics (no requirements)', () => {
            const detector = new DeviceDetector();

            expect(detector.matches({})).toBe(true);
        });
    });

    describe('isIOS', () => {
        it('returns true for iOS device', () => {
            const detector = new DeviceDetector();

            expect(detector.isIOS()).toBe(true);
        });

        it('returns false for non-iOS device', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.isIOS()).toBe(false);
        });
    });

    describe('getFormattedIOSVersion', () => {
        it('formats iOS version with dots', () => {
            const detector = new DeviceDetector();

            expect(detector.getFormattedIOSVersion()).toBe('18.3.2');
        });

        it('returns N/A for non-iOS device', async () => {
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)' },
                writable: true, configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const { DeviceDetector } = await import('../js/device-detector.js');
            const detector = new DeviceDetector();

            expect(detector.getFormattedIOSVersion()).toBe('N/A');
        });
    });

    describe('getDeviceInfo', () => {
        it('returns complete device info object', () => {
            const detector = new DeviceDetector();
            const info = detector.getDeviceInfo();

            expect(info.userAgent).toContain('iPhone');
            expect(info.iosVersion).toBe('18_3_2');
            expect(info.formattedIOSVersion).toBe('18.3.2');
            expect(info.screen).toBe('375x667');
            expect(info.fingerprint).toBe('18_3_2_375x667');
            expect(info.isIOS).toBe(true);
            expect(info.isOverridden).toBe(false);
        });

        it('indicates override status correctly', async () => {
            deviceOverride.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '18_7_1',
                screen: '414x896'
            }));

            vi.resetModules();
            const module = await import('../js/device-detector.js');
            const detector = new module.DeviceDetector();
            const info = detector.getDeviceInfo();

            expect(info.isOverridden).toBe(true);
        });
    });

    describe('Device Override Integration', () => {
        it('uses override values when override is active', async () => {
            deviceOverride.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '18_7_1',
                screen: '414x896'
            }));

            vi.resetModules();
            const module = await import('../js/device-detector.js');
            const detector = new module.DeviceDetector();

            expect(detector.iosVersion).toBe('18_7_1');
            expect(detector.screenResolution).toBe('414x896');
            expect(detector.isOverridden).toBe(true);
        });

        it('parses screen dimensions from override', async () => {
            deviceOverride.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '18_7_1',
                screen: '414x896'
            }));

            vi.resetModules();
            const module = await import('../js/device-detector.js');
            const detector = new module.DeviceDetector();

            expect(detector.screen.width).toBe(414);
            expect(detector.screen.height).toBe(896);
        });

        it('uses real device values when no override', () => {
            const detector = new DeviceDetector();

            expect(detector.iosVersion).toBe('18_3_2');
            expect(detector.screen.width).toBe(375);
            expect(detector.screen.height).toBe(667);
            expect(detector.isOverridden).toBe(false);
        });

        it('generates correct fingerprint with override', async () => {
            deviceOverride.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '17_5_0',
                screen: '320x568'
            }));

            vi.resetModules();
            const module = await import('../js/device-detector.js');
            const detector = new module.DeviceDetector();

            expect(detector.fingerprint).toBe('17_5_0_320x568');
        });
    });
});
