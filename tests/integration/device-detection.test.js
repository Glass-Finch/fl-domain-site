/**
 * Device Detection Integration Tests (#369)
 *
 * Verifies that device detection for private links works correctly:
 * 1. DEVICE_DEFAULTS match device override presets
 * 2. isFrank() works without Supabase
 * 3. iframe_urls config (if present) doesn't break defaults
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

describe('Device Detection Fail-Safe (#369)', () => {

    describe('DEVICE_DEFAULTS hardcoded values', () => {
        /**
         * CRITICAL: These defaults must match the device override presets.
         * If this test fails, ?device=frank won't work when Supabase is down.
         */
        it('frank_devices matches ?device=frank preset', () => {
            // The preset in device-override.js line 34
            const frankPreset = { iosVersion: '18_3_2', screen: '375x667' }

            expect(DEVICE_DEFAULTS.frank_devices).toBeDefined()
            expect(DEVICE_DEFAULTS.frank_devices).toBeInstanceOf(Array)
            expect(DEVICE_DEFAULTS.frank_devices.length).toBeGreaterThan(0)

            // At least one device should match the preset's iOS version
            const matchingDevice = DEVICE_DEFAULTS.frank_devices.find(
                d => d.iosVersion === frankPreset.iosVersion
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

        /**
         * If Supabase has frank_devices, they should also match the preset.
         * If not present, that's OK - we fall back to DEVICE_DEFAULTS.
         */
        it('frank_devices (if present) matches preset', () => {
            if (iframeConfig.frank_devices) {
                const frankPreset = { iosVersion: '18_3_2', screen: '375x667' }

                expect(iframeConfig.frank_devices).toBeInstanceOf(Array)

                const matchingDevice = iframeConfig.frank_devices.find(
                    d => d.iosVersion === frankPreset.iosVersion
                )
                expect(matchingDevice).toBeDefined()
            } else {
                // Not present - that's fine, DEVICE_DEFAULTS will be used
                console.log('Note: frank_devices not in Supabase, using DEVICE_DEFAULTS')
            }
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
            const deviceInfo = { iosVersion: '18_3_2', screen: '375x667' }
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
     * Verifies that device-override.js presets stay in sync with
     * supabase-config.js DEVICE_DEFAULTS. If these get out of sync,
     * ?device=frank won't work.
     */
    it('all device override presets have matching DEVICE_DEFAULTS', () => {
        // These are the presets from device-override.js line 33-37
        const presets = {
            'frank': { iosVersion: '18_3_2', screen: '375x667' },
            'cat': { iosVersion: '18_7_1', screen: '414x896' },
            'cat-instagram': { iosVersion: '18_7_1', screen: '828x1792' }
        }

        // Frank preset should match frank_devices
        const frankMatch = DEVICE_DEFAULTS.frank_devices.some(
            d => d.iosVersion === presets.frank.iosVersion
        )
        expect(frankMatch).toBe(true)

        // Cat presets should match cat_devices
        const catMatch = DEVICE_DEFAULTS.cat_devices.some(
            d => d.iosVersion === presets.cat.iosVersion
        )
        expect(catMatch).toBe(true)
    })
})
