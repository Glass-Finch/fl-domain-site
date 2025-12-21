/**
 * Cat Activity Integration Tests
 *
 * Tests that verify the escape_fund queries work correctly,
 * especially when the table has multiple rows (the #272 bug).
 *
 * Run with: npm run test:integration
 */
import { describe, it, expect } from 'vitest';
import { supabase } from './setup.js';

describe('Escape Fund Table', () => {
    it('can query escape_fund with order and limit (handles multiple rows)', async () => {
        // This is the fix for #272 - .single() fails with 406 when 2+ rows exist
        // The correct query uses .order().limit(1) instead
        const { data, error } = await supabase
            .from('escape_fund')
            .select('total_amount, cat_contribution, last_updated')
            .order('last_updated', { ascending: false })
            .limit(1);

        expect(error).toBeNull();
        expect(data).toBeDefined();
        expect(data.length).toBe(1);
        expect(data[0].total_amount).toBeGreaterThanOrEqual(0);
        expect(data[0].cat_contribution).toBeGreaterThanOrEqual(0);
    });

    it('returns the most recent row when ordered by last_updated', async () => {
        const { data, error } = await supabase
            .from('escape_fund')
            .select('total_amount, cat_contribution, last_updated')
            .order('last_updated', { ascending: false })
            .limit(1);

        expect(error).toBeNull();

        // If there are multiple rows, verify we got the latest one
        const { data: allRows } = await supabase
            .from('escape_fund')
            .select('last_updated')
            .order('last_updated', { ascending: false });

        if (allRows && allRows.length > 1) {
            expect(data[0].last_updated).toBe(allRows[0].last_updated);
            console.log(`escape_fund has ${allRows.length} rows, correctly returning latest`);
        }
    });

    it('has valid fund amounts (sanity check)', async () => {
        const { data, error } = await supabase
            .from('escape_fund')
            .select('total_amount, cat_contribution')
            .order('last_updated', { ascending: false })
            .limit(1);

        expect(error).toBeNull();
        expect(data[0].total_amount).toBeGreaterThanOrEqual(data[0].cat_contribution);
        console.log(`Current fund: $${data[0].total_amount.toLocaleString()} total, $${data[0].cat_contribution.toLocaleString()} from Cat`);
    });
});

describe('Cat Visit Tracking', () => {
    it('can query visitor_sessions for Cat device', async () => {
        const { data, error } = await supabase
            .from('visitor_sessions')
            .select('session_id, created_at, device_label')
            .eq('device_label', 'Cat')
            .order('created_at', { ascending: false })
            .limit(5);

        expect(error).toBeNull();
        // May be empty if Cat hasn't visited
        expect(data).toBeDefined();

        if (data.length > 0) {
            console.log(`Found ${data.length} Cat visits, most recent: ${data[0].created_at}`);
        } else {
            console.log('No Cat visits recorded yet');
        }
    });

    it('can count Cat visits after a given timestamp', async () => {
        // This query is used in fetchFundValuesAtTime() to calculate historical values
        const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

        const { count, error } = await supabase
            .from('visitor_sessions')
            .select('session_id', { count: 'exact', head: true })
            .eq('device_label', 'Cat')
            .gt('created_at', oneWeekAgo);

        expect(error).toBeNull();
        expect(count).toBeGreaterThanOrEqual(0);
        console.log(`Cat visits in last 7 days: ${count}`);
    });
});
