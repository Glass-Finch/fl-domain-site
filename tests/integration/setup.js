/**
 * Integration Test Setup
 * Loads environment variables and creates Supabase client for real API tests
 */
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import { resolve } from 'path';

// Load environment variables from .env file
config({ path: resolve(process.cwd(), '.env') });

// Validate required environment variables
// SUPABASE_ANON_KEY required for RLS tests (testing public access patterns)
const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY'];
const missing = required.filter(key => !process.env[key]);
if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    console.error('Copy .env.example to .env and fill in your values');
    process.exit(1);
}

// Create Supabase client with service role for full access
export const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Export environment variables for tests that need them
export const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
    TAVILY_API_KEY: process.env.TAVILY_API_KEY,
    GIPHY_API_KEY: process.env.GIPHY_API_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
};

// Helper: Get date N hours ago
export function hoursAgo(hours) {
    return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

// Helper: Get date N days ago
export function daysAgo(days) {
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Clean up test data across all tables (#317)
 * Deletes records with *@test.local emails or test markers
 * Uses service role client to bypass RLS
 *
 * Call this in afterAll to ensure cleanup even if tests fail
 */
export async function cleanupTestData() {
    const results = { deleted: {}, errors: [] };

    // Tables that have test data with @test.local emails
    // Only include tables with verified email columns
    const tablesWithEmail = [
        { table: 'portfolio_contacts', emailColumn: 'email' },
        { table: 'seahawks_comments', emailColumn: 'email' }
    ];

    for (const { table, emailColumn } of tablesWithEmail) {
        try {
            const { data, error } = await supabase
                .from(table)
                .delete()
                .like(emailColumn, '%@test.local')
                .select('id');

            if (error) {
                // Only log non-trivial errors (ignore "no rows" which isn't an error)
                if (!error.message.includes('no rows')) {
                    results.errors.push(`${table}: ${error.message}`);
                }
            } else if (data?.length > 0) {
                results.deleted[table] = data.length;
            }
        } catch {
            // Table might not exist - ignore
        }
    }

    // Log summary only if something happened
    const totalDeleted = Object.values(results.deleted).reduce((a, b) => a + b, 0);
    if (totalDeleted > 0) {
        console.log(`🧹 Cleaned up ${totalDeleted} test record(s):`, results.deleted);
    }
    if (results.errors.length > 0) {
        console.warn('⚠️  Cleanup errors:', results.errors);
    }

    return results;
}
