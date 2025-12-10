/**
 * Tests for Device Detector Module (js/device-detector.js)
 *
 * Tests the actual regex parsing and device matching logic.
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

        // Default to iOS device
        Object.defineProperty(global, 'navigator', {
            value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3_2 like Mac OS X) AppleWebKit/605.1.15' },
            writable: true,
            configurable: true
        });

        Object.defineProperty(global, 'window', {
            value: { screen: { width: 375, height: 667 } },
            writable: true,
            configurable: true
        });

        deviceOverride = await import('../js/device-override.js');
        deviceOverride.deviceOverride.getOverride = vi.fn(() => null);

        const module = await import('../js/device-detector.js');
        DeviceDetector = module.DeviceDetector;
    });

    describe('parseIOSVersion', () => {
        it('parses full iOS version (18_3_2)', () => {
            const detector = new DeviceDetector();
            expect(detector.iosVersion).toBe('18_3_2');
        });

        it('parses partial iOS version and adds _0 (18_3 -> 18_3_0)', async () => {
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
    });

    describe('generateFingerprint', () => {
        it('generates fingerprint with iOS version and screen', () => {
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

        it('does not match when iOS version differs', () => {
            const detector = new DeviceDetector();
            expect(detector.matches({ iosVersion: '17_0_0' })).toBe(false);
        });
    });

    describe('Override Integration', () => {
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
    });
});
