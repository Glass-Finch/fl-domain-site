/**
 * Tests for build.js
 *
 * Tests the build script that generates index.html from:
 * - portfolio-config.js (SEO config)
 * - js/domain-routing.js (domain redirects)
 * - index.template.html (HTML template)
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { extractSeoFromConfig, generateDomainRoutingScript, extractDomainRoutes, generatePortfolioConfigJS, showDiff, checkForLocalChanges } from '../build.js';
import { PORTFOLIO_CONFIG } from '../portfolio-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

// Shorthand for domain config (naming convention: UPPER_SNAKE matching config key suffix)
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.frank_primary_domain;
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.seahawks_domain;
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.cat_redirect_domain;
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.summer_save_file_domain;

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
        expect(seo.canonicalUrl).toBe(`https://${FRANK_PRIMARY}`);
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

        // cat_redirect_domain now redirects to /blog/ where conditional-iframe.js handles device routing
        expect(routes).toHaveLength(5);
        expect(routes[0]).toEqual({ domain: SEAHAWKS, basePath: '/updates/' });
        expect(routes[1]).toEqual({ domain: CAT_REDIRECT, basePath: '/blog/' });
        expect(routes[2]).toEqual({ domain: 'notfranklisk.com', basePath: '/not-frank.html' });
        expect(routes[3]).toEqual({ domain: SUMMER_SAVE, basePath: '/blog/' });
        expect(routes[4]).toEqual({ domain: `rsvp.${FRANK_PRIMARY}`, basePath: '/rsvp/' });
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
        expect(script).toContain(`hostname.includes('${SEAHAWKS}')`);
        expect(script).toContain('/updates/');
        expect(script).toContain(`hostname.includes('${CAT_REDIRECT}')`);
        expect(script).toContain(`hostname.includes('${SUMMER_SAVE}')`);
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

        expect(output).toContain('AUTO-GENERATED FILE - DO NOT EDIT DIRECTLY');
        expect(output).toContain('WILL BE OVERWRITTEN on next build');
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

describe('showDiff', () => {
    let consoleErrorSpy;

    beforeEach(() => {
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        consoleErrorSpy.mockRestore();
    });

    test('shows no output for identical content', () => {
        const content = 'line 1\nline 2\nline 3';
        showDiff(content, content);
        expect(consoleErrorSpy).not.toHaveBeenCalled();
    });

    test('shows changed lines with -/+ prefix', () => {
        const expected = 'line 1\nline 2\nline 3';
        const actual = 'line 1\nchanged line\nline 3';
        showDiff(expected, actual);

        // Should show removed line and added line
        expect(consoleErrorSpy).toHaveBeenCalledWith('- line 2');
        expect(consoleErrorSpy).toHaveBeenCalledWith('+ changed line');
    });

    test('handles added lines', () => {
        const expected = 'line 1\nline 2';
        const actual = 'line 1\nline 2\nline 3';
        showDiff(expected, actual);

        // Line 3 only exists in actual
        expect(consoleErrorSpy).toHaveBeenCalledWith('+ line 3');
    });

    test('handles removed lines', () => {
        const expected = 'line 1\nline 2\nline 3';
        const actual = 'line 1\nline 2';
        showDiff(expected, actual);

        // Line 3 only exists in expected
        expect(consoleErrorSpy).toHaveBeenCalledWith('- line 3');
    });

    test('truncates at 20 lines with continuation message', () => {
        // Create content with more than 20 differing lines
        const expectedLines = Array.from({ length: 30 }, (_, i) => `expected line ${i}`);
        const actualLines = Array.from({ length: 30 }, (_, i) => `actual line ${i}`);

        showDiff(expectedLines.join('\n'), actualLines.join('\n'));

        // Should show truncation message
        const calls = consoleErrorSpy.mock.calls.flat();
        const truncationCall = calls.find(call => call.includes('more lines differ'));
        expect(truncationCall).toBeTruthy();
    });
});

describe('checkForLocalChanges', () => {
    let consoleWarnSpy;
    let consoleErrorSpy;
    let tempDir;
    let tempFilePath;

    beforeEach(() => {
        consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        // Create a temp directory for test files
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-test-'));
        tempFilePath = path.join(tempDir, 'test-config.js');
    });

    afterEach(() => {
        consoleWarnSpy.mockRestore();
        consoleErrorSpy.mockRestore();
        // Clean up temp files
        if (fs.existsSync(tempFilePath)) {
            fs.unlinkSync(tempFilePath);
        }
        if (fs.existsSync(tempDir)) {
            fs.rmdirSync(tempDir);
        }
    });

    test('does nothing if file does not exist', () => {
        const nonExistentPath = path.join(tempDir, 'nonexistent.js');
        checkForLocalChanges('new content', nonExistentPath);

        expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    test('does nothing if content matches', () => {
        const content = 'matching content';
        fs.writeFileSync(tempFilePath, content);

        checkForLocalChanges(content, tempFilePath);

        expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    test('warns if content differs', () => {
        fs.writeFileSync(tempFilePath, 'local content');

        checkForLocalChanges('new content from supabase', tempFilePath);

        // Should show warning
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('WARNING'));
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('OVERWRITTEN'));
    });

    test('shows diff when content differs', () => {
        fs.writeFileSync(tempFilePath, 'local line 1\nlocal line 2');

        checkForLocalChanges('new line 1\nnew line 2', tempFilePath);

        // Should show diff header
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('What will be lost'));
        // showDiff outputs to console.error
        expect(consoleErrorSpy).toHaveBeenCalled();
    });
});
