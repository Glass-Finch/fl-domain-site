/**
 * Integration tests for Admin Contacts
 * Tests real Supabase queries for portfolio_contacts CRUD
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase, cleanupTestData } from './setup.js';

describe('Admin Contacts Integration', () => {
    let testContactId;
    const testEmail = `test-${Date.now()}@test.local`;

    beforeAll(async () => {
        // Insert test contact
        const { data, error } = await supabase
            .from('portfolio_contacts')
            .insert({
                name: 'Test User',
                email: testEmail,
                message: 'Integration test message'
            })
            .select()
            .single();

        if (error) {throw error;}
        testContactId = data.id;
    });

    afterAll(async () => {
        // Clean up test data by ID
        if (testContactId) {
            await supabase
                .from('portfolio_contacts')
                .delete()
                .eq('id', testContactId);
        }

        // Safety net: clean up any @test.local records that weren't tracked (#317)
        await cleanupTestData();
    });

    it('fetches contacts ordered by created_at desc', async () => {
        const { data, error } = await supabase
            .from('portfolio_contacts')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(10);

        expect(error).toBeNull();
        expect(Array.isArray(data)).toBe(true);
        // Our test contact should be in the results
        expect(data.some(c => c.id === testContactId)).toBe(true);
    });

    it('updates is_read status (mark as read)', async () => {
        // Mark as read
        const { error: updateError } = await supabase
            .from('portfolio_contacts')
            .update({ is_read: true })
            .eq('id', testContactId);

        expect(updateError).toBeNull();

        // Verify
        const { data, error: selectError } = await supabase
            .from('portfolio_contacts')
            .select('is_read')
            .eq('id', testContactId)
            .single();

        expect(selectError).toBeNull();
        expect(data.is_read).toBe(true);
    });

    it('updates is_read status (mark as unread)', async () => {
        // Mark as unread (toggle back)
        const { error: updateError } = await supabase
            .from('portfolio_contacts')
            .update({ is_read: false })
            .eq('id', testContactId);

        expect(updateError).toBeNull();

        // Verify
        const { data, error: selectError } = await supabase
            .from('portfolio_contacts')
            .select('is_read')
            .eq('id', testContactId)
            .single();

        expect(selectError).toBeNull();
        expect(data.is_read).toBe(false);
    });

    it('updates is_deleted status (soft delete)', async () => {
        // Soft delete
        const { error: updateError } = await supabase
            .from('portfolio_contacts')
            .update({ is_deleted: true })
            .eq('id', testContactId);

        expect(updateError).toBeNull();

        // Verify
        const { data, error: selectError } = await supabase
            .from('portfolio_contacts')
            .select('is_deleted')
            .eq('id', testContactId)
            .single();

        expect(selectError).toBeNull();
        expect(data.is_deleted).toBe(true);
    });

    it('restores deleted contact', async () => {
        // Restore
        const { error: updateError } = await supabase
            .from('portfolio_contacts')
            .update({ is_deleted: false })
            .eq('id', testContactId);

        expect(updateError).toBeNull();

        // Verify
        const { data, error: selectError } = await supabase
            .from('portfolio_contacts')
            .select('is_deleted')
            .eq('id', testContactId)
            .single();

        expect(selectError).toBeNull();
        expect(data.is_deleted).toBe(false);
    });
});
