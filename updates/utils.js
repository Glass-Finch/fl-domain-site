/**
 * Seahawks Blog - Shared Utilities
 * Common helper functions used across the blog frontend
 */

import { BLOG_CONFIG } from './config.js';

// Lazy-initialize Supabase client (avoids race condition with CDN script)
let supabaseClient = null;
let supabaseLoadAttempted = false;

/**
 * Wait for Supabase library to load (max 10 seconds)
 * @returns {Promise<boolean>} True if loaded, false if timeout
 */
async function waitForSupabase() {
    if (window.supabase) return true;

    const maxWait = 10000; // 10 seconds
    const checkInterval = 100; // Check every 100ms
    let waited = 0;

    return new Promise((resolve) => {
        const check = () => {
            if (window.supabase) {
                resolve(true);
                return;
            }
            waited += checkInterval;
            if (waited >= maxWait) {
                resolve(false);
                return;
            }
            setTimeout(check, checkInterval);
        };
        check();
    });
}

/**
 * Get or create the Supabase client
 * Waits for library to load on first call (handles slow mobile connections)
 * @returns {Promise<Object|null>} Supabase client instance or null if not available
 */
export async function getSupabase() {
    if (supabaseClient) return supabaseClient;

    // Wait for library to load if not already attempted
    if (!supabaseLoadAttempted) {
        supabaseLoadAttempted = true;
        const loaded = await waitForSupabase();
        if (!loaded) {
            console.error('Supabase library failed to load after 10s');
            return null;
        }
    }

    if (!window.supabase) {
        console.error('Supabase library not loaded - window.supabase is undefined');
        return null;
    }

    try {
        supabaseClient = window.supabase.createClient(
            BLOG_CONFIG.supabase.url,
            BLOG_CONFIG.supabase.anonKey
        );
        return supabaseClient;
    } catch (e) {
        console.error('Failed to create Supabase client:', e);
        return null;
    }
}

/**
 * Format a date for display (relative or absolute)
 * @param {string} dateString - ISO date string
 * @returns {{relative: string, exact: string}} Formatted date strings
 */
export function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    // Exact timestamp for tooltip
    const exact = date.toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });

    let relative;
    if (diffDays === 0) {
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        if (diffHours === 0) {
            relative = 'Just now';
        } else {
            relative = `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
        }
    } else if (diffDays === 1) {
        relative = 'Yesterday';
    } else if (diffDays < 7) {
        relative = `${diffDays} days ago`;
    } else {
        relative = date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
        });
    }

    return { relative, exact };
}

/**
 * Estimate read time from HTML content
 * @param {string} content - HTML content string
 * @returns {string} Estimated read time (e.g., "5 min read")
 */
export function estimateReadTime(content) {
    const wordsPerMinute = 200;
    const text = content.replace(/<[^>]*>/g, ''); // Strip HTML
    const words = text.split(/\s+/).length;
    const minutes = Math.ceil(words / wordsPerMinute);
    return `${minutes} min read`;
}

/**
 * Check if post has a valid featured image
 * @param {Object} post - Post object with featured_media
 * @returns {boolean} Whether post has a valid image URL
 */
export function hasImage(post) {
    return post.featured_media?.url ? true : false;
}

/**
 * Escape HTML to prevent XSS attacks
 * @param {string} text - Raw text that may contain HTML
 * @returns {string} Escaped HTML string
 */
export function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
