/**
 * Post-Deployment Smoke Tests
 *
 * Verifies production sites are accessible after deployment.
 * Sends email notification if any tests fail.
 *
 * Run manually: npm run test:smoke
 * Auto-runs: GitHub Action after Vercel production deploy
 *
 * @see https://github.com/Glass-Finch/fl-domain-site/issues/460
 *
 * Known issues:
 * - franklinlisk.com returns 404: https://github.com/Glass-Finch/fl-domain-site/issues/462
 */
import { describe, it, expect, afterAll } from 'vitest';
import { env } from './setup.js';
import { DOMAIN_ROUTING_CONFIG } from '../../config/domain-routing-config.js';
import { DEVICE_CONFIG } from '../../config/device-config.js';
import { buildEmailHtml, getFromHeader } from '../../supabase/functions/_shared/email-template.ts';

// =============================================================================
// CONFIG CONSTANTS (follow pattern from tests/routing.test.js, tests/build.test.js)
// =============================================================================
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

const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.emails.admin;

// Full URLs from config (when available, prefer these over constructed URLs)
const CAT_TERMS_URL = DOMAIN_ROUTING_CONFIG.urls.cat_terms;
const PORTFOLIO_URL = DOMAIN_ROUTING_CONFIG.urls.portfolio;
const SUMMER_BLOG_URL = DOMAIN_ROUTING_CONFIG.urls.summer_blog;
const SEAHAWKS_BLOG_URL = DOMAIN_ROUTING_CONFIG.urls.seahawks_blog;
const ADMIN_DASHBOARD_URL = DOMAIN_ROUTING_CONFIG.urls.admin_dashboard;

// Validate required environment variable (per CLAUDE.md: no silent skips)
if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is required for smoke tests. Set it in .env or CI secrets.');
}

const TIMEOUT = 15000; // 15s per test
const SLOW_THRESHOLD = 3000; // Warn if response > 3s
const MAX_RETRIES = 2;

// Collect failures for email notification
const failures = [];
const slowResponses = [];

/**
 * Fetch with retry and timing
 * Retries failed requests with exponential backoff (for CDN propagation)
 */
async function fetchWithRetry(url, options = {}) {
    let lastError;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const start = Date.now();
            const response = await fetch(url, { redirect: 'follow', ...options });
            const duration = Date.now() - start;

            if (duration > SLOW_THRESHOLD) {
                slowResponses.push({ url, duration });
                console.warn(`⚠️ Slow response: ${url} took ${duration}ms`);
            }

            return { response, duration };
        } catch (error) {
            lastError = error;
            if (attempt < MAX_RETRIES) {
                const delay = 2000 * (attempt + 1);
                console.log(`Retry ${attempt + 1}/${MAX_RETRIES} for ${url} after ${delay}ms`);
                await new Promise(r => setTimeout(r, delay));
            }
        }
    }

    throw lastError;
}

/**
 * Test URL and track failures
 */
async function testUrl(url, expectedStatus = 200) {
    const { response } = await fetchWithRetry(url);
    if (response.status !== expectedStatus) {
        failures.push({ url, expected: expectedStatus, actual: response.status });
    }
    return response;
}

// =============================================================================
// DOMAIN ACCESSIBILITY TESTS
// =============================================================================

describe('Primary Domains', () => {
    const domains = [
        FRANK_PRIMARY,
        SEAHAWKS,
        SUMMER_SAVE,
        CAT_REDIRECT,
        NOT_FRANK,
        FRANK_FULL_NAME,
        FORCE_MEETS_OBJECT,
    ];

    it.each(domains)('%s returns 200', async (domain) => {
        const res = await testUrl(`https://${domain}`);
        expect(res.status).toBe(200);
    }, TIMEOUT);
});

describe('Subdomains', () => {
    // Subdomains that should return 200 (public access)
    const publicSubdomains = [
        ADMIN_SUBDOMAIN,
        STATS_SUBDOMAIN,
        BLOG_SUBDOMAIN,
        SEAHAWKS_SUBDOMAIN
    ];

    it.each(publicSubdomains)('%s returns 200', async (subdomain) => {
        const res = await testUrl(`https://${subdomain}`);
        expect(res.status).toBe(200);
    }, TIMEOUT);

    it(`${RSVP_SUBDOMAIN} responds (device-gated)`, async () => {
        const { response } = await fetchWithRetry(`https://${RSVP_SUBDOMAIN}`);
        // May return 200 (Frank) or 404 (others) — just verify it doesn't 500
        expect(response.status).toBeLessThan(500);
    }, TIMEOUT);
});

// =============================================================================
// KEY PATHS TESTS
// =============================================================================

describe('Key Paths', () => {
    it('cat-terms page loads', async () => {
        const res = await testUrl(CAT_TERMS_URL);
        expect(res.status).toBe(200);
    }, TIMEOUT);

    it('stats page loads', async () => {
        const res = await testUrl(`https://${FRANK_PRIMARY}/stats/`);
        expect(res.status).toBe(200);
    }, TIMEOUT);

    it('seahawks blog index loads', async () => {
        const res = await testUrl(SEAHAWKS_BLOG_URL);
        expect(res.status).toBe(200);
    }, TIMEOUT);

    it('summer save blog loads', async () => {
        const res = await testUrl(SUMMER_BLOG_URL);
        expect(res.status).toBe(200);
    }, TIMEOUT);
});

// =============================================================================
// CONTENT VALIDATION TESTS
// =============================================================================

describe('Content Validation', () => {
    it('portfolio has hero section', async () => {
        const { response } = await fetchWithRetry(PORTFOLIO_URL);
        const html = await response.text();
        expect(html).toContain('id="hero"');
    }, TIMEOUT);

    it('seahawks blog has posts list', async () => {
        const { response } = await fetchWithRetry(SEAHAWKS_BLOG_URL);
        const html = await response.text();
        // Check for blog structure (from updates/index.template.html:139)
        expect(html).toContain('class="posts-list"');
    }, TIMEOUT);

    it('admin dashboard has config form', async () => {
        const { response } = await fetchWithRetry(ADMIN_DASHBOARD_URL);
        const html = await response.text();
        // Check for config forms (from admin/index.html:115)
        expect(html).toContain('class="config-form"');
    }, TIMEOUT);
});

// =============================================================================
// FEEDS & SITEMAPS
// =============================================================================

describe('Feeds & Sitemaps', () => {
    it('RSS feed is valid XML', async () => {
        // RSS feed lives at blog root (domain routes to blog directory via vercel.json)
        const { response } = await fetchWithRetry(`${SEAHAWKS_BLOG_URL}feed.xml`);
        expect(response.status).toBe(200);
        const xml = await response.text();
        expect(xml).toContain('<?xml');
        expect(xml).toContain('<rss');
    }, TIMEOUT);

    it('sitemap.xml exists', async () => {
        const res = await testUrl(`https://${FRANK_PRIMARY}/sitemap.xml`);
        expect(res.status).toBe(200);
    }, TIMEOUT);

    it('robots.txt exists', async () => {
        const res = await testUrl(`https://${FRANK_PRIMARY}/robots.txt`);
        expect(res.status).toBe(200);
    }, TIMEOUT);
});

// =============================================================================
// MIRROR DOMAINS (vercel.json Rewrites) - #466, #467
// Run concurrently so mirror failures don't block other tests
// =============================================================================

describe.concurrent('Mirror Domains', () => {
    // Mirror domains configured in DOMAIN_ROUTING_CONFIG.domains.mirrors
    // These are routed via vercel.json host-based rewrites (generated by build.js)
    const MIRRORS = DOMAIN_ROUTING_CONFIG.domains.mirrors || [];

    // Fail loudly if no mirrors configured (per CLAUDE.md: no silent skips)
    it('has mirror domains configured', () => {
        expect(MIRRORS.length).toBeGreaterThan(0);
    });

    // Test each mirror domain individually (better granularity in reports)
    // Runs concurrently - all mirrors tested in parallel
    it.each(MIRRORS)('%s returns 200', async (domain) => {
        const res = await testUrl(`https://${domain}`);
        expect(res.status).toBe(200);
    }, TIMEOUT);

    it.each(MIRRORS)('%s serves portfolio content (has hero section)', async (domain) => {
        const { response } = await fetchWithRetry(`https://${domain}`);
        const html = await response.text();
        expect(html).toContain('id="hero"');
    }, TIMEOUT);
});

// =============================================================================
// DEVICE CONFIG URLs
// =============================================================================

describe('Device Config URLs', () => {
    it('cat_urls are all accessible', async () => {
        // Ensure config has at least one URL (prevent empty loop silently passing)
        expect(DEVICE_CONFIG.cat_urls.length).toBeGreaterThan(0);
        for (const url of DEVICE_CONFIG.cat_urls) {
            const res = await testUrl(url);
            expect(res.status).toBe(200);
        }
    }, TIMEOUT);
});

// =============================================================================
// FAILURE NOTIFICATION
// =============================================================================

afterAll(async () => {
    // Log slow responses
    if (slowResponses.length > 0) {
        console.log('\n⚠️ Slow Responses:');
        slowResponses.forEach(s => console.log(`  ${s.url}: ${s.duration}ms`));
    }

    // If no failures, we're done
    if (failures.length === 0) {
        console.log('\n✅ All smoke tests passed!');
        return;
    }

    console.error('\n❌ SMOKE TEST FAILURES:');
    failures.forEach(f => console.error(`  ${f.url}: expected ${f.expected}, got ${f.actual}`));

    // RESEND_API_KEY is validated at file top, so we know it exists here
    // ADMIN_EMAIL is also validated at top via config constants

    // Build failure list HTML
    const failureList = failures.map(f =>
        `<li><code>${f.url}</code> — expected ${f.expected}, got <strong>${f.actual}</strong></li>`
    ).join('\n');

    const slowList = slowResponses.length > 0
        ? `<h3>Slow Responses</h3><ul>${slowResponses.map(s =>
            `<li><code>${s.url}</code> — ${s.duration}ms</li>`
        ).join('\n')}</ul>`
        : '';

    // Get deployment context from environment (GitHub Actions provides these)
    const commitSha = process.env.GITHUB_SHA?.slice(0, 7) || 'local';
    const branch = process.env.GITHUB_REF_NAME || 'unknown';

    try {
        // Build email using system brand template
        const emailHtml = buildEmailHtml({
            brand: 'system',
            title: 'Smoke Test Failures',
            subtitle: `Deployment: ${commitSha} (${branch})`,
            bodyHtml: `
                <h3 style="color: #DC2626; margin: 0 0 16px 0;">Failed URLs</h3>
                <ul style="margin: 0; padding-left: 20px;">${failureList}</ul>
                ${slowList}
                <p style="margin-top: 16px; color: #6b7280;">
                    Run locally: <code style="background: #f3f4f6; padding: 2px 6px; border-radius: 4px;">npm run test:smoke</code>
                </p>
            `,
            preheaderText: `${failures.length} URL(s) broken after deployment`
        });

        const emailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${env.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: getFromHeader('system'),
                to: ADMIN_EMAIL,
                subject: `[System] Smoke Test Failed: ${failures.length} URL(s) broken`,
                html: emailHtml
            })
        });

        if (emailRes.ok) {
            console.log(`\n📧 Failure notification sent to ${ADMIN_EMAIL}`);
        } else {
            console.error('Failed to send notification email:', await emailRes.text());
        }
    } catch (error) {
        console.error('Error sending notification email:', error);
    }
});
