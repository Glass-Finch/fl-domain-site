/**
 * Tests for Device Override Module (js/device-override.js)
 *
 * Tests the actual URL parsing and override management logic.
 * No mocks needed - this is pure JavaScript logic.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;

describe('DeviceOverride', () => {
    let DeviceOverride;

    // Helper to mock URL search params
    function mockURL(search = '') {
        Object.defineProperty(global, 'window', {
            value: {
                location: {
                    search: search,
                    href: `https://${FRANK_PRIMARY}/${search}`,
                    origin: `https://${FRANK_PRIMARY}`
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
        it('sets frank preset from ?device=frank', async () => {
            mockURL('?device=frank');
            vi.resetModules();

            const { DeviceOverride } = await import('../js/device-override.js');
            const override = new DeviceOverride();

            expect(override.getOverride()).toEqual({
                iosVersion: '18_3_2',
                screen: '375x667',
                browser: 'chrome'
            });
        });

        it('ignores unknown preset', async () => {
            mockURL('?device=unknown');
            vi.resetModules();

            const { DeviceOverride } = await import('../js/device-override.js');
            const override = new DeviceOverride();

            expect(override.getOverride()).toBeNull();
        });

        it('sets custom ios and screen from URL params', async () => {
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
            mockURL('?ios=17_5_0'); // Missing screen
            vi.resetModules();

            const { DeviceOverride } = await import('../js/device-override.js');
            const override = new DeviceOverride();

            expect(override.getOverride()).toBeNull();
        });
    });

    describe('Override Management', () => {
        it('setOverride and getOverride work correctly', () => {
            const override = new DeviceOverride();

            override.setOverride({ iosVersion: '16_0_0', screen: '390x844' });

            expect(override.getOverride()).toEqual({
                iosVersion: '16_0_0',
                screen: '390x844'
            });
        });

        it('clearOverride removes the override', () => {
            const override = new DeviceOverride();
            override.setOverride({ iosVersion: '18_3_2', screen: '375x667' });

            override.clearOverride();

            expect(override.getOverride()).toBeNull();
            expect(override.isActive()).toBe(false);
        });
    });
});
