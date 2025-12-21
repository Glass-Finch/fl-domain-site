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

describe('Historical Fund Calculation', () => {
    it('calculates different amounts for each historical visit', async () => {
        // Get current fund values
        const { data: fundData } = await supabase
            .from('escape_fund')
            .select('total_amount, cat_contribution')
            .order('last_updated', { ascending: false })
            .limit(1);

        const currentTotal = fundData[0].total_amount;
        const currentCat = fundData[0].cat_contribution;

        // Get Cat visits (excluding simulated - #278)
        const { data: visits } = await supabase
            .from('visitor_sessions')
            .select('session_id, created_at')
            .eq('device_label', 'Cat')
            .or('is_simulated.is.null,is_simulated.eq.false')
            .order('created_at', { ascending: false })
            .limit(5);

        if (visits.length < 2) {
            console.log('Need at least 2 Cat visits to test historical calculation');
            return;
        }

        // For each visit, calculate what the fund value should have been
        const historicalValues = [];
        for (let i = 0; i < visits.length; i++) {
            const visitTime = visits[i].created_at;

            // Count visits after this one (excluding simulated - #278)
            const { count: visitsAfter } = await supabase
                .from('visitor_sessions')
                .select('session_id', { count: 'exact', head: true })
                .eq('device_label', 'Cat')
                .or('is_simulated.is.null,is_simulated.eq.false')
                .gt('created_at', visitTime);

            const historicalTotal = currentTotal - ((visitsAfter || 0) * 100);
            historicalValues.push(historicalTotal);
        }

        // Verify values differ (each should be $100 less than previous)
        for (let i = 1; i < historicalValues.length; i++) {
            expect(historicalValues[i]).toBeLessThan(historicalValues[i - 1]);
            expect(historicalValues[i - 1] - historicalValues[i]).toBe(100);
        }

        console.log(`Historical values verified: ${historicalValues.map(v => '$' + v.toLocaleString()).join(' → ')}`);
    });
});

describe('Simulated Session Exclusion (#278)', () => {
    it('excludes is_simulated=true sessions from Cat visit queries', async () => {
        // Get count WITH simulated sessions
        const { count: totalCount } = await supabase
            .from('visitor_sessions')
            .select('session_id', { count: 'exact', head: true })
            .eq('device_label', 'Cat');

        // Get count WITHOUT simulated sessions (the filter we use in production)
        const { count: realCount } = await supabase
            .from('visitor_sessions')
            .select('session_id', { count: 'exact', head: true })
            .eq('device_label', 'Cat')
            .or('is_simulated.is.null,is_simulated.eq.false');

        // Real count should be <= total count
        expect(realCount).toBeLessThanOrEqual(totalCount);

        const simulatedCount = totalCount - realCount;
        console.log(`Cat sessions: ${realCount} real, ${simulatedCount} simulated, ${totalCount} total`);
    });

    it('filter handles NULL is_simulated values (pre-migration data)', async () => {
        // The filter must include NULL values since existing data won't have is_simulated set
        const { data, error } = await supabase
            .from('visitor_sessions')
            .select('session_id, is_simulated')
            .eq('device_label', 'Cat')
            .or('is_simulated.is.null,is_simulated.eq.false')
            .limit(5);

        expect(error).toBeNull();

        // All returned sessions should have is_simulated = null or false
        for (const session of data) {
            expect(session.is_simulated).not.toBe(true);
        }
    });
});

describe('Cat Visit Tracking', () => {
    it('can query visitor_sessions for Cat device (excluding simulated)', async () => {
        const { data, error } = await supabase
            .from('visitor_sessions')
            .select('session_id, created_at, device_label')
            .eq('device_label', 'Cat')
            .or('is_simulated.is.null,is_simulated.eq.false')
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

    it('can count Cat visits after a given timestamp (excluding simulated)', async () => {
        // This query is used in fetchFundValuesAtTime() to calculate historical values
        const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

        const { count, error } = await supabase
            .from('visitor_sessions')
            .select('session_id', { count: 'exact', head: true })
            .eq('device_label', 'Cat')
            .or('is_simulated.is.null,is_simulated.eq.false')
            .gt('created_at', oneWeekAgo);

        expect(error).toBeNull();
        expect(count).toBeGreaterThanOrEqual(0);
        console.log(`Cat visits in last 7 days: ${count}`);
    });
});
