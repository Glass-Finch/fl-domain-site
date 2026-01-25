/**
 * Tests for vercel.json Domain Rewrites
 *
 * All domain routing is handled by vercel.json host-based rewrites.
 * These tests validate that vercel.json contains the expected domain mappings.
 *
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/466
 */
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Shorthand for domain config (naming convention per CLAUDE.md)
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.domains.seahawks;
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.domains.summer_save;
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.domains.cat_redirect;
const NOT_FRANK = DOMAIN_ROUTING_CONFIG.domains.not_frank;
const FRANK_FULL_NAME = DOMAIN_ROUTING_CONFIG.domains.frank_full_name;
const FORCE_MEETS_OBJECT = DOMAIN_ROUTING_CONFIG.domains.force_meets_object;

const ADMIN_SUBDOMAIN = DOMAIN_ROUTING_CONFIG.subdomains.admin;
const RSVP_SUBDOMAIN = DOMAIN_ROUTING_CONFIG.subdomains.rsvp;
const STATS_SUBDOMAIN = DOMAIN_ROUTING_CONFIG.subdomains.stats;
const BLOG_SUBDOMAIN = DOMAIN_ROUTING_CONFIG.subdomains.blog;
const SEAHAWKS_SUBDOMAIN = DOMAIN_ROUTING_CONFIG.subdomains.seahawks;

// Mirror domains (should be in vercel.json rewrites)
const MIRRORS = DOMAIN_ROUTING_CONFIG.domains.mirrors || [];

// Vercel config (with fallbacks matching build.js)
const VERCEL_PROJECT_NAME = DOMAIN_ROUTING_CONFIG.vercel?.project_name || 'fl-domain-site';
const VERCEL_TEAM_SLUG = DOMAIN_ROUTING_CONFIG.vercel?.team_slug || 'maki-jurowskis-projects';

// =============================================================================
// VERCEL.JSON DOMAIN REWRITES
// =============================================================================

describe('vercel.json Domain Rewrites', () => {
    let vercelConfig;

    beforeAll(() => {
        const content = fs.readFileSync('./vercel.json', 'utf8');
        vercelConfig = JSON.parse(content);
    });

    it('has rewrites array', () => {
        expect(vercelConfig.rewrites).toBeDefined();
        expect(Array.isArray(vercelConfig.rewrites)).toBe(true);
    });

    describe('Primary Domain Rewrites', () => {
        // Helper to get rewrite destination from config route
        const getDestFromRoute = (routeKey) => {
            const path = DOMAIN_ROUTING_CONFIG.routes[routeKey]?.path;
            return `${path.replace(/\/$/, '')}/$1`;
        };

        const primaryDomains = [
            { domain: FRANK_PRIMARY, destination: getDestFromRoute('portfolio') },
            { domain: FRANK_FULL_NAME, destination: getDestFromRoute('portfolio') },
            { domain: SEAHAWKS, destination: getDestFromRoute('seahawks_blog') },
            { domain: SUMMER_SAVE, destination: getDestFromRoute('summer_blog') },
            { domain: CAT_REDIRECT, destination: getDestFromRoute('cat_blog') },
            { domain: NOT_FRANK, destination: getDestFromRoute('not_frank') },
            { domain: FORCE_MEETS_OBJECT, destination: getDestFromRoute('force_meets_object') }
        ];

        it.each(primaryDomains)('$domain → $destination', ({ domain, destination }) => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === domain
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe(destination);
        });
    });

    describe('Mirror Domain Rewrites', () => {
        // Fail loudly if no mirrors configured (per CLAUDE.md: no silent skips)
        it('has mirror domains configured in DOMAIN_ROUTING_CONFIG', () => {
            expect(MIRRORS.length).toBeGreaterThan(0);
        });

        it.each(MIRRORS)('%s has rewrite to /portfolio/$1', (domain) => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === domain
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe('/portfolio/$1');
        });

        it.each(MIRRORS)('www.%s has rewrite to /portfolio/$1', (domain) => {
            const wwwRewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === `www.${domain}`
            );
            expect(wwwRewrite).toBeDefined();
            expect(wwwRewrite.destination).toBe('/portfolio/$1');
        });
    });

    describe('Subdomain Rewrites', () => {
        // Helper to get expected destination from route config
        const getDestFromRoute = (routeKey) => {
            const dir = DOMAIN_ROUTING_CONFIG.routes[routeKey]?.dir;
            return `/${dir}/$1`;
        };

        // Subdomain to route mapping (matches build.js generateVercelJson logic)
        const subdomainRoutes = [
            { subdomain: ADMIN_SUBDOMAIN, routeKey: 'admin' },
            { subdomain: RSVP_SUBDOMAIN, routeKey: 'rsvp' },
            { subdomain: STATS_SUBDOMAIN, routeKey: 'stats' },
            { subdomain: BLOG_SUBDOMAIN, routeKey: 'summer_blog' },
            { subdomain: SEAHAWKS_SUBDOMAIN, routeKey: 'seahawks_blog' }
        ];

        it.each(subdomainRoutes)('$subdomain → route $routeKey', ({ subdomain, routeKey }) => {
            const expectedDest = getDestFromRoute(routeKey);
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === subdomain
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe(expectedDest);
        });
    });

    describe('Vercel Preview URL Rewrites', () => {
        it(`${VERCEL_PROJECT_NAME}.vercel.app → /portfolio/$1`, () => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === `${VERCEL_PROJECT_NAME}.vercel.app`
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe('/portfolio/$1');
        });

        it(`${VERCEL_PROJECT_NAME}-git-main-${VERCEL_TEAM_SLUG}.vercel.app → /portfolio/$1`, () => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === `${VERCEL_PROJECT_NAME}-git-main-${VERCEL_TEAM_SLUG}.vercel.app`
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe('/portfolio/$1');
        });

        it('has regex pattern for deployment preview URLs', () => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value?.includes(`${VERCEL_PROJECT_NAME}-`) &&
                r.has?.[0]?.value?.includes('vercel.app') &&
                r.has?.[0]?.value?.includes('(?<')
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe('/portfolio/$1');
        });
    });
});

// =============================================================================
// NO MIDDLEWARE FILE
// =============================================================================

describe('Middleware Removed', () => {
    it('middleware.js should not exist (routing handled by vercel.json)', () => {
        const exists = fs.existsSync('./middleware.js');
        expect(exists).toBe(false);
    });
});
