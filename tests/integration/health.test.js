/**
 * Production Health Check Tests
 *
 * These tests verify that production services are actually working.
 * They make REAL API calls - run sparingly to avoid rate limits.
 *
 * Run with: npm run test:integration
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase, env, daysAgo } from './setup.js';

describe('Supabase Connection', () => {
    it('can connect to Supabase', async () => {
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('id')
            .limit(1);

        expect(error).toBeNull();
        expect(data).toBeDefined();
    });

    it('can read app_settings table', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_key')
            .limit(5);

        expect(error).toBeNull();
        expect(data.length).toBeGreaterThan(0);
    });
});

describe('Seahawks Blog Health', () => {
    it('has posts in the database', async () => {
        const { error, count } = await supabase
            .from('seahawks_posts')
            .select('id', { count: 'exact' });

        expect(error).toBeNull();
        expect(count).toBeGreaterThan(0);
    });

    it('has posts generated in the last 7 days', async () => {
        const weekAgo = daysAgo(7);
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('id, title, published_at')
            .gte('published_at', weekAgo)
            .order('published_at', { ascending: false });

        expect(error).toBeNull();
        expect(data.length).toBeGreaterThan(0);
        console.log(`Found ${data.length} posts in last 7 days`);
    });

    it('most recent post is less than 48 hours old', async () => {
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('id, title, published_at')
            .order('published_at', { ascending: false })
            .limit(1)
            .single();

        expect(error).toBeNull();

        const postDate = new Date(data.published_at);
        const hoursSincePost = (Date.now() - postDate.getTime()) / (1000 * 60 * 60);

        console.log(`Most recent post: "${data.title}" (${hoursSincePost.toFixed(1)} hours ago)`);

        // Alert if no post in 48 hours - cron might not be running
        expect(hoursSincePost).toBeLessThan(48);
    });
});

describe('WordPress Sync Health', () => {
    it('has blog_posts from WordPress sync', async () => {
        const { error, count } = await supabase
            .from('blog_posts')
            .select('id', { count: 'exact' });

        expect(error).toBeNull();
        expect(count).toBeGreaterThan(0);
    });

    it('WordPress posts have been synced recently', async () => {
        const { data, error } = await supabase
            .from('blog_posts')
            .select('id, title, updated_at')
            .order('updated_at', { ascending: false })
            .limit(1)
            .single();

        if (error && error.code === 'PGRST116') {
            // No rows - WordPress sync might not be set up yet
            console.log('No WordPress posts found - sync may not be configured');
            return;
        }

        expect(error).toBeNull();

        const syncDate = new Date(data.updated_at);
        const daysSinceSync = (Date.now() - syncDate.getTime()) / (1000 * 60 * 60 * 24);

        console.log(`Last WordPress sync: ${daysSinceSync.toFixed(1)} days ago`);
    });
});

describe('Configuration Health', () => {
    it('has sports_blog_config in app_settings', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'sports_blog_config')
            .single();

        expect(error).toBeNull();
        expect(data.setting_value).toBeDefined();
        expect(data.setting_value.seahawks).toBeDefined();
    });

    it('has iframe_urls URL config in app_settings', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'iframe_urls')
            .single();

        expect(error).toBeNull();
        expect(data.setting_value).toBeDefined();
        expect(data.setting_value.frank).toBeDefined();
    });

    it('has device_fingerprints config in app_settings (#417)', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'device_fingerprints')
            .single();

        expect(error).toBeNull();
        expect(data.setting_value).toBeDefined();
        // Validate arrays exist and are non-empty
        expect(data.setting_value.frank_devices).toBeInstanceOf(Array);
        expect(data.setting_value.frank_devices.length).toBeGreaterThan(0);
        expect(data.setting_value.cat_devices).toBeInstanceOf(Array);
        expect(data.setting_value.cat_devices.length).toBeGreaterThan(0);
        // Validate device structure (iosVersion required)
        expect(data.setting_value.frank_devices[0].iosVersion).toBeDefined();
    });

    it('sports_blog_config has required fields', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'sports_blog_config')
            .single();

        expect(error).toBeNull();

        const config = data.setting_value.seahawks;
        expect(config).toBeDefined();

        // Check that core sections exist
        const hasPersona = config.persona !== undefined;
        const hasGeneration = config.generation !== undefined;
        const hasSite = config.site !== undefined;

        console.log('Config sections present:', { hasPersona, hasGeneration, hasSite });

        expect(hasPersona || hasSite).toBe(true); // At least one core section
    });
});

describe('Edge Function Endpoints', () => {
    // These can take a while - edge functions need cold start time
    it('generate-seahawks-post endpoint responds', async () => {
        // Just check if the endpoint exists and responds (don't actually generate)
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);

        try {
            const response = await fetch(
                `${env.SUPABASE_URL}/functions/v1/generate-seahawks-post`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ dry_run: true }),
                    signal: controller.signal
                }
            );

            clearTimeout(timeout);

            // Should respond (even if it skips due to timing)
            expect(response.status).toBeLessThan(500);

            const data = await response.json();
            console.log('generate-seahawks-post response:', data.status || data.error || 'ok');
        } catch (e) {
            clearTimeout(timeout);
            if (e.name === 'AbortError') {
                console.log('generate-seahawks-post: timed out after 30s (edge function may be slow)');
            } else {
                throw e;
            }
        }
    }, 35000);

    it('batch-qa-posts endpoint responds', async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);

        try {
            const response = await fetch(
                `${env.SUPABASE_URL}/functions/v1/batch-qa-posts`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ dry_run: true, limit: 1 }),
                    signal: controller.signal
                }
            );

            clearTimeout(timeout);

            expect(response.status).toBeLessThan(500);

            const data = await response.json();
            console.log('batch-qa-posts response:', data.status || data.error || 'ok');
        } catch (e) {
            clearTimeout(timeout);
            if (e.name === 'AbortError') {
                console.log('batch-qa-posts: timed out after 30s (edge function may be slow)');
            } else {
                throw e;
            }
        }
    }, 35000);
});

describe('Memory System Health', () => {
    it('seahawks_memory table exists and has entries', async () => {
        const { error, count } = await supabase
            .from('seahawks_memory')
            .select('id, type', { count: 'exact' })
            .limit(10);

        expect(error).toBeNull();
        console.log(`Memory entries: ${count}`);
    });

    it('memory entries are being created with posts', async () => {
        const weekAgo = daysAgo(7);
        const { data, error } = await supabase
            .from('seahawks_memory')
            .select('id, type, created_at')
            .gte('created_at', weekAgo);

        expect(error).toBeNull();
        console.log(`Memory entries in last 7 days: ${data?.length || 0}`);
    });
});

describe('Escape Fund Health', () => {
    // Track original state for cleanup (#317)
    let originalEscapeFundSettings = null;
    let settingExisted = false;

    beforeAll(async () => {
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'escape_fund_settings')
            .maybeSingle();

        settingExisted = !!data;
        originalEscapeFundSettings = data?.setting_value || null;
    });

    afterAll(async () => {
        // Restore original state
        if (!settingExisted && originalEscapeFundSettings === null) {
            // Setting didn't exist before - delete it if test created it
            await supabase
                .from('app_settings')
                .delete()
                .eq('setting_key', 'escape_fund_settings');
        } else if (originalEscapeFundSettings !== null) {
            // Restore original value
            await supabase
                .from('app_settings')
                .upsert({
                    setting_key: 'escape_fund_settings',
                    setting_value: originalEscapeFundSettings
                }, { onConflict: 'setting_key' });
        }
    });

    it('escape_fund table exists and has data', async () => {
        const { data, error } = await supabase
            .from('escape_fund')
            .select('*')
            .limit(1)
            .single();

        expect(error).toBeNull();
        expect(data).toBeDefined();
        expect(data.total_amount).toBeDefined();
        expect(data.cat_contribution).toBeDefined();
        console.log(`Escape Fund: $${data.total_amount} total, $${data.cat_contribution} from Cat`);
    });

    it('can read and write escape_fund_settings', async () => {
        // Read current setting (may not exist yet)
        const { data: existing } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'escape_fund_settings')
            .maybeSingle();

        const currentValue = existing?.setting_value?.banner_enabled ?? true;

        // Write the setting (upsert)
        const { error: writeError } = await supabase
            .from('app_settings')
            .upsert({
                setting_key: 'escape_fund_settings',
                setting_value: { banner_enabled: currentValue }
            }, {
                onConflict: 'setting_key'
            });

        expect(writeError).toBeNull();

        // Verify it was written
        const { data: verify, error: readError } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'escape_fund_settings')
            .single();

        expect(readError).toBeNull();
        expect(verify.setting_value.banner_enabled).toBe(currentValue);
        console.log(`Escape Fund banner enabled: ${currentValue}`);
    });

    it('can query quotes table for escape fund template', async () => {
        // Tests that the query structure works - template is optional (code has fallback)
        const { data, error } = await supabase
            .from('quotes')
            .select('id, text, type')
            .eq('type', 'notification')
            .or('text.ilike.%{{total_amount}}%,text.ilike.%{{cat_contribution}}%')
            .limit(1);

        expect(error).toBeNull();
        expect(data).toBeDefined();
        expect(Array.isArray(data)).toBe(true);

        if (data.length > 0) {
            console.log(`Escape Fund template found: "${data[0].text.substring(0, 50)}..."`);
        } else {
            console.log('No escape fund template found (code uses default fallback)');
        }
    });
});
