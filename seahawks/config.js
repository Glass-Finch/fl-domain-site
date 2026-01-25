/**
 * Seahawks Blog Configuration
 * Frontend-specific settings for the decoy blog
 *
 * Master config stored in: js/supabase-config.js (SPORTS_BLOG_DEFAULTS)
 * Database config stored in: app_settings table with key 'sports_blog_config'
 */

import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// All from config - no fallbacks
const SEAHAWKS_BLOG_URL = DOMAIN_ROUTING_CONFIG.urls.seahawks_blog;
const SEAHAWKS_PATH = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
const SEAHAWKS_DOMAIN = DOMAIN_ROUTING_CONFIG.domains.seahawks;
const SEAHAWKS_DISPLAY_DOMAIN = DOMAIN_ROUTING_CONFIG.stylized_domains[SEAHAWKS_DOMAIN];

export const BLOG_CONFIG = {
    // Debug mode - set to true to show error messages on screen
    debug: false,

    // Site info - derived from config
    siteName: 'Fuck The Seahawks',
    siteTitle: `${SEAHAWKS_DISPLAY_DOMAIN} | Daily NFL Updates`,
    siteUrl: SEAHAWKS_BLOG_URL,

    // Supabase connection (same as js/supabase-config.js)
    supabase: {
        url: 'https://qgyxffmvtnjgwdnrpvaz.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U'
    },

    // Display settings
    postsPerPage: 10,

    // Device detection managed centrally in js/supabase-config.js (DEVICE_DEFAULTS)
    // and loaded from Supabase app_settings table (key: 'iframe_urls')

    // Default mode (always start here for safety)
    defaultMode: 'maqqi',

    // UI strings (no hardcoded text in app.js)
    strings: {
        loading: 'Loading posts...',
        noPosts: 'No posts yet. Check back soon!',
        loadError: 'Unable to load posts. Please try again later.',
        fallbackPreview: 'Read more...',
        readMore: 'Read More',
        collapse: 'Collapse',
        loadMore: 'Load More',
        // Comment section strings
        contactTitle: 'Contact',
        commentsTitle: 'Comments',
        sendMessage: 'Send Message',
        postComment: 'Post Comment',
        messageSent: 'Message sent!',
        commentPosted: 'Comment posted!',
        sendError: 'Failed to send. Please try again.'
    },

    // Mode-specific configurations (image paths derived from config)
    modes: {
        maqqi: {
            table: 'seahawks_posts',
            authorPhoto: `${SEAHAWKS_PATH}images/maqqi.png`,
            authorName: 'May "Maqqi" Q. Lück',
            authorTagline: 'Definitely not an alien in disguise.',
            subtitle: 'Because neon green is a cry for help, not a uniform choice.',
            avatarZoom: '165%',
            avatarPosition: 'center 18%',
            sidebarBg: `${SEAHAWKS_PATH}images/sidebar-bg-all.png`,
            sidebarBgPosition: 'center top',
            defaultLogoIndex: 0  // FuckTheSeahawks-1.png
        },
        maki: {
            table: 'blog_posts',
            authorPhoto: `${SEAHAWKS_PATH}images/maki.png`,
            authorName: 'Maki',
            authorTagline: 'Definitely not secretly writing this blog.',
            subtitle: 'Personal musings from someone stuck on an island, literally.',
            avatarZoom: '120%',
            avatarPosition: 'center 25%',
            sidebarBg: `${SEAHAWKS_PATH}images/sidebar-bg.png`,
            sidebarBgPosition: 'center top',
            defaultLogoIndex: 1  // FuckTheSeahawks-2.png
        }
    }
};
