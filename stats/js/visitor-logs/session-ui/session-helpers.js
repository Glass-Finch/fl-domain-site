// Session Helpers Module
// Shared helper functions for session rendering

import { DOMUtils } from '../../../../shared/utils.js';
import { DEVICE_CONFIG } from '../../../../config/device-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../../../../config/domain-routing-config.js';

// Use shared utilities
export const escapeHtml = DOMUtils.escapeHtml;
export const extractCommentIdFromUrl = DOMUtils.extractCommentIdFromUrl;

// Config-based URLs and domains
const FRANK_BLOG_URL = DEVICE_CONFIG.frank_url;
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.frank_primary_domain;

/**
 * Extract domain from URL
 * @param {string} url - URL to extract domain from
 * @returns {string} Domain or 'Direct' if no URL
 */
export function extractDomain(url) {
    if (!url || url === 'Direct') {return 'Direct';}
    try {
        return new URL(url).hostname;
    } catch {
        return url; // Use raw value if URL parsing fails
    }
}

/**
 * Calculate content-based time extension for session end
 * @param {object} lastEvent - Last event in session
 * @param {Array} frankComments - Frank comments in session
 * @param {Array} blogPosts - All blog posts with content
 * @returns {number} Extension in minutes
 */
export function calculateSessionExtension(lastEvent, frankComments, blogPosts) {
    // Rule 1: No extension if Frank left a comment (comment time already extends session)
    if (frankComments.length > 0) {
        return 0;
    }

    // Rule 2: No extension if last event came from primary domain referral
    if (lastEvent.referral_url && lastEvent.referral_url.includes(FRANK_PRIMARY)) {
        return 0;
    }

    const lastUrl = lastEvent.landed_url || '';

    // Rule 3: Home page or latest comments → +0.5 min
    if (lastUrl === '/' || lastUrl === FRANK_BLOG_URL + '/' ||
        lastUrl.includes('/latest-comments')) {
        return 0.5;
    }

    // Rule 4: Try to match blog post and check word count
    const matchedPost = blogPosts.find(post => {
        // Match if the landed URL contains the post URL or vice versa
        return post.url && (lastUrl.includes(post.url) || post.url.includes(lastUrl));
    });

    if (matchedPost && matchedPost.content) {
        const wordCount = matchedPost.content.trim().split(/\s+/).length;
        // ≥1000 words → +10 min, <1000 words → +5 min
        return wordCount >= 1000 ? 10 : 5;
    }

    // Rule 5: Default for any other page → +2 min
    return 2;
}

/**
 * Get badge color for event type
 * @param {string} eventType - Event type
 * @returns {string} CSS class for badge
 */
export function getEventTypeBadge(eventType) {
    switch(eventType) {
        case 'page_visit':
            return '<span class="px-2 py-1 bg-dark-elevated text-dark-text text-xs rounded">Page Visit</span>';
        case 'blog_post':
            return '<span class="px-2 py-1 bg-success text-white text-xs rounded">📝 Blog Post</span>';
        case 'maki_comment':
            return '<span class="px-2 py-1 bg-brand-purple text-white text-xs rounded">💬 Maki</span>';
        case 'frank_comment':
            return '<span class="px-2 py-1 bg-brand-blue text-white text-xs rounded">💬 Frank</span>';
        case 'click_event':
            return '<span class="px-2 py-1 bg-brand-green text-white text-xs rounded">🖱️ Click Event</span>';
        default:
            return '<span class="px-2 py-1 bg-dark-elevated text-dark-text text-xs rounded">Unknown</span>';
    }
}

/**
 * Get device label badge HTML
 * @param {string} deviceLabel - Device label (Frank, Cat, etc.)
 * @returns {string} HTML for badge
 */
export function getDeviceLabelBadge(deviceLabel) {
    if (!deviceLabel) {return '-';}

    if (deviceLabel === 'Frank') {
        return '<span class="px-2 py-0.5 bg-brand-blue text-white text-xs rounded">Frank</span>';
    } else if (deviceLabel === 'Cat') {
        return '<span class="px-2 py-0.5 bg-brand-pink text-white text-xs rounded">Cat</span>';
    } else if (deviceLabel === 'Frank and Cat') {
        return '<span class="px-2 py-0.5 bg-gradient-to-r from-brand-blue to-brand-pink text-white text-xs rounded">Frank & Cat</span>';
    } else {
        return `<span class="px-2 py-0.5 bg-dark-elevated text-dark-text text-xs rounded">${escapeHtml(deviceLabel)}</span>`;
    }
}

/**
 * Get confidence badge HTML for comment assignment
 * @param {string} confidence - Confidence level (high, medium, low, none)
 * @returns {string} HTML for badge
 */
export function getConfidenceBadge(confidence) {
    const confidenceBadges = {
        'high': '<span class="text-xs px-1.5 py-0.5 bg-success bg-opacity-20 text-success rounded" title="High confidence: URL match + 0-60 min from session start">🟢</span>',
        'medium': '<span class="text-xs px-1.5 py-0.5 bg-warning bg-opacity-20 text-warning rounded" title="Medium confidence: URL match + 60-120 min from session start">🟡</span>',
        'low': '<span class="text-xs px-1.5 py-0.5 bg-error bg-opacity-20 text-error rounded" title="Low confidence: No URL match, time proximity only">🔴</span>',
        'none': '<span class="text-xs px-1.5 py-0.5 bg-dark-border text-dark-muted rounded" title="No match found">⚫</span>'
    };
    return confidenceBadges[confidence] || confidenceBadges['none'];
}
