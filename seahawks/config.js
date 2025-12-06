/**
 * Seahawks Blog Configuration
 * Frontend-specific settings for the decoy blog
 *
 * Master config stored in: js/supabase-config.js (SPORTS_BLOG_DEFAULTS)
 * Database config stored in: app_settings table with key 'sports_blog_config'
 */

export const BLOG_CONFIG = {
    // Site info
    siteName: 'Fuck The Seahawks',
    siteUrl: 'https://fucktheseahawks.com',

    // Supabase connection (same as js/supabase-config.js)
    supabase: {
        url: 'https://qgyxffmvtnjgwdnrpvaz.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFneXhmZm12dG5qZ3dkbnJwdmF6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc0NTgyMzYsImV4cCI6MjA3MzAzNDIzNn0.2qfHYdLZq-MfgcMEZD7bJLuF8ofMvCue3loAVvXFS4U'
    },

    // Display settings
    postsPerPage: 10,
    featuredPostCount: 1,

    // Frank's device fingerprint for toggle visibility
    frankDevice: { iosVersion: '18_3_2', screen: '375x667' },

    // Cat's device fingerprint - explicitly hide toggle from her
    catDevice: { iosVersion: '18_3_2', screen: '390x844' },

    // Default mode (always start here for safety)
    defaultMode: 'macky',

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

    // Mode-specific configurations
    modes: {
        macky: {
            table: 'seahawks_posts',
            authorPhoto: '/seahawks/images/macky.png',
            authorName: 'Macky',
            authorTagline: 'Not an alien. Just asking questions.',
            subtitle: 'A sharp, stat-driven blog for everyone who loves beating Seattle.',
            avatarZoom: '165%',
            avatarPosition: 'center 18%',
            sidebarBg: '/seahawks/images/sidebar-bg-all.jpg',
            defaultLogoIndex: 0  // FuckTheSeahawks-1.png
        },
        maki: {
            table: 'blog_posts',
            authorPhoto: '/seahawks/images/maki.jpg',
            authorName: 'Maki',
            authorTagline: 'Definitely not secretly writing this blog.',
            subtitle: 'Personal musings from someone stuck on an island, literally.',
            avatarZoom: '120%',
            avatarPosition: 'center 25%',
            sidebarBg: '/seahawks/images/sidebar-bg.png',
            defaultLogoIndex: 1  // FuckTheSeahawks-2.png
        }
    }
};
