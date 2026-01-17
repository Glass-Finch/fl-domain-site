/**
 * Tests for RSVP Page Device Detection
 *
 * Per GH #399 - Tests that verify device detection logic for RSVP page access:
 * - Frank with Chrome → sees RSVP page
 * - Frank with Safari → sees 404 (this is Cat using Frank's phone)
 * - Cat's device → sees 404
 * - Other devices → see 404
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock supabase-config to provide device config defaults
vi.mock('../../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn().mockResolvedValue({
            from: () => ({
                select: () => ({
                    eq: () => ({
                        single: () => ({ data: null, error: null })
                    })
                })
            })
        })
    },
    DEVICE_DEFAULTS: {
        frank_devices: [
            { iosVersion: '18_3_2', browser: 'chrome' }
        ],
        cat_devices: [
            { iosVersion: '18_7_1' },
            { iosVersion: '18_3_2', browser: 'safari' }
        ],
        frank_url: 'https://franklisk.shubadub.com',
        cat_urls: ['https://example.com/resources'],
        default_url: 'https://franklisk.shubadub.com'
    }
}));

// Mock device-override module
vi.mock('../../js/device-override.js', () => ({
    deviceOverride: {
        getOverride: vi.fn(() => null)
    }
}));

describe('RSVP Device Detection', () => {
    let isFrank, isCat, loadDeviceConfigs;
    let deviceOverride;

    /**
     * Helper to mock device characteristics
     */
    function mockDevice(iosVersion, browser) {
        let userAgent;

        if (browser === 'chrome') {
            // Chrome on iOS uses CriOS
            userAgent = `Mozilla/5.0 (iPhone; CPU iPhone OS ${iosVersion.replace(/_/g, '_')} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1`;
        } else if (browser === 'safari') {
            // Safari on iOS
            userAgent = `Mozilla/5.0 (iPhone; CPU iPhone OS ${iosVersion.replace(/_/g, '_')} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1`;
        } else {
            // Generic browser
            userAgent = `Mozilla/5.0 (iPhone; CPU iPhone OS ${iosVersion.replace(/_/g, '_')} like Mac OS X) AppleWebKit/605.1.15`;
        }

        Object.defineProperty(global, 'navigator', {
            value: { userAgent },
            writable: true,
            configurable: true
        });

        Object.defineProperty(global, 'window', {
            value: { screen: { width: 375, height: 667 } },
            writable: true,
            configurable: true
        });
    }

    beforeEach(async () => {
        vi.resetModules();

        // Default device
        mockDevice('18_3_2', 'chrome');

        deviceOverride = await import('../../js/device-override.js');
        deviceOverride.deviceOverride.getOverride = vi.fn(() => null);

        const module = await import('../../js/conditional-iframe.js');
        isFrank = module.isFrank;
        isCat = module.isCat;
        loadDeviceConfigs = module.loadDeviceConfigs;

        // Load configs (uses mocked DEVICE_DEFAULTS)
        await loadDeviceConfigs();
    });

    describe('Frank device detection', () => {
        it('isFrank returns true for Frank device + Chrome', async () => {
            mockDevice('18_3_2', 'chrome');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            expect(module.isFrank()).toBe(true);
        });

        it('isFrank returns false for Frank device + Safari', async () => {
            mockDevice('18_3_2', 'safari');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            // Safari on Frank's device is NOT Frank - it's Cat using his phone
            expect(module.isFrank()).toBe(false);
        });

        it('isFrank returns false for different iOS version', async () => {
            mockDevice('18_7_1', 'chrome');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            expect(module.isFrank()).toBe(false);
        });
    });

    describe('Cat device detection', () => {
        it('isCat returns true for Cat own device (any browser)', async () => {
            mockDevice('18_7_1', 'safari');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            expect(module.isCat()).toBe(true);
        });

        it('isCat returns true for Frank device + Safari (Cat borrowing phone)', async () => {
            mockDevice('18_3_2', 'safari');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            // Safari on Frank's device means Cat is using it
            expect(module.isCat()).toBe(true);
        });

        it('isCat returns false for Frank device + Chrome', async () => {
            mockDevice('18_3_2', 'chrome');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            // Chrome on Frank's device is Frank, not Cat
            expect(module.isCat()).toBe(false);
        });
    });

    describe('Other devices (should see 404)', () => {
        it('isFrank and isCat both return false for unknown device', async () => {
            mockDevice('17_0_0', 'safari');

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            expect(module.isFrank()).toBe(false);
            expect(module.isCat()).toBe(false);
        });

        it('isFrank and isCat both return false for non-iOS device', async () => {
            // Non-iOS user agent
            Object.defineProperty(global, 'navigator', {
                value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0' },
                writable: true,
                configurable: true
            });

            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            expect(module.isFrank()).toBe(false);
            expect(module.isCat()).toBe(false);
        });
    });

    describe('Device override (?device=frank)', () => {
        it('isFrank returns true when ?device=frank override is active', async () => {
            // Simulate a non-Frank device (different iOS version)
            mockDevice('17_0_0', 'safari');

            vi.resetModules();

            // Mock the override to simulate ?device=frank
            // Overrides now include browser for correct device matching
            const overrideModule = await import('../../js/device-override.js');
            overrideModule.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '18_3_2',
                screen: '375x667',
                browser: 'chrome'
            }));

            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            // With override active, should be treated as Frank
            expect(module.isFrank()).toBe(true);
        });

        it('isCat returns true when ?device=cat override is active', async () => {
            // Simulate a non-Cat device
            mockDevice('17_0_0', 'chrome');

            vi.resetModules();

            // Mock the override to simulate ?device=cat
            // Overrides now include browser for correct device matching
            const overrideModule = await import('../../js/device-override.js');
            overrideModule.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '18_7_1',
                screen: '414x896',
                browser: 'safari'
            }));

            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            // With override active, should be treated as Cat
            expect(module.isCat()).toBe(true);
        });

        it('override takes precedence over actual device characteristics', async () => {
            // Frank's real device (Chrome)
            mockDevice('18_3_2', 'chrome');

            vi.resetModules();

            // But override says Cat's device
            const overrideModule = await import('../../js/device-override.js');
            overrideModule.deviceOverride.getOverride = vi.fn(() => ({
                iosVersion: '18_7_1',
                screen: '414x896'
            }));

            const module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();

            // Override should win - treated as Cat, not Frank
            expect(module.isFrank()).toBe(false);
            expect(module.isCat()).toBe(true);
        });
    });

    describe('RSVP page access logic', () => {
        it('only Frank with Chrome can access RSVP page', async () => {
            // Frank with Chrome - can access
            mockDevice('18_3_2', 'chrome');
            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            let module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();
            const frankChromeCanAccess = module.isFrank();

            // Frank with Safari - cannot access (it's Cat)
            mockDevice('18_3_2', 'safari');
            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();
            const frankSafariCanAccess = module.isFrank();

            // Cat's device - cannot access
            mockDevice('18_7_1', 'safari');
            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();
            const catCanAccess = module.isFrank();

            // Unknown device - cannot access
            mockDevice('17_0_0', 'chrome');
            vi.resetModules();
            deviceOverride.deviceOverride.getOverride = vi.fn(() => null);
            module = await import('../../js/conditional-iframe.js');
            await module.loadDeviceConfigs();
            const unknownCanAccess = module.isFrank();

            expect(frankChromeCanAccess).toBe(true);
            expect(frankSafariCanAccess).toBe(false);
            expect(catCanAccess).toBe(false);
            expect(unknownCanAccess).toBe(false);
        });
    });
});
