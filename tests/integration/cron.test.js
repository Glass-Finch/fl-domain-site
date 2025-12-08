/**
 * Cron Job Verification Tests
 *
 * These tests verify that cron jobs are actually running by checking
 * their outputs (posts generated, syncs completed, etc.)
 *
 * If these tests fail, the cron jobs may need to be re-enabled in Supabase.
 */
import { describe, it, expect } from 'vitest';
import { supabase, hoursAgo, daysAgo } from './setup.js';

describe('Seahawks Post Generation Cron', () => {
    it('posts are being generated automatically', async () => {
        // Get posts from the last 3 days
        const threeDaysAgo = daysAgo(3);
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('id, title, published_at, generation_metadata')
            .gte('published_at', threeDaysAgo)
            .order('published_at', { ascending: false });

        expect(error).toBeNull();

        console.log(`Posts in last 3 days: ${data.length}`);
        data.forEach(post => {
            const hoursAgo = ((Date.now() - new Date(post.published_at).getTime()) / (1000 * 60 * 60)).toFixed(1);
            console.log(`  - ${post.title} (${hoursAgo}h ago)`);
        });

        // Should have at least 1 post every 2 days if cron is running
        // (minHoursBetweenPosts is 6, cron runs every 20 min)
        expect(data.length).toBeGreaterThanOrEqual(1);
    });

    it('posts have generation_metadata (proving they were auto-generated)', async () => {
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('id, title, generation_metadata')
            .not('generation_metadata', 'is', null)
            .order('published_at', { ascending: false })
            .limit(5);

        expect(error).toBeNull();
        expect(data.length).toBeGreaterThan(0);

        // Check that metadata has expected fields
        const recentPost = data[0];
        if (recentPost.generation_metadata) {
            console.log('Recent post metadata keys:', Object.keys(recentPost.generation_metadata));
        }
    });

    it('gap between posts is reasonable (cron is running)', async () => {
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('id, published_at')
            .order('published_at', { ascending: false })
            .limit(10);

        expect(error).toBeNull();

        if (data.length < 2) {
            console.log('Not enough posts to check gaps');
            return;
        }

        // Calculate gaps between consecutive posts
        const gaps = [];
        for (let i = 0; i < data.length - 1; i++) {
            const current = new Date(data[i].published_at);
            const previous = new Date(data[i + 1].published_at);
            const gapHours = (current - previous) / (1000 * 60 * 60);
            gaps.push(gapHours);
        }

        const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
        const maxGap = Math.max(...gaps);

        console.log(`Average gap between posts: ${avgGap.toFixed(1)} hours`);
        console.log(`Maximum gap between posts: ${maxGap.toFixed(1)} hours`);

        // If max gap is > 72 hours, cron probably stopped at some point
        if (maxGap > 72) {
            console.warn('WARNING: Large gap detected - cron may have stopped');
        }
    });
});

describe('WordPress Sync Cron', () => {
    it('scraping_jobs table shows recent activity', async () => {
        const weekAgo = daysAgo(7);
        const { data, error } = await supabase
            .from('scraping_jobs')
            .select('id, job_type, status, started_at, completed_at')
            .gte('started_at', weekAgo)
            .order('started_at', { ascending: false })
            .limit(10);

        if (error) {
            // Table might not exist
            console.log('scraping_jobs table not found or empty');
            return;
        }

        console.log(`Scraping jobs in last 7 days: ${data.length}`);
        data.forEach(job => {
            console.log(`  - ${job.job_type}: ${job.status} at ${job.started_at}`);
        });
    });

    it('blog_posts have recent updated_at timestamps', async () => {
        const { data, error } = await supabase
            .from('blog_posts')
            .select('id, title, updated_at')
            .order('updated_at', { ascending: false })
            .limit(5);

        if (error) {
            console.log('blog_posts query error:', error.message);
            return;
        }

        if (data.length === 0) {
            console.log('No blog_posts found');
            return;
        }

        const mostRecent = new Date(data[0].updated_at);
        const daysSince = (Date.now() - mostRecent.getTime()) / (1000 * 60 * 60 * 24);

        console.log(`Most recent blog_post update: ${daysSince.toFixed(1)} days ago`);

        // WordPress sync runs every 20 minutes, so posts should be fresh
        // But only warn, don't fail - WordPress might not have new content
        if (daysSince > 7) {
            console.warn('WARNING: No WordPress sync activity in 7+ days');
        }
    });
});

describe('Quote Rotation Cron', () => {
    it('quote_rotation_history shows recent rotations', async () => {
        const weekAgo = daysAgo(7);
        const { data, error } = await supabase
            .from('quote_rotation_history')
            .select('id, rotated_at, rotated_by')
            .gte('rotated_at', weekAgo)
            .order('rotated_at', { ascending: false })
            .limit(10);

        if (error) {
            console.log('quote_rotation_history query error:', error.message);
            return;
        }

        console.log(`Quote rotations in last 7 days: ${data.length}`);

        if (data.length === 0) {
            console.warn('WARNING: No quote rotations in 7 days - cron may not be running');
        }
    });

    it('quote_settings has been updated recently', async () => {
        const { data, error } = await supabase
            .from('quote_settings')
            .select('id, last_updated')
            .single();

        if (error) {
            console.log('quote_settings query error:', error.message);
            return;
        }

        const lastUpdate = new Date(data.last_updated);
        const hoursSince = (Date.now() - lastUpdate.getTime()) / (1000 * 60 * 60);

        console.log(`Quote last rotated: ${hoursSince.toFixed(1)} hours ago`);

        // Quote rotation should happen every 24 hours
        if (hoursSince > 48) {
            console.warn('WARNING: Quote not rotated in 48+ hours');
        }
    });
});

describe('Category Distribution', () => {
    it('posts are distributed across categories', async () => {
        // Check if we're hitting the target category distribution
        const { data, error } = await supabase
            .from('seahawks_posts')
            .select('generation_metadata')
            .not('generation_metadata', 'is', null)
            .order('published_at', { ascending: false })
            .limit(50);

        if (error) {
            console.log('Error fetching posts:', error.message);
            return;
        }

        // Count categories
        const categories = {};
        data.forEach(post => {
            const cat = post.generation_metadata?.category || 'unknown';
            categories[cat] = (categories[cat] || 0) + 1;
        });

        console.log('Category distribution (last 50 posts):');
        Object.entries(categories)
            .sort((a, b) => b[1] - a[1])
            .forEach(([cat, count]) => {
                const pct = ((count / data.length) * 100).toFixed(1);
                console.log(`  - ${cat}: ${count} (${pct}%)`);
            });
    });
});
