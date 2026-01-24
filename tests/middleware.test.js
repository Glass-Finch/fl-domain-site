/**
 * Tests for Vercel Edge Middleware (middleware.js)
 *
 * Tests the catch-all routing logic for mirror domains.
 * Middleware intercepts requests at Edge and routes unknown domains to portfolio.
 *
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/466
 */
import { describe, it, expect } from 'vitest';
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

// Mirror domains (should be caught by catch-all)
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
// KNOWN DOMAIN TESTS (should pass through to vercel.json via next())
// =============================================================================

describe('Known Domains - Pass Through', () => {
    describe('Primary Domains', () => {
        const primaryDomains = [
            FRANK_PRIMARY,
            SEAHAWKS,
            SUMMER_SAVE,
            CAT_REDIRECT,
            NOT_FRANK,
            FRANK_FULL_NAME,
            FORCE_MEETS_OBJECT
        ];

        it.each(primaryDomains)('%s returns next() response (pass through)', (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);

            // next() from @vercel/functions returns Response with x-middleware-next header
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it.each(primaryDomains)('%s with path returns next() response', (domain) => {
            const request = createMockRequest(`https://${domain}/some/path`, domain);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('WWW Variants', () => {
        const wwwDomains = [
            `www.${FRANK_PRIMARY}`,
            `www.${SEAHAWKS}`,
            `www.${SUMMER_SAVE}`,
            `www.${CAT_REDIRECT}`
        ];

        it.each(wwwDomains)('%s returns next() response (pass through)', (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Subdomains', () => {
        it(`${ADMIN_SUBDOMAIN} returns next() response`, () => {
            const request = createMockRequest(`https://${ADMIN_SUBDOMAIN}/`, ADMIN_SUBDOMAIN);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it(`${RSVP_SUBDOMAIN} returns next() response`, () => {
            const request = createMockRequest(`https://${RSVP_SUBDOMAIN}/`, RSVP_SUBDOMAIN);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('arbitrary subdomain of known domain passes through', () => {
            const request = createMockRequest(`https://foo.${FRANK_PRIMARY}/`, `foo.${FRANK_PRIMARY}`);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Case Insensitivity', () => {
        it('uppercase domain passes through', () => {
            const request = createMockRequest(`https://${FRANK_PRIMARY.toUpperCase()}/`, FRANK_PRIMARY.toUpperCase());
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('mixed case domain passes through', () => {
            const host = 'FrankLisk.COM';
            const request = createMockRequest(`https://${host}/`, host);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });
});

// =============================================================================
// UNKNOWN DOMAIN TESTS (should rewrite to portfolio)
// =============================================================================

describe('Unknown Domains - Rewrite to Portfolio', () => {
    describe('Mirror Domains', () => {
        // Fail loudly if no mirrors configured (per CLAUDE.md: no silent skips)
        it('has mirror domains configured in DOMAIN_ROUTING_CONFIG', () => {
            expect(MIRRORS.length).toBeGreaterThan(0);
        });

        it.each(MIRRORS)('%s gets rewritten to portfolio', (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.status).toBe(200);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/portfolio/index.html');
        });
    });

    describe('Arbitrary Unknown Domains', () => {
        const unknownDomains = [
            'random.xyz',
            'example.com',
            'test-domain.io',
            'my-mirror.online'
        ];

        it.each(unknownDomains)('%s gets rewritten to portfolio', (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.status).toBe(200);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/portfolio/index.html');
        });
    });

    describe('Path Rewriting', () => {
        it('root path rewrites to /portfolio/index.html', () => {
            const request = createMockRequest('https://mirror.xyz/', 'mirror.xyz');
            const result = middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toMatch(/\/portfolio\/index\.html$/);
        });

        it('non-root path rewrites to /portfolio/<path>', () => {
            const request = createMockRequest('https://mirror.xyz/about', 'mirror.xyz');
            const result = middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toMatch(/\/portfolio\/about$/);
        });

        it('deep path rewrites correctly', () => {
            const request = createMockRequest('https://mirror.xyz/some/deep/path', 'mirror.xyz');
            const result = middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toMatch(/\/portfolio\/some\/deep\/path$/);
        });
    });

    describe('Query Parameter Preservation', () => {
        it('preserves ?device=frank parameter', () => {
            const request = createMockRequest('https://mirror.xyz/?device=frank', 'mirror.xyz');
            const result = middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('?device=frank');
        });

        it('preserves multiple query parameters', () => {
            const request = createMockRequest('https://mirror.xyz/?device=cat&debug=true', 'mirror.xyz');
            const result = middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('device=cat');
            expect(rewriteUrl).toContain('debug=true');
        });

        it('preserves query params on non-root path', () => {
            const request = createMockRequest('https://mirror.xyz/about?device=frank', 'mirror.xyz');
            const result = middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/portfolio/about');
            expect(rewriteUrl).toContain('?device=frank');
        });
    });
});

// =============================================================================
// EDGE CASES
// =============================================================================

describe('Edge Cases', () => {
    it('empty hostname returns rewrite (treated as unknown)', () => {
        const request = {
            url: 'https://example.com/',
            headers: {
                get: () => null // No host header
            }
        };
        const result = middleware(request);

        // Empty hostname is not a known domain, so should rewrite
        expect(result).toBeInstanceOf(Response);
        expect(result.headers.get('x-middleware-rewrite')).toBeTruthy();
    });

    it('handles similar-looking but different domain', () => {
        // 'fake-franklisk.com' should NOT match 'franklisk.com'
        const request = createMockRequest('https://fake-franklisk.com/', 'fake-franklisk.com');
        const result = middleware(request);

        // Should rewrite since it's not a known domain
        expect(result).toBeInstanceOf(Response);
        expect(result.headers.get('x-middleware-rewrite')).toContain('/portfolio');
    });

    it('trailing slash handled correctly', () => {
        const request = createMockRequest('https://mirror.xyz/', 'mirror.xyz');
        const result = middleware(request);

        const rewriteUrl = result.headers.get('x-middleware-rewrite');
        expect(rewriteUrl).toContain('/portfolio/index.html');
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
        // Pattern: '/((?!_next|_vercel|.*\\..*).*)'
        expect(config.matcher).toContain('.*\\..*');
    });

    it('matcher excludes _next and _vercel paths', () => {
        expect(config.matcher).toContain('_next');
        expect(config.matcher).toContain('_vercel');
    });
});

// =============================================================================
// GENERATED FILE VALIDATION
// =============================================================================

describe('Generated Middleware Validation', () => {
    it('middleware.js imports from @vercel/functions', async () => {
        // Verify generated file uses the correct Vercel API
        const fs = await import('fs');
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain("import { rewrite, next } from '@vercel/functions'");
    });

    it('KNOWN_HOSTS includes all primary domains from config', () => {
        // Read the generated middleware file content to verify KNOWN_HOSTS
        // This ensures the build script correctly populates the array
        const primaryDomains = Object.entries(DOMAIN_ROUTING_CONFIG.domains)
            .filter(([key]) => key !== 'mirrors')
            .map(([, value]) => value);

        // Each primary domain should pass through (return next() response)
        primaryDomains.forEach(domain => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = middleware(request);
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    it('KNOWN_HOSTS includes all subdomains from config', () => {
        const subdomains = Object.values(DOMAIN_ROUTING_CONFIG.subdomains);

        subdomains.forEach(subdomain => {
            const request = createMockRequest(`https://${subdomain}/`, subdomain);
            const result = middleware(request);
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    it('mirrors are NOT in KNOWN_HOSTS (handled by rewrite)', () => {
        // Mirror domains should be rewritten, not passed through
        MIRRORS.forEach(mirror => {
            const request = createMockRequest(`https://${mirror}/`, mirror);
            const result = middleware(request);
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-rewrite')).toBeTruthy();
        });
    });
});
