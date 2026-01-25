/**
 * Tests for Vercel Edge Middleware (middleware.js)
 *
 * Middleware is a simple pass-through - all routing is handled by vercel.json rewrites.
 * These tests verify the middleware passes through correctly and that vercel.json
 * contains the expected domain rewrites.
 *
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/466
 */
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Import the middleware function directly
import middleware, { config } from '../middleware.js';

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

// Mirror domains (should be in vercel.json rewrites)
const MIRRORS = DOMAIN_ROUTING_CONFIG.domains.mirrors || [];

/**
 * Create a mock Request object for testing middleware
 * @param {string} url - Full URL for the request
 * @param {string} host - Host header value
 * @returns {Request} - Mock request object
 */
function createMockRequest(url, host) {
    return {
        url,
        headers: {
            get: (name) => name.toLowerCase() === 'host' ? host : null
        }
    };
}

// =============================================================================
// MIDDLEWARE PASS-THROUGH TESTS
// =============================================================================

describe('Middleware Pass-Through', () => {
    describe('All Domains Pass Through to vercel.json', () => {
        const allDomains = [
            FRANK_PRIMARY,
            SEAHAWKS,
            SUMMER_SAVE,
            CAT_REDIRECT,
            NOT_FRANK,
            FRANK_FULL_NAME,
            FORCE_MEETS_OBJECT,
            ADMIN_SUBDOMAIN,
            RSVP_SUBDOMAIN,
            ...MIRRORS
        ];

        it.each(allDomains)('%s returns next() response (pass through to vercel.json)', (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);

            // next() from @vercel/functions returns Response with x-middleware-next header
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('WWW Variants', () => {
        const wwwDomains = [
            `www.${FRANK_PRIMARY}`,
            `www.${SEAHAWKS}`,
            `www.${SUMMER_SAVE}`,
            ...MIRRORS.map(m => `www.${m}`)
        ];

        it.each(wwwDomains)('%s returns next() response', (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Vercel Preview URLs', () => {
        it('fl-domain-site.vercel.app passes through', () => {
            const host = 'fl-domain-site.vercel.app';
            const request = createMockRequest(`https://${host}/`, host);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('preview deployment URL passes through', () => {
            const host = 'fl-domain-site-abc123-maki-jurowskis-projects.vercel.app';
            const request = createMockRequest(`https://${host}/`, host);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Unknown Domains', () => {
        it('unknown domain passes through (404 from vercel.json)', () => {
            const request = createMockRequest('https://unknown-domain.xyz/', 'unknown-domain.xyz');
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });
});

// =============================================================================
// MIDDLEWARE CONFIG
// =============================================================================

describe('Middleware Config', () => {
    it('exports config with matcher', () => {
        expect(config).toBeDefined();
        expect(config.matcher).toBeDefined();
    });

    it('matcher excludes static files', () => {
        // The matcher pattern should exclude files with extensions
        expect(config.matcher).toContain('.*\\..*');
    });

    it('matcher excludes _next and _vercel paths', () => {
        expect(config.matcher).toContain('_next');
        expect(config.matcher).toContain('_vercel');
    });
});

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
        const primaryDomains = [
            { domain: FRANK_PRIMARY, destination: '/portfolio/$1' },
            { domain: FRANK_FULL_NAME, destination: '/portfolio/$1' },
            { domain: SEAHAWKS, destination: '/updates/$1' },
            { domain: SUMMER_SAVE, destination: '/blog/$1' },
            { domain: CAT_REDIRECT, destination: '/blog/$1' },
            { domain: NOT_FRANK, destination: '/notfrank/$1' },
            { domain: FORCE_MEETS_OBJECT, destination: '/blog/$1' }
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
        it(`${ADMIN_SUBDOMAIN} → /admin/$1`, () => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === ADMIN_SUBDOMAIN
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe('/admin/$1');
        });

        it(`${RSVP_SUBDOMAIN} → /rsvp/$1`, () => {
            const rewrite = vercelConfig.rewrites.find(r =>
                r.has?.[0]?.value === RSVP_SUBDOMAIN
            );
            expect(rewrite).toBeDefined();
            expect(rewrite.destination).toBe('/rsvp/$1');
        });
    });
});

// =============================================================================
// GENERATED FILE VALIDATION
// =============================================================================

describe('Generated Middleware Validation', () => {
    it('middleware.js imports from @vercel/functions', () => {
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain("import { next } from '@vercel/functions'");
    });

    it('middleware.js does NOT import from @vercel/edge-config', () => {
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).not.toContain('@vercel/edge-config');
    });

    it('middleware is a simple function (not async)', () => {
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain('export default function middleware');
        expect(content).not.toContain('export default async function middleware');
    });

    it('middleware returns next() for pass-through', () => {
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain('return next()');
    });
});
