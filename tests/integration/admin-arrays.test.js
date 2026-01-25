/**
 * Integration tests for Admin Array Editor
 * Tests real Supabase queries for array CRUD operations
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { supabase, cleanupTestData } from './setup.js';

describe('Admin Array Editor Integration', () => {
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
        // Safety net cleanup (for consistency with other test files)
        await cleanupTestData();
    });

    describe('Array Structure', () => {
        it('config has jobs array at about.workExperience.jobs', async () => {
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const jobs = data.setting_value.about?.workExperience?.jobs;
            expect(Array.isArray(jobs)).toBe(true);
        });

        it('config has skills array at about.skills.items', async () => {
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const skills = data.setting_value.about?.skills?.items;
            expect(Array.isArray(skills)).toBe(true);
        });

        it('config has social links array at social.links', async () => {
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const social = data.setting_value.social?.links;
            expect(Array.isArray(social)).toBe(true);
        });

        it('config has nav links array at nav.links', async () => {
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const nav = data.setting_value.nav?.links;
            expect(Array.isArray(nav)).toBe(true);
        });
    });

    describe('Jobs Array CRUD', () => {
        it('adds item to jobs array', async () => {
            const testJob = {
                dates: '2024 - Present',
                title: `Test Job ${Date.now()}`,
                company: 'Test Company'
            };

            const updatedConfig = {
                ...originalConfig,
                about: {
                    ...originalConfig.about,
                    workExperience: {
                        ...originalConfig.about.workExperience,
                        jobs: [...originalConfig.about.workExperience.jobs, testJob]
                    }
                }
            };

            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: updatedConfig })
                .eq('setting_key', 'portfolio_config');

            expect(error).toBeNull();

            // Verify
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const jobs = data.setting_value.about.workExperience.jobs;
            const added = jobs.find(j => j.title === testJob.title);
            expect(added).toBeDefined();
            expect(added.company).toBe('Test Company');
        });

        it('updates item in jobs array', async () => {
            // Get current state (may include added item from previous test)
            const { data: current } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const jobs = [...current.setting_value.about.workExperience.jobs];
            if (jobs.length === 0) {
                // Add a job if none exist
                jobs.push({ dates: '2024', title: 'Original Title', company: 'Original Co' });
            }

            const updatedTitle = `Updated Title ${Date.now()}`;
            jobs[0] = { ...jobs[0], title: updatedTitle };

            const updatedConfig = {
                ...current.setting_value,
                about: {
                    ...current.setting_value.about,
                    workExperience: {
                        ...current.setting_value.about.workExperience,
                        jobs
                    }
                }
            };

            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: updatedConfig })
                .eq('setting_key', 'portfolio_config');

            expect(error).toBeNull();

            // Verify
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            expect(data.setting_value.about.workExperience.jobs[0].title).toBe(updatedTitle);
        });

        it('deletes item from jobs array', async () => {
            // Get current state
            const { data: current } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const originalLength = current.setting_value.about.workExperience.jobs.length;
            if (originalLength === 0) {
                // Nothing to delete
                return;
            }

            // Remove last job
            const jobs = current.setting_value.about.workExperience.jobs.slice(0, -1);

            const updatedConfig = {
                ...current.setting_value,
                about: {
                    ...current.setting_value.about,
                    workExperience: {
                        ...current.setting_value.about.workExperience,
                        jobs
                    }
                }
            };

            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: updatedConfig })
                .eq('setting_key', 'portfolio_config');

            expect(error).toBeNull();

            // Verify
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            expect(data.setting_value.about.workExperience.jobs.length).toBe(originalLength - 1);
        });
    });

    describe('Skills Array (Simple Strings)', () => {
        it('adds string to skills array', async () => {
            const testSkill = `Test Skill ${Date.now()}`;

            const updatedConfig = {
                ...originalConfig,
                about: {
                    ...originalConfig.about,
                    skills: {
                        ...originalConfig.about.skills,
                        items: [...originalConfig.about.skills.items, testSkill]
                    }
                }
            };

            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: updatedConfig })
                .eq('setting_key', 'portfolio_config');

            expect(error).toBeNull();

            // Verify
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            expect(data.setting_value.about.skills.items).toContain(testSkill);
        });

        it('removes string from skills array', async () => {
            // Get current state
            const { data: current } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const originalLength = current.setting_value.about.skills.items.length;
            if (originalLength === 0) {
                return;
            }

            // Remove last skill
            const items = current.setting_value.about.skills.items.slice(0, -1);

            const updatedConfig = {
                ...current.setting_value,
                about: {
                    ...current.setting_value.about,
                    skills: {
                        ...current.setting_value.about.skills,
                        items
                    }
                }
            };

            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: updatedConfig })
                .eq('setting_key', 'portfolio_config');

            expect(error).toBeNull();

            // Verify
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            expect(data.setting_value.about.skills.items.length).toBe(originalLength - 1);
        });
    });

    describe('Social Links Array', () => {
        it('adds social link with icon', async () => {
            const testLink = {
                name: `Test Social ${Date.now()}`,
                url: 'https://example.com/test',
                icon: 'instagram'
            };

            const updatedConfig = {
                ...originalConfig,
                social: {
                    ...originalConfig.social,
                    links: [...originalConfig.social.links, testLink]
                }
            };

            const { error } = await supabase
                .from('app_settings')
                .update({ setting_value: updatedConfig })
                .eq('setting_key', 'portfolio_config');

            expect(error).toBeNull();

            // Verify
            const { data } = await supabase
                .from('app_settings')
                .select('setting_value')
                .eq('setting_key', 'portfolio_config')
                .single();

            const added = data.setting_value.social.links.find(l => l.name === testLink.name);
            expect(added).toBeDefined();
            expect(added.icon).toBe('instagram');
        });
    });
});
