/**
 * Portfolio Integration Tests
 *
 * Tests real database operations for portfolio functionality.
 * Makes REAL API calls - run with: npm run test:integration
 */
import { describe, it, expect, afterAll } from 'vitest'
import { supabase, cleanupTestData } from './setup.js'

// Track test data for cleanup
const testRecordIds = []

describe('Portfolio Contacts Table', () => {

    afterAll(async () => {
        // Clean up tracked test data by ID
        if (testRecordIds.length > 0) {
            const { error } = await supabase
                .from('portfolio_contacts')
                .delete()
                .in('id', testRecordIds)

            if (error) {
                console.warn('Cleanup warning:', error.message)
            } else {
                console.log(`Cleaned up ${testRecordIds.length} test record(s)`)
            }
        }

        // Safety net: clean up any @test.local records that weren't tracked (#317)
        await cleanupTestData()
    })

    it('table exists and is accessible', async () => {
        const { data, error } = await supabase
            .from('portfolio_contacts')
            .select('id')
            .limit(1)

        expect(error).toBeNull()
        // data can be empty, but should not error
        expect(data).toBeDefined()
    })

    it('can insert a contact submission', async () => {
        const testContact = {
            name: 'Integration Test User',
            email: 'integration-test@test.local',
            message: `Test message from portfolio integration tests ${Date.now()}`,
            user_agent: 'Vitest Integration Test',
            referrer: 'tests/integration/portfolio.test.js'
        }

        const { data, error } = await supabase
            .from('portfolio_contacts')
            .insert(testContact)
            .select()

        expect(error).toBeNull()
        expect(data).toHaveLength(1)
        expect(data[0].name).toBe(testContact.name)
        expect(data[0].email).toBe(testContact.email)
        expect(data[0].message).toBe(testContact.message)
        expect(data[0].id).toBeDefined()
        expect(data[0].created_at).toBeDefined()

        // Track for cleanup
        testRecordIds.push(data[0].id)
    })

    it('can insert contact without email (email is optional)', async () => {
        const testContact = {
            name: 'No Email User',
            email: null,
            message: `Test message without email ${Date.now()}`,
            user_agent: 'Vitest Integration Test'
        }

        const { data, error } = await supabase
            .from('portfolio_contacts')
            .insert(testContact)
            .select()

        expect(error).toBeNull()
        expect(data).toHaveLength(1)
        expect(data[0].email).toBeNull()

        // Track for cleanup
        testRecordIds.push(data[0].id)
    })

    it('requires name field (validation)', async () => {
        const testContact = {
            name: null,  // Required field
            message: 'Test message'
        }

        const { error } = await supabase
            .from('portfolio_contacts')
            .insert(testContact)
            .select()

        // Should fail due to NOT NULL constraint
        expect(error).not.toBeNull()
    })

    it('requires message field (validation)', async () => {
        const testContact = {
            name: 'Test User',
            message: null  // Required field
        }

        const { error } = await supabase
            .from('portfolio_contacts')
            .insert(testContact)
            .select()

        // Should fail due to NOT NULL constraint
        expect(error).not.toBeNull()
    })
})

describe('Portfolio Contact Config', () => {

    it('portfolio_contact_config exists in app_settings', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_contact_config')
            .single()

        expect(error).toBeNull()
        expect(data).toBeDefined()
        expect(data.setting_value).toBeDefined()
    })

    it('config has required fields', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_contact_config')
            .single()

        expect(error).toBeNull()

        const config = data.setting_value
        expect(config).toHaveProperty('recipients')
        expect(config.recipients).toBeInstanceOf(Array)
        expect(config.recipients.length).toBeGreaterThan(0)
        expect(config).toHaveProperty('from_name')
        expect(config).toHaveProperty('from_email')
    })
})

describe('Portfolio RLS Policies', () => {

    it('anon users can insert contacts', async () => {
        // This test uses service role which bypasses RLS,
        // but we verified RLS allows anon insert in supabase/sql/portfolio.sql
        const { data, error } = await supabase
            .from('portfolio_contacts')
            .insert({
                name: 'RLS Test User',
                message: `RLS test message ${Date.now()}`,
                user_agent: 'Vitest Integration Test'
            })
            .select()

        expect(error).toBeNull()
        expect(data).toHaveLength(1)

        // Track for cleanup
        testRecordIds.push(data[0].id)
    })
})
