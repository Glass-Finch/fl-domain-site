// WordPress Sync Module
// Handles syncing blog posts and comments from WordPress REST API

import supabaseConfig from '../../../js/supabase-config.js';
import { DEVICE_CONFIG } from '../../../config/device-config.js';

// Config-based URLs for WordPress blog
const FRANK_BLOG_URL = DEVICE_CONFIG.frank_url;
const FRANK_RSS_URL = FRANK_BLOG_URL + '/feed/';
const FRANK_HOSTNAME = new URL(FRANK_BLOG_URL).hostname;

/**
 * Sync WordPress posts via REST API
 * @returns {Promise<{success: boolean, jobId: string}>}
 */
export async function syncWordPressPosts() {
    try {
        // Use RSS URL from config
        const rssUrl = FRANK_RSS_URL;
        console.log(`Starting WordPress posts sync from: ${rssUrl}`);

        // Get Supabase client
        const supabase = await supabaseConfig.getClient();

        // Create WordPress posts sync job
        console.log('Creating WordPress posts sync job in database...');
        const { data: job, error: jobError } = await supabase
            .from('scraping_jobs')
            .insert({
                job_type: 'wordpress_posts',
                status: 'pending',
            })
            .select()
            .single();

        if (jobError) {throw jobError;}

        // Call edge function (uses WordPress REST API)
        console.log(`Calling sync-wordpress-posts edge function`);
        const response = await fetch(`${supabaseConfig.supabaseUrl}/functions/v1/sync-wordpress-posts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${supabaseConfig.supabaseKey}`,
            },
            body: JSON.stringify({
                rssUrl: rssUrl,
                jobId: job.id,
            }),
        });

        console.log(`Edge function response status: ${response.status}`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        return { success: true, jobId: job.id };

    } catch (err) {
        console.error('Error starting WordPress posts sync:', err);
        throw err;
    }
}

/**
 * Sync WordPress comments via REST API
 * @param {string} currentSnapshotId - Current snapshot ID to get post URLs from
 * @returns {Promise<{success: boolean, jobId: string, urlCount: number}>}
 */
export async function syncWordPressComments(currentSnapshotId = null) {
    try {
        // Get Supabase client
        const supabase = await supabaseConfig.getClient();

        // Get all unique post URLs from visitor logs or blog_posts table
        console.log('Current snapshot ID:', currentSnapshotId);

        let uniqueUrls = [];

        // Try to get URLs from current snapshot first
        if (currentSnapshotId) {
            const { data: events, error: eventsError } = await supabase
                .from('visitor_log_events')
                .select('landed_url')
                .eq('snapshot_id', currentSnapshotId);

            if (!eventsError && events) {
                // Extract unique post URLs (not comment anchors)
                const postUrls = new Set();
                events.forEach(event => {
                    let url = event.landed_url;
                    // Remove anchor
                    if (url && url.includes('#')) {
                        url = url.split('#')[0];
                    }
                    // Only include WordPress blog URLs that look like posts
                    if (url && url.includes(FRANK_HOSTNAME) && url.match(/\/\d{4}\/\d{2}\//)) {
                        postUrls.add(url);
                    }
                });
                uniqueUrls = Array.from(postUrls);
                console.log(`Found ${uniqueUrls.length} URLs from visitor logs`);
            }
        }

        // If no URLs from snapshot, get from blog_posts table
        if (uniqueUrls.length === 0) {
            console.log('No URLs from snapshot, fetching from blog_posts table...');
            const { data: posts, error: postsError } = await supabase
                .from('blog_posts')
                .select('url')
                .order('published_at', { ascending: false })
                .limit(100);

            if (!postsError && posts) {
                uniqueUrls = posts.map(p => p.url).filter(url => url);
                console.log(`Found ${uniqueUrls.length} URLs from blog_posts table`);
            }
        }

        if (uniqueUrls.length === 0) {
            throw new Error('No blog post URLs found. Please upload visitor logs or sync WordPress posts first.');
        }

        console.log(`Found ${uniqueUrls.length} unique post URLs to sync comments from`);

        // Create WordPress comments sync job
        console.log('Creating WordPress comments sync job in database...');
        const { data: job, error: jobError } = await supabase
            .from('scraping_jobs')
            .insert({
                job_type: 'wordpress_comments',
                status: 'pending',
                total_items: uniqueUrls.length,
            })
            .select()
            .single();

        if (jobError) {throw jobError;}

        // Call edge function (uses WordPress REST API)
        console.log(`Calling sync-wordpress-comments edge function with ${uniqueUrls.length} URLs`);
        const response = await fetch(`${supabaseConfig.supabaseUrl}/functions/v1/sync-wordpress-comments`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${supabaseConfig.supabaseKey}`,
            },
            body: JSON.stringify({
                postUrls: uniqueUrls,
                jobId: job.id,
            }),
        });

        console.log(`Edge function response status: ${response.status}`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        return { success: true, jobId: job.id, urlCount: uniqueUrls.length };

    } catch (err) {
        console.error('Error starting WordPress comments sync:', err);
        throw err;
    }
}

/**
 * Wait for a scraping job to complete
 * @param {string} jobType - Type of job ('wordpress_posts' or 'wordpress_comments')
 * @param {number} maxWaitMs - Maximum time to wait in milliseconds
 * @returns {Promise<{success: boolean, job: object}>}
 */
export async function waitForJobCompletion(jobType, maxWaitMs = 300000) {
    const supabase = await supabaseConfig.getClient();
    const startTime = Date.now();
    const pollInterval = 2000; // 2 seconds

    while (Date.now() - startTime < maxWaitMs) {
        // Get latest job of this type
        const { data: jobs, error } = await supabase
            .from('scraping_jobs')
            .select('*')
            .eq('job_type', jobType)
            .order('started_at', { ascending: false })
            .limit(1);

        if (error) {
            console.error('Error checking job status:', error);
            await new Promise(resolve => setTimeout(resolve, pollInterval));
            continue;
        }

        if (!jobs || jobs.length === 0) {
            console.warn(`No ${jobType} job found, waiting...`);
            await new Promise(resolve => setTimeout(resolve, pollInterval));
            continue;
        }

        const job = jobs[0];
        console.log(`Job ${job.id} status: ${job.status} (${job.processed_items}/${job.total_items})`);

        if (job.status === 'completed') {
            console.log(`Job ${job.id} completed successfully`);
            return { success: true, job };
        }

        if (job.status === 'failed') {
            throw new Error(`Job ${job.id} failed: ${job.error_message || 'Unknown error'}`);
        }

        // Wait before next poll
        await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    throw new Error(`Job timeout: ${jobType} did not complete within ${maxWaitMs}ms`);
}

/**
 * Auto-sync WordPress data and recalculate sessions
 * Main orchestrator function called after CSV upload
 * @param {string} snapshotId - Snapshot ID to recalculate
 * @param {function} recalculateSessionsForSnapshot - Callback to recalculate sessions
 * @param {function} loadBlogPosts - Callback to reload blog posts view
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export async function autoSyncWordPressData(snapshotId, recalculateSessionsForSnapshot, loadBlogPosts) {
    console.log('=== Starting Auto-Sync WordPress Data ===');
    console.log('Snapshot ID:', snapshotId);

    // Get UI elements
    const progressContainer = document.getElementById('wp-sync-progress');
    const statusText = document.getElementById('wp-sync-status');
    const progressBar = document.getElementById('wp-sync-progress-bar');
    const syncBtn = document.getElementById('sync-recalculate-btn');

    // Show progress UI
    if (progressContainer) {progressContainer.classList.remove('hidden');}
    if (syncBtn) {syncBtn.disabled = true;}

    try {
        // Step 1: Sync WordPress posts
        if (statusText) {statusText.textContent = 'Syncing WordPress posts...';}
        if (progressBar) {progressBar.style.width = '10%';}
        console.log('Step 1: Syncing WordPress posts...');
        await syncWordPressPosts();

        // Wait for posts sync to complete (poll until done)
        if (statusText) {statusText.textContent = 'Waiting for posts sync to complete...';}
        if (progressBar) {progressBar.style.width = '30%';}
        await waitForJobCompletion('wordpress_posts');

        // Step 2: Sync WordPress comments
        if (statusText) {statusText.textContent = 'Syncing WordPress comments...';}
        if (progressBar) {progressBar.style.width = '50%';}
        console.log('Step 2: Syncing WordPress comments...');
        await syncWordPressComments(snapshotId);

        // Wait for comments sync to complete
        if (statusText) {statusText.textContent = 'Waiting for comments sync to complete...';}
        if (progressBar) {progressBar.style.width = '70%';}
        await waitForJobCompletion('wordpress_comments');

        // Step 3: Recalculate sessions with comment data
        if (statusText) {statusText.textContent = 'Recalculating sessions...';}
        if (progressBar) {progressBar.style.width = '90%';}
        console.log('Step 3: Recalculating sessions...');
        const result = await recalculateSessionsForSnapshot(snapshotId);

        if (result && result.success) {
            console.log(`✅ Auto-sync complete! ${result.sessionCount} sessions calculated`);

            // Complete progress
            if (statusText) {statusText.textContent = `Complete! ${result.sessionCount} sessions calculated`;}
            if (progressBar) {progressBar.style.width = '100%';}

            // Reload blog posts view if visible
            const viewDiv = document.getElementById('blog-data-view');
            if (viewDiv && !viewDiv.classList.contains('hidden')) {
                await loadBlogPosts();
            }

            // Refresh UI components to show new unmapped authors and comment stats
            const { loadUnmatchedAuthors, loadCommentStats } = await import('./blog-content.js');
            await loadUnmatchedAuthors();
            await loadCommentStats();

            // Hide progress UI after 2 seconds
            setTimeout(() => {
                if (progressContainer) {progressContainer.classList.add('hidden');}
                if (progressBar) {progressBar.style.width = '0%';}
            }, 2000);

            return { success: true };
        } else {
            throw new Error('Session recalculation failed');
        }

    } catch (error) {
        console.error('Error in auto-sync workflow:', error);
        if (statusText) {statusText.textContent = 'Error: ' + error.message;}
        if (progressBar) {
            progressBar.style.width = '100%';
            progressBar.classList.add('bg-error');
        }
        alert('Auto-sync encountered an error: ' + error.message);
        return { success: false, error: error.message };
    } finally {
        if (syncBtn) {syncBtn.disabled = false;}
    }
}
