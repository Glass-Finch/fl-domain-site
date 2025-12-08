/**
 * Tests for Seahawks Blog (updates/app.js)
 *
 * Tests the critical paths:
 * 1. Blog configuration structure
 * 2. Mode configuration (Maqqi vs Maki)
 * 3. Supabase table selection per mode
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Import the actual config since it's a static JS object
import { BLOG_CONFIG } from '../updates/config.js';

describe('Blog Configuration', () => {
    describe('Site Config', () => {
        it('has required site properties', () => {
            expect(BLOG_CONFIG.siteName).toBeDefined();
            expect(BLOG_CONFIG.siteTitle).toBeDefined();
            expect(BLOG_CONFIG.siteUrl).toBe('https://fucktheseahawks.com');
        });

        it('has Supabase configuration', () => {
            expect(BLOG_CONFIG.supabase).toBeDefined();
            expect(BLOG_CONFIG.supabase.url).toMatch(/^https:\/\/.*\.supabase\.co$/);
            expect(BLOG_CONFIG.supabase.anonKey).toBeDefined();
            expect(BLOG_CONFIG.supabase.anonKey.length).toBeGreaterThan(50);
        });

        it('has default mode set to maqqi', () => {
            expect(BLOG_CONFIG.defaultMode).toBe('maqqi');
        });

        it('has posts per page configured', () => {
            expect(BLOG_CONFIG.postsPerPage).toBeGreaterThan(0);
        });
    });

    describe('UI Strings', () => {
        it('has all required UI strings', () => {
            expect(BLOG_CONFIG.strings.loading).toBeDefined();
            expect(BLOG_CONFIG.strings.noPosts).toBeDefined();
            expect(BLOG_CONFIG.strings.loadError).toBeDefined();
            expect(BLOG_CONFIG.strings.readMore).toBeDefined();
            expect(BLOG_CONFIG.strings.collapse).toBeDefined();
            expect(BLOG_CONFIG.strings.loadMore).toBeDefined();
        });

        it('has comment section strings', () => {
            expect(BLOG_CONFIG.strings.contactTitle).toBeDefined();
            expect(BLOG_CONFIG.strings.commentsTitle).toBeDefined();
            expect(BLOG_CONFIG.strings.sendMessage).toBeDefined();
            expect(BLOG_CONFIG.strings.postComment).toBeDefined();
        });
    });

    describe('Mode Configuration', () => {
        it('has maqqi mode config', () => {
            expect(BLOG_CONFIG.modes.maqqi).toBeDefined();
            expect(BLOG_CONFIG.modes.maqqi.table).toBe('seahawks_posts');
            expect(BLOG_CONFIG.modes.maqqi.authorName).toBeDefined();
            expect(BLOG_CONFIG.modes.maqqi.authorPhoto).toBeDefined();
        });

        it('has maki mode config', () => {
            expect(BLOG_CONFIG.modes.maki).toBeDefined();
            expect(BLOG_CONFIG.modes.maki.table).toBe('blog_posts');
            expect(BLOG_CONFIG.modes.maki.authorName).toBeDefined();
            expect(BLOG_CONFIG.modes.maki.authorPhoto).toBeDefined();
        });

        it('maqqi and maki use different database tables', () => {
            expect(BLOG_CONFIG.modes.maqqi.table).not.toBe(BLOG_CONFIG.modes.maki.table);
        });

        it('maqqi uses seahawks_posts table (AI-generated content)', () => {
            expect(BLOG_CONFIG.modes.maqqi.table).toBe('seahawks_posts');
        });

        it('maki uses blog_posts table (WordPress synced content)', () => {
            expect(BLOG_CONFIG.modes.maki.table).toBe('blog_posts');
        });

        it('modes have avatar styling config', () => {
            expect(BLOG_CONFIG.modes.maqqi.avatarZoom).toBeDefined();
            expect(BLOG_CONFIG.modes.maqqi.avatarPosition).toBeDefined();
            expect(BLOG_CONFIG.modes.maki.avatarZoom).toBeDefined();
            expect(BLOG_CONFIG.modes.maki.avatarPosition).toBeDefined();
        });

        it('modes have sidebar background config', () => {
            expect(BLOG_CONFIG.modes.maqqi.sidebarBg).toBeDefined();
            expect(BLOG_CONFIG.modes.maki.sidebarBg).toBeDefined();
        });

        it('modes have default logo index', () => {
            expect(BLOG_CONFIG.modes.maqqi.defaultLogoIndex).toBeDefined();
            expect(BLOG_CONFIG.modes.maki.defaultLogoIndex).toBeDefined();
        });
    });
});

describe('Blog Security', () => {
    it('only exposes anon key (not service role key)', () => {
        // Anon keys contain "anon" in the decoded JWT
        const key = BLOG_CONFIG.supabase.anonKey;
        const payload = JSON.parse(atob(key.split('.')[1]));
        expect(payload.role).toBe('anon');
    });

    it('does not expose service role in config', () => {
        const configStr = JSON.stringify(BLOG_CONFIG);
        expect(configStr).not.toContain('service_role');
    });
});

describe('Mode Isolation', () => {
    it('maqqi mode is default for public visitors', () => {
        // Default mode should be maqqi (Seahawks hate blog)
        expect(BLOG_CONFIG.defaultMode).toBe('maqqi');
    });

    it('maki mode is the secret/personal mode', () => {
        // Maki mode should exist but not be default
        expect(BLOG_CONFIG.modes.maki).toBeDefined();
        expect(BLOG_CONFIG.defaultMode).not.toBe('maki');
    });

    it('maqqi author is Maqqi character', () => {
        expect(BLOG_CONFIG.modes.maqqi.authorName).toContain('Maqqi');
    });

    it('maki author is Maki character', () => {
        expect(BLOG_CONFIG.modes.maki.authorName).toBe('Maki');
    });
});