/**
 * Seahawks Blog - Shared Utilities
 * Common helper functions used across the blog frontend
 */

import { BLOG_CONFIG } from './config.js';

// Lazy-initialize Supabase client (avoids race condition with CDN script)
let supabaseClient = null;

/**
 * Get or create the Supabase client
 * @returns {Object} Supabase client instance
 * @throws {Error} If Supabase library is not loaded
 */
export function getSupabase() {
    if (!supabaseClient) {
        if (!window.supabase) {
            throw new Error('Supabase library not loaded');
        }
        supabaseClient = window.supabase.createClient(
            BLOG_CONFIG.supabase.url,
            BLOG_CONFIG.supabase.anonKey
        );
    }
    return supabaseClient;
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
