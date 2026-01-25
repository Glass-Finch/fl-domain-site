/**
 * Tests for Device Routing Logic (js/conditional-iframe.js)
 *
 * Tests the device identification and domain detection logic.
 * Uses DEVICE_CONFIG from device-config.js and DOMAIN_ROUTING_CONFIG
 * from domain-routing-config.js as the source of truth.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DEVICE_CONFIG } from '../config/device-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Shorthand for domain config (naming convention: UPPER_SNAKE matching config key suffix)
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.domains.seahawks;
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.domains.summer_save;

// Mock device-detector
vi.mock('../js/device-detector.js', () => ({
    deviceDetector: {
        getDeviceInfo: vi.fn(),
        isChrome: vi.fn(() => true), // Default to Chrome for Frank tests
        getBrowser: vi.fn(() => 'chrome') // Default to Chrome
    }
}));

// Hoist DEVICE_CONFIG import so it can be used in vi.mock factory
const hoistedConfig = vi.hoisted(() => {
    // Import synchronously for mock factory
    // This runs at module load time, before tests execute
    return require('../config/device-config.js').DEVICE_CONFIG;
});

// Mock supabase-config with DEVICE_DEFAULTS from device-config.js (source of truth)
// This ensures tests use the same config values as production
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn(() => Promise.resolve(null))
    },
    DEVICE_DEFAULTS: {
        frank_devices: hoistedConfig.frank_devices,
        cat_devices: hoistedConfig.cat_devices,
        frank_url: hoistedConfig.frank_url,
        cat_urls: hoistedConfig.cat_urls,
        default_url: hoistedConfig.default_url,
        other_direct_cat_domain: hoistedConfig.other_direct_cat_domain,
        // New name for clarity (unknown visitors on non-cat domains)
        unknown_visitor_redirect_url: hoistedConfig.unknown_visitor_redirect_url
            || hoistedConfig.other_direct_other_domains,
        frank_redirect_from_cat_domain: hoistedConfig.frank_redirect_from_cat_domain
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

    it('isFrank returns true with device override (override provides browser)', () => {
        // When using ?device=frank, override now includes browser: 'chrome'
        // Browser check always runs - overrides are semantically complete
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'chrome',  // Override provides correct browser
            isIOS: true,
            isOverridden: true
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

    it('isCat returns true for Cat override (override provides browser)', () => {
        // When using ?device=cat, override includes browser: 'safari'
        // Browser check always runs - Cat config { iosVersion: '18_7_1' } has no browser req
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            browser: 'safari',  // Override provides browser
            isIOS: true,
            isOverridden: true
        });

        // Cat's device config has no browser requirement, so any browser matches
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

        expect(conditionalIframe.getConditionalIframeUrl()).toBe(DEVICE_CONFIG.frank_url);
    });

    it('Cat device gets a cat_url', () => {
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_7_1',
            browser: 'safari',
            isIOS: true,
            isOverridden: false
        });

        const url = conditionalIframe.getConditionalIframeUrl();
        expect(url).not.toBe(DEVICE_CONFIG.frank_url);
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
        expect(url).not.toBe(DEVICE_CONFIG.frank_url);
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

    it('isSeahawksDomain correctly identifies seahawks domain', () => {
        expect(conditionalIframe.isSeahawksDomain(SEAHAWKS)).toBe(true);
        expect(conditionalIframe.isSeahawksDomain(`www.${SEAHAWKS}`)).toBe(true);
        expect(conditionalIframe.isSeahawksDomain(FRANK_PRIMARY)).toBe(false);
    });

    it('isFrankPrimaryDomain correctly identifies frank primary domain', () => {
        expect(conditionalIframe.isFrankPrimaryDomain(FRANK_PRIMARY)).toBe(true);
        expect(conditionalIframe.isFrankPrimaryDomain(`www.${FRANK_PRIMARY}`)).toBe(true);
        expect(conditionalIframe.isFrankPrimaryDomain(SEAHAWKS)).toBe(false);
    });
});

/**
 * Device-Specific Redirect Logic Tests (Issue #421)
 *
 * These tests verify the redirect behavior in initConditionalIframe() for
 * different device/domain combinations. This tests the routing matrix:
 *
 * | Domain                  | Frank          | Cat                          | Other                |
 * |-------------------------|----------------|------------------------------|----------------------|
 * | summer_save_file_domain | No redirect    | Redirect to cat_redirect...  | No redirect          |
 * | cat_redirect_domain     | Redirect to FL | No redirect (shows iframe)   | Redirect to FL       |
 * | seahawks_domain         | (config path)  | (config path)                | (config path)        |
 */
/**
 * Expired Device Filtering Tests
 *
 * Tests that the matchesAnyDevice function correctly filters out
 * test devices with expired `expires` dates. This prevents stale
 * test device entries from affecting production routing.
 */
describe('Expired Device Filtering', () => {
    let deviceDetector;
    let conditionalIframe;

    beforeEach(async () => {
        vi.resetModules();

        // Mock DEVICE_DEFAULTS with an expired test device
        const expiredDate = new Date();
        expiredDate.setDate(expiredDate.getDate() - 1); // Yesterday (expired)

        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 7); // Next week (valid)

        vi.doMock('../js/supabase-config.js', () => ({
            default: {
                getClient: vi.fn(() => Promise.resolve(null))
            },
            DEVICE_DEFAULTS: {
                frank_devices: [
                    // Real Frank device (no expiry)
                    { iosVersion: '18_3_2', browser: 'chrome' },
                    // Expired test device - should be filtered out
                    { iosVersion: '99_0_0', browser: 'chrome', expires: expiredDate.toISOString() },
                    // Valid test device with future expiry
                    { iosVersion: '98_0_0', browser: 'chrome', expires: futureDate.toISOString() }
                ],
                cat_devices: [{ iosVersion: '18_7_1' }],
                frank_url: 'https://example.com/frank',
                cat_urls: ['https://example.com/cat'],
                default_url: 'https://example.com/default',
                other_direct_cat_domain: 'https://franklisk.com',
                unknown_visitor_redirect_url: '',
                frank_redirect_from_cat_domain: 'https://franklisk.com'
            }
        }));

        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
        conditionalIframe = await import('../js/conditional-iframe.js');
    });

    afterAll(async () => {
        // Restore the original mock for subsequent test suites
        // Re-register the static mock with the hoisted config
        vi.doMock('../js/supabase-config.js', () => ({
            default: {
                getClient: vi.fn(() => Promise.resolve(null))
            },
            DEVICE_DEFAULTS: {
                frank_devices: hoistedConfig.frank_devices,
                cat_devices: hoistedConfig.cat_devices,
                frank_url: hoistedConfig.frank_url,
                cat_urls: hoistedConfig.cat_urls,
                default_url: hoistedConfig.default_url,
                other_direct_cat_domain: hoistedConfig.other_direct_cat_domain,
                unknown_visitor_redirect_url: hoistedConfig.unknown_visitor_redirect_url
                    || hoistedConfig.other_direct_other_domains,
                frank_redirect_from_cat_domain: hoistedConfig.frank_redirect_from_cat_domain
            }
        }));
        vi.resetModules();
    });

    it('filters out expired test devices from matching', () => {
        // Simulate the expired test device (iOS 99_0_0)
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '99_0_0',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        // Should NOT match Frank because this device entry has expired
        expect(conditionalIframe.isFrank()).toBe(false);
    });

    it('allows non-expired test devices to match', () => {
        // Simulate the valid test device (iOS 98_0_0 with future expiry)
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '98_0_0',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        // Should match Frank because this device entry is still valid
        expect(conditionalIframe.isFrank()).toBe(true);
    });

    it('allows devices without expiry field to always match', () => {
        // Simulate real Frank device (no expires field)
        deviceDetector.getDeviceInfo.mockReturnValue({
            iosVersion: '18_3_2',
            browser: 'chrome',
            isIOS: true,
            isOverridden: false
        });

        // Should match Frank - no expiry means always valid
        expect(conditionalIframe.isFrank()).toBe(true);
    });
});

describe('Device-Specific Redirect Logic (Issue #421)', () => {
    let deviceDetector;
    let originalLocation;
    let mockIframe;
    let redirectUrl;

    beforeEach(async () => {
        vi.resetModules();

        // Track redirects
        redirectUrl = null;

        // Mock window.location (use config as source of truth)
        originalLocation = window.location;
        delete window.location;
        window.location = {
            hostname: SUMMER_SAVE,
            pathname: '/',
            search: '',
            href: `https://${SUMMER_SAVE}/`,
        };

        // Mock redirect
        Object.defineProperty(window.location, 'href', {
            set: (url) => { redirectUrl = url; },
            get: () => `https://${window.location.hostname}${window.location.pathname}${window.location.search}`
        });

        // Mock iframe element
        mockIframe = { src: null };
        vi.spyOn(document, 'getElementById').mockImplementation((id) => {
            if (id === 'embedded-content') {return mockIframe;}
            if (id === 'loading-overlay') {return { classList: { add: vi.fn(), contains: vi.fn(() => false) } };}
            return null;
        });

        const detectorModule = await import('../js/device-detector.js');
        deviceDetector = detectorModule.deviceDetector;
    });

    afterEach(() => {
        window.location = originalLocation;
        vi.restoreAllMocks();
    });

    describe('summer_save_file_domain routing', () => {
        beforeEach(() => {
            window.location.hostname = DOMAIN_ROUTING_CONFIG.domains.summer_save;
            window.location.pathname = '/';
            window.location.search = '';
        });

        it('Frank on summer_save_file_domain does NOT redirect (shows blog)', async () => {
            // AC: summer_save_file_domain/?device=frank → shows blog (NOT redirect)
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_3_2',
                browser: 'chrome',
                isIOS: true,
                isOverridden: true
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            expect(redirectUrl).toBeNull();
            expect(mockIframe.src).toBe(DEVICE_CONFIG.frank_url);
        });

        it('Cat on summer_save_file_domain redirects to cat_redirect_domain', async () => {
            // AC: summer_save_file_domain/?device=cat → redirects to cat_redirect_domain
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_7_1',
                browser: 'safari',
                isIOS: true,
                isOverridden: true
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            expect(redirectUrl).toContain(DOMAIN_ROUTING_CONFIG.domains.cat_redirect);
            expect(redirectUrl).toContain('source=frank');
        });

        it('Other visitor on summer_save_file_domain does NOT redirect', async () => {
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: null,
                browser: 'other',
                isIOS: false,
                isOverridden: false
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            // unknown_visitor_redirect_url is empty string, so no redirect
            expect(redirectUrl).toBeNull();
            expect(mockIframe.src).toBe(DEVICE_CONFIG.frank_url);
        });
    });

    describe('cat_redirect_domain routing', () => {
        beforeEach(() => {
            window.location.hostname = DOMAIN_ROUTING_CONFIG.domains.cat_redirect;
            window.location.pathname = '/';
            window.location.search = '';
        });

        it('Cat on cat_redirect_domain does NOT redirect (shows iframe)', async () => {
            // AC: cat_redirect_domain/?device=cat → shows iframe
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_7_1',
                browser: 'safari',
                isIOS: true,
                isOverridden: true
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            expect(redirectUrl).toBeNull();
            // Cat gets cat_urls (mocked as example.com/cat-resource in test mock)
            expect(mockIframe.src).not.toBe(DEVICE_CONFIG.frank_url);
        });

        it('Frank on cat_redirect_domain redirects to frank_primary_domain', async () => {
            // AC: cat_redirect_domain/?device=frank → redirects to frank_primary_domain
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_3_2',
                browser: 'chrome',
                isIOS: true,
                isOverridden: true
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            expect(redirectUrl).toBe(DEVICE_CONFIG.frank_redirect_from_cat_domain);
        });

        it('Other visitor on cat_redirect_domain redirects to frank_primary_domain', async () => {
            // AC: cat_redirect_domain (other) → redirects to frank_primary_domain
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: null,
                browser: 'other',
                isIOS: false,
                isOverridden: false
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            expect(redirectUrl).toBe(DEVICE_CONFIG.other_direct_cat_domain);
        });
    });

    describe('seahawks_domain routing', () => {
        beforeEach(() => {
            window.location.hostname = DOMAIN_ROUTING_CONFIG.domains.seahawks;
            window.location.pathname = '/';
            window.location.search = '';
        });

        it('Cat on seahawks_domain redirects to blog path (NOT blocked)', async () => {
            // AC: seahawks_domain/?device=cat → shows blog path from config
            const seahawksPath = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_7_1',
                browser: 'safari',
                isIOS: true,
                isOverridden: true
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            // Seahawks domain homepage redirects to config path regardless of device
            expect(redirectUrl).toBe(seahawksPath);
        });

        it('Cat on seahawks_domain with device param preserves param', async () => {
            const seahawksPath = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
            window.location.search = '?device=cat';

            deviceDetector.getDeviceInfo.mockReturnValue({
                iosVersion: '18_7_1',
                browser: 'safari',
                isIOS: true,
                isOverridden: true
            });

            const conditionalIframe = await import('../js/conditional-iframe.js');
            await conditionalIframe.initConditionalIframe('embedded-content');

            expect(redirectUrl).toBe(`${seahawksPath}?device=cat`);
        });
    });
});
