/**
 * Tests for Device Override Module (js/device-override.js)
 *
 * Tests:
 * 1. URL parameter parsing (device presets)
 * 2. Custom parameters (ios, screen)
 * 3. Reset functionality
 * 4. Memory-only persistence
 * 5. setOverride, getOverride, clearOverride, isActive
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('DeviceOverride', () => {
    let DeviceOverride;

    // Helper to mock URL search params
    function mockURL(search = '') {
        Object.defineProperty(global, 'window', {
            value: {
                location: {
                    search: search,
                    href: `https://franklisk.com/${search}`,
                    origin: 'https://franklisk.com'
                }
            },
            writable: true,
            configurable: true
        });
    }

    beforeEach(async () => {
        vi.resetModules();
        mockURL('');

        const module = await import('../js/device-override.js');
        DeviceOverride = module.DeviceOverride;
    });

    describe('URL Parameter Parsing', () => {
        describe('Preset Devices', () => {
            it('sets frank preset from URL', async () => {
                mockURL('?device=frank');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toEqual({
                    iosVersion: '18_3_2',
                    screen: '375x667'
                });
            });

            it('sets cat preset from URL', async () => {
                mockURL('?device=cat');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toEqual({
                    iosVersion: '18_7_1',
                    screen: '414x896'
                });
            });

            it('sets cat-instagram preset from URL', async () => {
                mockURL('?device=cat-instagram');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toEqual({
                    iosVersion: '18_7_1',
                    screen: '828x1792'
                });
            });

            it('ignores unknown preset', async () => {
                mockURL('?device=unknown');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toBeNull();
            });
        });

        describe('Custom Parameters', () => {
            it('sets custom ios and screen from URL', async () => {
                mockURL('?ios=17_5_0&screen=320x568');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toEqual({
                    iosVersion: '17_5_0',
                    screen: '320x568'
                });
            });

            it('requires both ios and screen for custom override', async () => {
                mockURL('?ios=17_5_0');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toBeNull();
            });

            it('requires both screen and ios for custom override', async () => {
                mockURL('?screen=320x568');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                expect(override.getOverride()).toBeNull();
            });
        });

        describe('Reset Functionality', () => {
            it('clears override with device=reset', async () => {
                mockURL('?device=reset');
                vi.resetModules();

                const { DeviceOverride } = await import('../js/device-override.js');
                const override = new DeviceOverride();

                // First set an override
                override.setOverride({ iosVersion: '18_3_2', screen: '375x667' });
                expect(override.getOverride()).not.toBeNull();

                // Then clear it
                override.clearOverride();
                expect(override.getOverride()).toBeNull();
            });
        });

        it('handles no URL parameters', async () => {
            mockURL('');
            vi.resetModules();

            const { DeviceOverride } = await import('../js/device-override.js');
            const override = new DeviceOverride();

            expect(override.getOverride()).toBeNull();
        });

        it('handles other URL parameters without device', async () => {
            mockURL('?page=1&sort=date');
            vi.resetModules();

            const { DeviceOverride } = await import('../js/device-override.js');
            const override = new DeviceOverride();

            expect(override.getOverride()).toBeNull();
        });
    });

    describe('setOverride', () => {
        it('sets override characteristics', () => {
            const override = new DeviceOverride();

            override.setOverride({ iosVersion: '16_0_0', screen: '390x844' });

            expect(override.getOverride()).toEqual({
                iosVersion: '16_0_0',
                screen: '390x844'
            });
        });

        it('overwrites previous override', () => {
            const override = new DeviceOverride();

            override.setOverride({ iosVersion: '16_0_0', screen: '390x844' });
            override.setOverride({ iosVersion: '17_0_0', screen: '400x900' });

            expect(override.getOverride()).toEqual({
                iosVersion: '17_0_0',
                screen: '400x900'
            });
        });
    });

    describe('getOverride', () => {
        it('returns null when no override is set', () => {
            const override = new DeviceOverride();
            override.currentOverride = null;

            expect(override.getOverride()).toBeNull();
        });

        it('returns current override when set', () => {
            const override = new DeviceOverride();
            const characteristics = { iosVersion: '18_3_2', screen: '375x667' };
            override.setOverride(characteristics);

            expect(override.getOverride()).toEqual(characteristics);
        });
    });

    describe('clearOverride', () => {
        it('clears the current override', () => {
            const override = new DeviceOverride();
            override.setOverride({ iosVersion: '18_3_2', screen: '375x667' });

            override.clearOverride();

            expect(override.getOverride()).toBeNull();
        });

        it('is idempotent (can clear when already null)', () => {
            const override = new DeviceOverride();
            override.currentOverride = null;

            override.clearOverride();

            expect(override.getOverride()).toBeNull();
        });
    });

    describe('isActive', () => {
        it('returns false when no override', () => {
            const override = new DeviceOverride();
            override.currentOverride = null;

            expect(override.isActive()).toBe(false);
        });

        it('returns true when override is set', () => {
            const override = new DeviceOverride();
            override.setOverride({ iosVersion: '18_3_2', screen: '375x667' });

            expect(override.isActive()).toBe(true);
        });

        it('returns false after clearing override', () => {
            const override = new DeviceOverride();
            override.setOverride({ iosVersion: '18_3_2', screen: '375x667' });
            override.clearOverride();

            expect(override.isActive()).toBe(false);
        });
    });

    describe('Memory-Only Persistence', () => {
        it('does not use localStorage', () => {
            const override = new DeviceOverride();
            const setItemSpy = vi.spyOn(global.localStorage, 'setItem');

            override.setOverride({ iosVersion: '18_3_2', screen: '375x667' });

            expect(setItemSpy).not.toHaveBeenCalled();
        });

        it('does not persist across instances', () => {
            const override1 = new DeviceOverride();
            override1.setOverride({ iosVersion: '18_3_2', screen: '375x667' });

            const override2 = new DeviceOverride();
            // override2 reads from URL which is empty, so should be null
            expect(override2.getOverride()).toBeNull();
        });
    });

    describe('Singleton Export', () => {
        it('exports a singleton deviceOverride instance', async () => {
            mockURL('');
            vi.resetModules();

            const { deviceOverride } = await import('../js/device-override.js');

            expect(deviceOverride).toBeDefined();
            expect(typeof deviceOverride.getOverride).toBe('function');
            expect(typeof deviceOverride.setOverride).toBe('function');
            expect(typeof deviceOverride.clearOverride).toBe('function');
            expect(typeof deviceOverride.isActive).toBe('function');
        });
    });
});
