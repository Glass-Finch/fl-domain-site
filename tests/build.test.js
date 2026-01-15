/**
 * Tests for build.js
 *
 * Tests the build script that generates index.html from:
 * - portfolio-config.js (SEO config)
 * - js/domain-routing.js (domain redirects)
 * - index.template.html (HTML template)
 */

import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractSeoFromConfig, generateDomainRoutingScript, extractDomainRoutes, generatePortfolioConfigJS } from '../build.js';
import { PORTFOLIO_CONFIG } from '../portfolio-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');

describe('extractSeoFromConfig', () => {
    test('extracts SEO title from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.title).toBe('Frank Lisk | Electrician & Artist | Cedar Rapids, Iowa');
    });

    test('extracts SEO description from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.description).toContain('Illuminating lives with line, light, and wire');
    });

    test('extracts SEO keywords from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.keywords).toContain('Frank Lisk');
        expect(seo.keywords).toContain('Cedar Rapids');
    });

    test('extracts canonical URL from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.canonicalUrl).toBe('https://franklisk.com');
    });

    test('extracts OG meta values from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.og.title).toBe('Frank Lisk | Electrician & Artist');
        expect(seo.og.description).toBe('Illuminating lives with line, light, and wire.');
        expect(seo.og.type).toBe('profile');
        expect(seo.og.siteName).toBe('FrankLisk.com');
    });

    test('throws error if seo section not found', () => {
        const badConfig = { hero: {} };
        expect(() => extractSeoFromConfig(badConfig)).toThrow('Config missing seo section');
    });

    test('handles config with seo section', () => {
        const config = {
            seo: {
                title: '',
                description: '',
                keywords: '',
                author: '',
                canonicalUrl: '',
                og: { title: '', description: '', type: '', siteName: '' }
            }
        };
        const seo = extractSeoFromConfig(config);
        expect(seo.title).toBe('');
        expect(seo.description).toBe('');
        expect(seo.keywords).toBe('');
    });

    test('extracts values with special characters in content', () => {
        const config = {
            seo: {
                title: 'Frank & Jane | Artists',
                description: 'Art with <heart> and creativity',
                keywords: 'art, design, creativity',
                author: 'Frank Lisk',
                canonicalUrl: 'https://example.com',
                og: { title: 'Frank & Jane', description: 'Art with love', type: 'profile', siteName: 'Site' }
            }
        };
        const seo = extractSeoFromConfig(config);
        expect(seo.title).toBe('Frank & Jane | Artists');
        expect(seo.description).toContain('<heart>');
    });
});

describe('extractDomainRoutes', () => {
    test('extracts routes from domain-routing.js', () => {
        const routingContent = fs.readFileSync(path.join(ROOT, 'js', 'domain-routing.js'), 'utf8');
        const routes = extractDomainRoutes(routingContent);

        expect(routes).toHaveLength(5);
        expect(routes[0]).toEqual({ domain: 'fucktheseahawks.com', basePath: '/updates/' });
        expect(routes[1]).toEqual({ domain: 'catmoodyisabusive.com', basePath: '/blog/' });
        expect(routes[2]).toEqual({ domain: 'notfranklisk.com', basePath: '/not-frank.html' });
        expect(routes[3]).toEqual({ domain: 'summersavefile.com', basePath: '/blog/' });
        expect(routes[4]).toEqual({ domain: 'rsvp.franklisk.com', basePath: '/rsvp/' });
    });

    test('returns empty array for content with no routes', () => {
        const routes = extractDomainRoutes('export function foo() { return null; }');
        expect(routes).toHaveLength(0);
    });

    test('handles malformed hostname.includes pattern without crashing', () => {
        const content = `if (hostname.includes('broken)) {`;  // missing quote
        const routes = extractDomainRoutes(content);
        expect(routes).toHaveLength(0);
    });

    test('handles route with no path', () => {
        const content = `if (hostname.includes('test.com')) { return null; }`;
        const routes = extractDomainRoutes(content);
        expect(routes).toHaveLength(0);
    });

    test('extracts route when path uses template literals', () => {
        const content = `if (hostname.includes('test.com')) {
            return \`/path/\`;
        }`;
        const routes = extractDomainRoutes(content);
        expect(routes).toContainEqual({ domain: 'test.com', basePath: '/path/' });
    });

    test('handles domain with hyphens', () => {
        const content = `if (hostname.includes('my-site.com')) {
            return '/hyphen-path/';
        }`;
        const routes = extractDomainRoutes(content);
        expect(routes).toContainEqual({ domain: 'my-site.com', basePath: '/hyphen-path/' });
    });
});

describe('generateDomainRoutingScript', () => {
    test('generates IIFE wrapper', () => {
        const routingContent = fs.readFileSync(path.join(ROOT, 'js', 'domain-routing.js'), 'utf8');
        const script = generateDomainRoutingScript(routingContent);

        expect(script).toContain('(function()');
        expect(script).toContain('})();');
    });

    test('includes routes extracted from source file', () => {
        const routingContent = fs.readFileSync(path.join(ROOT, 'js', 'domain-routing.js'), 'utf8');
        const script = generateDomainRoutingScript(routingContent);

        // These should come from the parsed source file
        expect(script).toContain("hostname.includes('fucktheseahawks.com')");
        expect(script).toContain('/updates/');
        expect(script).toContain("hostname.includes('catmoodyisabusive.com')");
        expect(script).toContain('/blog/');
    });

    test('includes sessionStorage tracking', () => {
        const routingContent = fs.readFileSync(path.join(ROOT, 'js', 'domain-routing.js'), 'utf8');
        const script = generateDomainRoutingScript(routingContent);

        expect(script).toContain("sessionStorage.setItem('domain_redirect'");
    });

    test('includes device parameter handling', () => {
        const routingContent = fs.readFileSync(path.join(ROOT, 'js', 'domain-routing.js'), 'utf8');
        const script = generateDomainRoutingScript(routingContent);

        expect(script).toContain("params.get('device')");
        expect(script).toContain('deviceParam');
    });

    test('throws error if no routes found', () => {
        expect(() => generateDomainRoutingScript('export function foo() {}')).toThrow('No domain routes found');
    });

    test('generates correct script for single route', () => {
        const content = `if (hostname.includes('test.com')) {
            return '/single/';
        }`;
        const script = generateDomainRoutingScript(content);
        expect(script).toContain("hostname.includes('test.com')");
        expect(script).toContain('/single/');
        expect(script).toContain('window.location.replace(url)');
    });

    test('handles domain with hyphens in generated script', () => {
        const content = `if (hostname.includes('my-hyphen-site.com')) {
            return '/path/';
        }`;
        const script = generateDomainRoutingScript(content);
        expect(script).toContain("hostname.includes('my-hyphen-site.com')");
    });

    test('includes pathname check in generated script', () => {
        const content = `if (hostname.includes('test.com')) {
            return '/path/';
        }`;
        const script = generateDomainRoutingScript(content);
        expect(script).toContain("pathname === '/'");
    });
});

describe('generatePortfolioConfigJS', () => {
    test('generates valid ES module with PORTFOLIO_CONFIG export', () => {
        const config = { seo: { title: 'Test' }, hero: { name: 'Test' } };
        const output = generatePortfolioConfigJS(config);

        expect(output).toContain('export const PORTFOLIO_CONFIG');
        expect(output).toContain('"seo"');
        expect(output).toContain('"title": "Test"');
    });

    test('includes Supabase credentials in output', () => {
        const config = { seo: { title: 'Test' } };
        const output = generatePortfolioConfigJS(config);

        expect(output).toContain('"supabase"');
        expect(output).toContain('"url"');
        expect(output).toContain('"anonKey"');
        expect(output).toContain('qgyxffmvtnjgwdnrpvaz.supabase.co');
    });

    test('includes auto-generated header comment', () => {
        const config = { seo: { title: 'Test' } };
        const output = generatePortfolioConfigJS(config);

        expect(output).toContain('AUTO-GENERATED');
        expect(output).toContain('Do not edit directly');
    });

    test('produces valid JSON structure', () => {
        const config = { seo: { title: 'Test "quoted"' }, hero: { name: "Frank's Site" } };
        const output = generatePortfolioConfigJS(config);

        // Extract the JSON from the output
        const jsonMatch = output.match(/PORTFOLIO_CONFIG = (\{[\s\S]+\});/);
        expect(jsonMatch).toBeTruthy();

        // Should be parseable
        const parsed = JSON.parse(jsonMatch[1]);
        expect(parsed.seo.title).toBe('Test "quoted"');
        expect(parsed.hero.name).toBe("Frank's Site");
    });
});
