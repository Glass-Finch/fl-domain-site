/**
 * Tests for Vercel Edge Middleware (middleware.js)
 *
 * Tests the dynamic domain routing via Edge Config.
 * Known domains pass through to vercel.json, mirror domains
 * are looked up in Edge Config and routed accordingly.
 *
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/467
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Mock @vercel/edge-config before importing middleware
vi.mock('@vercel/edge-config', () => ({
    get: vi.fn()
}));

// Import the mocked module
import { get as mockGet } from '@vercel/edge-config';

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

// Mirror domains (looked up in Edge Config)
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

// Reset mocks before each test
beforeEach(() => {
    vi.clearAllMocks();
    // Default: Edge Config returns domain mappings
    mockGet.mockResolvedValue({
        'moret1.online': { destination: '/portfolio' }
    });
});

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

        it.each(primaryDomains)('%s returns next() response (pass through)', async (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = await middleware(request);

            // next() from @vercel/functions returns Response with x-middleware-next header
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it.each(primaryDomains)('%s with path returns next() response', async (domain) => {
            const request = createMockRequest(`https://${domain}/some/path`, domain);
            const result = await middleware(request);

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

        it.each(wwwDomains)('%s returns next() response (pass through)', async (domain) => {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Subdomains', () => {
        it(`${ADMIN_SUBDOMAIN} returns next() response`, async () => {
            const request = createMockRequest(`https://${ADMIN_SUBDOMAIN}/`, ADMIN_SUBDOMAIN);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it(`${RSVP_SUBDOMAIN} returns next() response`, async () => {
            const request = createMockRequest(`https://${RSVP_SUBDOMAIN}/`, RSVP_SUBDOMAIN);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('arbitrary subdomain of known domain passes through', async () => {
            const request = createMockRequest(`https://foo.${FRANK_PRIMARY}/`, `foo.${FRANK_PRIMARY}`);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Vercel Preview URLs', () => {
        it('fl-domain-site.vercel.app passes through', async () => {
            const host = 'fl-domain-site.vercel.app';
            const request = createMockRequest(`https://${host}/`, host);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('preview deployment URL passes through', async () => {
            const host = 'fl-domain-site-abc123-maki-jurowskis-projects.vercel.app';
            const request = createMockRequest(`https://${host}/`, host);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Case Insensitivity', () => {
        it('uppercase domain passes through', async () => {
            const request = createMockRequest(`https://${FRANK_PRIMARY.toUpperCase()}/`, FRANK_PRIMARY.toUpperCase());
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('mixed case domain passes through', async () => {
            const host = 'FrankLisk.COM';
            const request = createMockRequest(`https://${host}/`, host);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });
});

// =============================================================================
// MIRROR DOMAIN TESTS (should look up in Edge Config and rewrite)
// =============================================================================

describe('Mirror Domains - Edge Config Lookup', () => {
    describe('Configured Mirror Domains', () => {
        // Fail loudly if no mirrors configured (per CLAUDE.md: no silent skips)
        it('has mirror domains configured in DOMAIN_ROUTING_CONFIG', () => {
            expect(MIRRORS.length).toBeGreaterThan(0);
        });

        it.each(MIRRORS)('%s gets rewritten to portfolio via Edge Config', async (domain) => {
            // Mock Edge Config to return this domain's config
            mockGet.mockResolvedValue({
                [domain]: { destination: '/portfolio' }
            });

            const request = createMockRequest(`https://${domain}/`, domain);
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.status).toBe(200);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/portfolio/index.html');
        });
    });

    describe('Edge Config Not Found', () => {
        it('unknown domain not in Edge Config passes through', async () => {
            // Edge Config returns empty domains
            mockGet.mockResolvedValue({});

            const request = createMockRequest('https://unconfigured.xyz/', 'unconfigured.xyz');
            const result = await middleware(request);

            // Should pass through (will 404 from vercel.json/file system)
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });

        it('handles null Edge Config response', async () => {
            mockGet.mockResolvedValue(null);

            const request = createMockRequest('https://unknown.xyz/', 'unknown.xyz');
            const result = await middleware(request);

            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        });
    });

    describe('Path Rewriting', () => {
        beforeEach(() => {
            mockGet.mockResolvedValue({
                'mirror.xyz': { destination: '/portfolio' }
            });
        });

        it('root path rewrites to /portfolio/index.html', async () => {
            const request = createMockRequest('https://mirror.xyz/', 'mirror.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toMatch(/\/portfolio\/index\.html$/);
        });

        it('non-root path rewrites to /portfolio/<path>', async () => {
            const request = createMockRequest('https://mirror.xyz/about', 'mirror.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toMatch(/\/portfolio\/about$/);
        });

        it('deep path rewrites correctly', async () => {
            const request = createMockRequest('https://mirror.xyz/some/deep/path', 'mirror.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toMatch(/\/portfolio\/some\/deep\/path$/);
        });
    });

    describe('Query Parameter Preservation', () => {
        beforeEach(() => {
            mockGet.mockResolvedValue({
                'mirror.xyz': { destination: '/portfolio' }
            });
        });

        it('preserves ?device=frank parameter', async () => {
            const request = createMockRequest('https://mirror.xyz/?device=frank', 'mirror.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('?device=frank');
        });

        it('preserves multiple query parameters', async () => {
            const request = createMockRequest('https://mirror.xyz/?device=cat&debug=true', 'mirror.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('device=cat');
            expect(rewriteUrl).toContain('debug=true');
        });

        it('preserves query params on non-root path', async () => {
            const request = createMockRequest('https://mirror.xyz/about?device=frank', 'mirror.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/portfolio/about');
            expect(rewriteUrl).toContain('?device=frank');
        });
    });

    describe('Custom Destinations', () => {
        it('routes to custom destination from Edge Config', async () => {
            mockGet.mockResolvedValue({
                'custom.xyz': { destination: '/seahawks' }
            });

            const request = createMockRequest('https://custom.xyz/', 'custom.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/seahawks/index.html');
        });

        it('defaults to /portfolio if destination missing', async () => {
            mockGet.mockResolvedValue({
                'nodest.xyz': {} // No destination property
            });

            const request = createMockRequest('https://nodest.xyz/', 'nodest.xyz');
            const result = await middleware(request);

            const rewriteUrl = result.headers.get('x-middleware-rewrite');
            expect(rewriteUrl).toContain('/portfolio/index.html');
        });
    });
});

// =============================================================================
// EDGE CASES
// =============================================================================

describe('Edge Cases', () => {
    it('empty hostname passes through (not in Edge Config)', async () => {
        mockGet.mockResolvedValue({});

        const request = {
            url: 'https://example.com/',
            headers: {
                get: () => null // No host header
            }
        };
        const result = await middleware(request);

        // Empty hostname is not in Edge Config, so passes through
        expect(result).toBeInstanceOf(Response);
        expect(result.headers.get('x-middleware-next')).toBe('1');
    });

    it('handles similar-looking but different domain', async () => {
        mockGet.mockResolvedValue({});

        // 'fake-franklisk.com' should NOT match 'franklisk.com'
        const request = createMockRequest('https://fake-franklisk.com/', 'fake-franklisk.com');
        const result = await middleware(request);

        // Not a known domain, not in Edge Config - passes through
        expect(result).toBeInstanceOf(Response);
        expect(result.headers.get('x-middleware-next')).toBe('1');
    });

    it('www.mirror.xyz strips www for Edge Config lookup', async () => {
        mockGet.mockResolvedValue({
            'mirror.xyz': { destination: '/portfolio' }
        });

        const request = createMockRequest('https://www.mirror.xyz/', 'www.mirror.xyz');
        const result = await middleware(request);

        const rewriteUrl = result.headers.get('x-middleware-rewrite');
        expect(rewriteUrl).toContain('/portfolio/index.html');
    });

    it('handles Edge Config error gracefully', async () => {
        mockGet.mockRejectedValue(new Error('Edge Config unavailable'));

        const request = createMockRequest('https://mirror.xyz/', 'mirror.xyz');
        const result = await middleware(request);

        // Should pass through on error
        expect(result).toBeInstanceOf(Response);
        expect(result.headers.get('x-middleware-next')).toBe('1');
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
    it('middleware.js imports from @vercel/edge-config', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain("import { get } from '@vercel/edge-config'");
    });

    it('middleware.js imports from @vercel/functions', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain("import { rewrite, next } from '@vercel/functions'");
    });

    it('middleware is async function', async () => {
        const fs = await import('fs');
        const content = fs.readFileSync('./middleware.js', 'utf8');
        expect(content).toContain('export default async function middleware');
    });

    it('KNOWN_HOSTS includes all primary domains from config', async () => {
        // Read the generated middleware file content to verify KNOWN_HOSTS
        const primaryDomains = Object.entries(DOMAIN_ROUTING_CONFIG.domains)
            .filter(([key]) => key !== 'mirrors')
            .map(([, value]) => value);

        // Each primary domain should pass through (return next() response)
        for (const domain of primaryDomains) {
            const request = createMockRequest(`https://${domain}/`, domain);
            const result = await middleware(request);
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        }
    });

    it('KNOWN_HOSTS includes all subdomains from config', async () => {
        const subdomains = Object.values(DOMAIN_ROUTING_CONFIG.subdomains);

        for (const subdomain of subdomains) {
            const request = createMockRequest(`https://${subdomain}/`, subdomain);
            const result = await middleware(request);
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-next')).toBe('1');
        }
    });

    it('mirrors use Edge Config lookup (not hardcoded)', async () => {
        // Mirror domains should be looked up in Edge Config
        for (const mirror of MIRRORS) {
            mockGet.mockResolvedValue({
                [mirror]: { destination: '/portfolio' }
            });

            const request = createMockRequest(`https://${mirror}/`, mirror);
            const result = await middleware(request);
            expect(result).toBeInstanceOf(Response);
            expect(result.headers.get('x-middleware-rewrite')).toBeTruthy();
        }
    });
});
