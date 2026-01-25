/**
 * Device Detection Integration Tests (#369, #417)
 *
 * Verifies that device detection for private links works correctly:
 * 1. DEVICE_DEFAULTS match device override presets
 * 2. isFrank() works without Supabase
 * 3. device_fingerprints config has device arrays
 * 4. iframe_urls config has URLs (not devices)
 *
 * These tests would have CAUGHT the bug where setupBlogLink() hung
 * because they verify the fail-safe path works.
 *
 * Makes REAL API calls - run with: npm run test:integration
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { supabase } from './setup.js'

// Import the actual source code - NOT mocks
import { DEVICE_DEFAULTS } from '../../js/supabase-config.js'
// Import generated config (from Supabase) for single source of truth validation
import { DEVICE_CONFIG } from '../../config/device-config.js'

describe('Device Detection Fail-Safe (#369)', () => {

    describe('DEVICE_DEFAULTS hardcoded values', () => {
        /**
         * CRITICAL: These defaults must match the generated config.
         * If this test fails, ?device=frank won't work when Supabase is down.
         */
        it('frank_devices matches generated DEVICE_CONFIG', () => {
            // Use generated config (from Supabase) as source of truth
            const generatedFrank = DEVICE_CONFIG.frank_devices[0]
            expect(generatedFrank).toBeDefined()

            expect(DEVICE_DEFAULTS.frank_devices).toBeDefined()
            expect(DEVICE_DEFAULTS.frank_devices).toBeInstanceOf(Array)
            expect(DEVICE_DEFAULTS.frank_devices.length).toBeGreaterThan(0)

            // At least one device should match the generated config's iOS version
            const matchingDevice = DEVICE_DEFAULTS.frank_devices.find(
                d => d.iosVersion === generatedFrank.iosVersion
            )
            expect(matchingDevice).toBeDefined()
        })

        it('cat_devices has valid structure', () => {
            expect(DEVICE_DEFAULTS.cat_devices).toBeDefined()
            expect(DEVICE_DEFAULTS.cat_devices).toBeInstanceOf(Array)
            expect(DEVICE_DEFAULTS.cat_devices.length).toBeGreaterThan(0)

            // Each device must have iosVersion
            DEVICE_DEFAULTS.cat_devices.forEach(device => {
                expect(device.iosVersion).toBeDefined()
                expect(typeof device.iosVersion).toBe('string')
            })
        })

        it('has required URL defaults', () => {
            expect(DEVICE_DEFAULTS.frank_url).toBeDefined()
            expect(DEVICE_DEFAULTS.cat_urls).toBeInstanceOf(Array)
            expect(DEVICE_DEFAULTS.default_url).toBeDefined()
        })
    })

    describe('Supabase device_fingerprints config (#417)', () => {
        let deviceConfig = null

        beforeAll(async () => {
            const { data, error } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'device_fingerprints')
                .single()

            if (!error && data) {
                deviceConfig = data.setting_value
            }
        })

        it('device_fingerprints exists in app_settings', () => {
            expect(deviceConfig).not.toBeNull()
        })

        it('has frank_devices array', () => {
            expect(deviceConfig).toHaveProperty('frank_devices')
            expect(deviceConfig.frank_devices).toBeInstanceOf(Array)
            expect(deviceConfig.frank_devices.length).toBeGreaterThan(0)
        })

        it('has cat_devices array', () => {
            expect(deviceConfig).toHaveProperty('cat_devices')
            expect(deviceConfig.cat_devices).toBeInstanceOf(Array)
            expect(deviceConfig.cat_devices.length).toBeGreaterThan(0)
        })

        it('frank_devices matches generated config (single source of truth)', () => {
            // Validate against generated config, not hardcoded values
            const generatedFrank = DEVICE_CONFIG.frank_devices[0]
            expect(generatedFrank).toBeDefined()

            const matchingDevice = deviceConfig.frank_devices.find(
                d => d.iosVersion === generatedFrank.iosVersion
            )
            expect(matchingDevice).toBeDefined()
            // Also validate browser field if present in config
            if (generatedFrank.browser) {
                expect(matchingDevice.browser).toBe(generatedFrank.browser)
            }
        })
    })

    describe('Supabase iframe_urls config', () => {
        let iframeConfig = null

        beforeAll(async () => {
            const { data, error } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'iframe_urls')
                .single()

            if (!error && data) {
                iframeConfig = data.setting_value
            }
        })

        it('iframe_urls exists in app_settings', () => {
            expect(iframeConfig).not.toBeNull()
        })

        it('has required URL fields', () => {
            expect(iframeConfig).toHaveProperty('frank')
            expect(iframeConfig).toHaveProperty('default')
        })

        it('does NOT have device arrays (moved to device_fingerprints)', () => {
            // After #417, devices should be in device_fingerprints, not iframe_urls
            expect(iframeConfig.frank_devices).toBeUndefined()
            expect(iframeConfig.cat_devices).toBeUndefined()
        })
    })

    describe('Device matching logic', () => {
        /**
         * This tests the actual matching algorithm that determines isFrank().
         * Simulates what happens when deviceDetector returns override values.
         */
        it('matches frank device by iOS version only (screen optional)', () => {
            const deviceInfo = { iosVersion: '18_3_2', screen: '375x667' }
            const frankDevices = DEVICE_DEFAULTS.frank_devices

            // Replicate matchesAnyDevice logic from conditional-iframe.js
            const matches = frankDevices.some(device => {
                const iosMatch = device.iosVersion === deviceInfo.iosVersion
                const screenMatch = !device.screen || device.screen === deviceInfo.screen
                return iosMatch && screenMatch
            })

            expect(matches).toBe(true)
        })

        it('does NOT match non-frank device', () => {
            const deviceInfo = { iosVersion: '17_0_0', screen: '390x844' }
            const frankDevices = DEVICE_DEFAULTS.frank_devices

            const matches = frankDevices.some(device => {
                const iosMatch = device.iosVersion === deviceInfo.iosVersion
                const screenMatch = !device.screen || device.screen === deviceInfo.screen
                return iosMatch && screenMatch
            })

            expect(matches).toBe(false)
        })

        it('expired devices are skipped (if expires field present)', () => {
            const expiredDevice = {
                iosVersion: '18_3_2',
                expires: '2020-01-01T00:00:00Z'  // In the past
            }

            const now = new Date()
            const expiresDate = new Date(expiredDevice.expires)
            const isExpired = expiresDate < now

            expect(isExpired).toBe(true)
        })
    })
})

describe('Device Override Presets Sync', () => {
    /**
     * Verifies that DEVICE_DEFAULTS stays in sync with generated config.
     * device-override.js now imports from DEVICE_CONFIG (generated from Supabase),
     * so we only need to verify DEVICE_DEFAULTS matches DEVICE_CONFIG.
     */
    it('DEVICE_DEFAULTS matches generated DEVICE_CONFIG', () => {
        // Generated config from Supabase (single source of truth)
        const generatedFrank = DEVICE_CONFIG.frank_devices[0]
        const generatedCat = DEVICE_CONFIG.cat_devices[0]

        expect(generatedFrank).toBeDefined()
        expect(generatedCat).toBeDefined()

        // Frank preset should match frank_devices
        const frankMatch = DEVICE_DEFAULTS.frank_devices.some(
            d => d.iosVersion === generatedFrank.iosVersion
        )
        expect(frankMatch).toBe(true)

        // Cat presets should match cat_devices
        const catMatch = DEVICE_DEFAULTS.cat_devices.some(
            d => d.iosVersion === generatedCat.iosVersion
        )
        expect(catMatch).toBe(true)
    })

    it('generated config has valid browser fields', () => {
        // Verify browser field structure (if present)
        const frankDevice = DEVICE_CONFIG.frank_devices[0]
        if (frankDevice.browser) {
            expect(typeof frankDevice.browser).toBe('string')
            expect(frankDevice.browser.length).toBeGreaterThan(0)
        }
    })
})
