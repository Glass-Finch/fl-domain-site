/**
 * Integration tests for Admin Config Editor
 * Tests real Supabase queries for portfolio_config CRUD
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase } from './setup.js';

describe('Admin Config Editor Integration', () => {
    let originalConfig;

    beforeAll(async () => {
        // Store original config for restoration
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        if (error) {throw error;}
        originalConfig = JSON.parse(JSON.stringify(data.setting_value));
    });

    afterAll(async () => {
        // Restore original config
        if (originalConfig) {
            await supabase
                .from('app_settings')
                .update({ setting_value: originalConfig })
                .eq('setting_key', 'portfolio_config');
        }
    });

    it('fetches portfolio_config from app_settings', async () => {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        expect(error).toBeNull();
        expect(data.setting_value).toHaveProperty('hero');
        expect(data.setting_value).toHaveProperty('footer');
        expect(data.setting_value).toHaveProperty('seo');
    });

    it('config has required hero fields', async () => {
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        const hero = data.setting_value.hero;
        expect(hero).toHaveProperty('name');
        expect(hero).toHaveProperty('headline');
        expect(hero).toHaveProperty('subtitle');
        expect(hero).toHaveProperty('tagline');
        expect(hero).toHaveProperty('ctaButton');
    });

    it('config has required footer fields', async () => {
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        const footer = data.setting_value.footer;
        expect(footer).toHaveProperty('location');
        expect(footer).toHaveProperty('copyright');
        expect(footer).toHaveProperty('copyrightUrl');
    });

    it('config has required seo fields', async () => {
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        const seo = data.setting_value.seo;
        expect(seo).toHaveProperty('title');
        expect(seo).toHaveProperty('description');
        expect(seo).toHaveProperty('keywords');
        expect(seo).toHaveProperty('author');
        expect(seo).toHaveProperty('canonicalUrl');
        expect(seo).toHaveProperty('og');
        expect(seo.og).toHaveProperty('title');
        expect(seo.og).toHaveProperty('description');
    });

    it('updates hero.name field', async () => {
        const testName = `Test Name ${Date.now()}`;
        const updatedConfig = {
            ...originalConfig,
            hero: { ...originalConfig.hero, name: testName }
        };

        const { error: updateError } = await supabase
            .from('app_settings')
            .update({ setting_value: updatedConfig })
            .eq('setting_key', 'portfolio_config');

        expect(updateError).toBeNull();

        // Verify
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        expect(data.setting_value.hero.name).toBe(testName);
    });

    it('updates nested seo.og.title field', async () => {
        const testTitle = `Test OG Title ${Date.now()}`;
        const updatedConfig = {
            ...originalConfig,
            seo: {
                ...originalConfig.seo,
                og: { ...originalConfig.seo.og, title: testTitle }
            }
        };

        const { error: updateError } = await supabase
            .from('app_settings')
            .update({ setting_value: updatedConfig })
            .eq('setting_key', 'portfolio_config');

        expect(updateError).toBeNull();

        // Verify
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        expect(data.setting_value.seo.og.title).toBe(testTitle);
    });

    it('updates footer fields', async () => {
        const testCopyright = `Test Copyright ${Date.now()}`;
        const updatedConfig = {
            ...originalConfig,
            footer: { ...originalConfig.footer, copyright: testCopyright }
        };

        const { error: updateError } = await supabase
            .from('app_settings')
            .update({ setting_value: updatedConfig })
            .eq('setting_key', 'portfolio_config');

        expect(updateError).toBeNull();

        // Verify
        const { data } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        expect(data.setting_value.footer.copyright).toBe(testCopyright);
    });
});
