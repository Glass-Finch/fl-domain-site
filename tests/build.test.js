/**
 * Tests for build.js
 *
 * Tests the build script that generates index.html from:
 * - portfolio-config.js (SEO config)
 * - js/domain-routing.js (domain redirects)
 * - index.template.html (HTML template)
 */

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { extractSeoFromConfig, generateDomainRoutingScript, generatePortfolioConfigJS, showDiff, checkForLocalChanges, generateTripUpdatesConfigJS, generateSitemapXML, listSeahawksPostSlugs, generateRobotsTxt, generateBlogSeoConfigJS, generateSeahawksIndexHTML, generateNotFrankHTML, generateBlogIndexHTML, generateStaticPostPages, escapeHTML, estimateReadTime, formatPostDate, extractSlugFromUrl, buildCommentThread } from '../build.js';
import { PORTFOLIO_CONFIG } from '../config/portfolio-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Shorthand for domain config (naming convention: UPPER_SNAKE matching config key suffix)
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.domains.seahawks;
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.domains.cat_redirect;
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.domains.summer_save;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');

describe('extractSeoFromConfig', () => {
    test('extracts SEO title from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.title).toBe('Frank Lisk | Electrician & Artist');
    });

    test('extracts SEO description from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.description).toContain('Illuminating lives with line, light, and wire');
    });

    test('extracts SEO keywords from config', () => {
        const seo = extractSeoFromConfig(PORTFOLIO_CONFIG);
        expect(seo.keywords).toContain('Frank Lisk');
        expect(seo.keywords).not.toContain('Cedar Rapids');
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

describe('generateDomainRoutingScript', () => {
    test('generates IIFE wrapper', () => {
        const script = generateDomainRoutingScript(DOMAIN_ROUTING_CONFIG);

        expect(script).toContain('(function()');
        expect(script).toContain('})();');
    });

    test('includes routes from config', () => {
        const script = generateDomainRoutingScript(DOMAIN_ROUTING_CONFIG);

        // These should come from the config routes
        const seahawksPath = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
        const catBlogPath = DOMAIN_ROUTING_CONFIG.routes.cat_blog.path;
        expect(script).toContain(`hostname.includes('${SEAHAWKS}')`);
        expect(script).toContain(seahawksPath);
        expect(script).toContain(`hostname.includes('${CAT_REDIRECT}')`);
        expect(script).toContain(`hostname.includes('${SUMMER_SAVE}')`);
        expect(script).toContain(catBlogPath);
    });

    test('includes sessionStorage tracking', () => {
        const script = generateDomainRoutingScript(DOMAIN_ROUTING_CONFIG);

        expect(script).toContain("sessionStorage.setItem('domain_redirect'");
    });

    test('includes device parameter handling', () => {
        const script = generateDomainRoutingScript(DOMAIN_ROUTING_CONFIG);

        expect(script).toContain("params.get('device')");
        expect(script).toContain('deviceParam');
    });

    test('throws error if no routes found', () => {
        expect(() => generateDomainRoutingScript({ routes: {} })).toThrow('No routes found');
    });

    test('generates correct script for single route', () => {
        const config = {
            routes: {
                seahawks_blog: { domain: 'test.com', path: '/single/' },
                test_route: { domain: 'test.com', path: '/single/' }
            }
        };
        const script = generateDomainRoutingScript(config);
        expect(script).toContain("hostname.includes('test.com')");
        expect(script).toContain('/single/');
        expect(script).toContain('window.location.replace(url)');
    });

    test('handles domain with hyphens in generated script', () => {
        const config = {
            routes: {
                seahawks_blog: { domain: 'test.com', path: '/test/' },
                hyphen_route: { domain: 'my-hyphen-site.com', path: '/path/' }
            }
        };
        const script = generateDomainRoutingScript(config);
        expect(script).toContain("hostname.includes('my-hyphen-site.com')");
    });

    test('includes pathname check in generated script', () => {
        const config = {
            routes: {
                seahawks_blog: { domain: 'test.com', path: '/test/' },
                test_route: { domain: 'test.com', path: '/path/' }
            }
        };
        const script = generateDomainRoutingScript(config);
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

describe('generateTripUpdatesConfigJS', () => {
    let consoleLogSpy;
    let consoleWarnSpy;

    const UPDATES_DIR = path.join(ROOT, 'rsvp', 'updates');

    beforeEach(() => {
        consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('directory handling', () => {
        test('generates empty config when rsvp/updates directory does not exist', () => {
            vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return false;}
                return fs.existsSync.wrappedMethod.call(fs, p);
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No updates found'));
        });

        test('generates empty config when directory exists but has no markdown files', () => {
            vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return true;}
                return fs.existsSync.wrappedMethod.call(fs, p);
            });
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['readme.txt', 'image.png'];}
                return fs.readdirSync.wrappedMethod.call(fs, p);
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No markdown files found'));
        });
    });

    describe('frontmatter validation', () => {
        test('skips files missing date field in frontmatter', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['missing-date.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('missing-date.md')) {
                    return `---
title: "Test Update"
---

Content here.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining("missing required 'date' or 'title'"));
        });

        test('skips files missing title field in frontmatter', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['missing-title.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('missing-title.md')) {
                    return `---
date: 2026-01-20
---

Content here.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining("missing required 'date' or 'title'"));
        });

        test('skips files with invalid date format', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['invalid-date.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('invalid-date.md')) {
                    return `---
date: "not-a-real-date"
title: "Test Update"
---

Content here.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining("invalid date"));
        });
    });

    describe('image handling', () => {
        test('parses images array format correctly', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['with-images.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('with-images.md')) {
                    return `---
date: 2026-01-20
title: "Update with Images"
images:
  - src: /img/photo1.jpg
    caption: "First photo"
  - src: /img/photo2.jpg
    caption: "Second photo"
---

Content here.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('"src": "/img/photo1.jpg"');
            expect(result).toContain('"caption": "First photo"');
            expect(result).toContain('"src": "/img/photo2.jpg"');
            expect(result).toContain('"caption": "Second photo"');
        });

        test('converts single image shorthand to array', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['single-image.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('single-image.md')) {
                    return `---
date: 2026-01-20
title: "Single Image Update"
image: /img/single.jpg
imageCaption: "Single caption"
---

Content here.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            // Should be in array format even though input was shorthand
            expect(result).toContain('"images": [');
            expect(result).toContain('"src": "/img/single.jpg"');
            expect(result).toContain('"caption": "Single caption"');
        });

        test('handles update with no images', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['no-images.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('no-images.md')) {
                    return `---
date: 2026-01-20
title: "No Images Update"
---

Just text content here.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('"images": []');
        });
    });

    describe('markdown processing', () => {
        test('converts markdown content to HTML', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['markdown.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('markdown.md')) {
                    return `---
date: 2026-01-20
title: "Markdown Test"
---

This has **bold** and *italic* text.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('<strong>bold</strong>');
            expect(result).toContain('<em>italic</em>');
        });

        test('handles special characters in content', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['special.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('special.md')) {
                    return `---
date: 2026-01-20
title: "Special Quoted Title"
---

Content with "quotes" and <html> entities & ampersands.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            // Should be valid JSON - extract and parse the array
            const jsonMatch = result.match(/TRIP_UPDATES_CONFIG = (\[[\s\S]+?\]);/);
            expect(jsonMatch).toBeTruthy();
            const parsed = JSON.parse(jsonMatch[1]);
            expect(parsed[0].title).toBe('Special Quoted Title');
            expect(parsed[0].contentHtml).toContain('&amp;');
        });
    });

    describe('sorting', () => {
        test('sorts updates by date descending (newest first)', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['old.md', 'new.md', 'middle.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('old.md')) {
                    return `---
date: 2026-01-10
title: "Old Update"
---
Old content.`;
                }
                if (p.endsWith('new.md')) {
                    return `---
date: 2026-01-30
title: "New Update"
---
New content.`;
                }
                if (p.endsWith('middle.md')) {
                    return `---
date: 2026-01-20
title: "Middle Update"
---
Middle content.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            // Extract JSON and check order
            const jsonMatch = result.match(/TRIP_UPDATES_CONFIG = (\[[\s\S]+\]);/);
            const updates = JSON.parse(jsonMatch[1]);

            expect(updates[0].title).toBe('New Update');
            expect(updates[1].title).toBe('Middle Update');
            expect(updates[2].title).toBe('Old Update');
        });
    });

    describe('date formatting', () => {
        test('formats date as "Jan 20" style', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['dated.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('dated.md')) {
                    return `---
date: 2026-02-03
title: "February Update"
---
Content.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('"dateFormatted": "Feb 3"');
        });

        test('preserves date in output (gray-matter converts to ISO format)', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['dated.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('dated.md')) {
                    return `---
date: 2026-02-03
title: "Date Test"
---
Content.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            // gray-matter converts YAML dates to Date objects, which JSON.stringify converts to ISO
            expect(result).toContain('"date": "2026-02-03T00:00:00.000Z"');
        });
    });

    describe('output format', () => {
        test('includes auto-generated header comment', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['test.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('test.md')) {
                    return `---
date: 2026-01-20
title: "Test"
---
Content.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('AUTO-GENERATED FILE - DO NOT EDIT DIRECTLY');
            expect(result).toContain('Source of truth: Markdown files in updates directory');
        });

        test('exports TRIP_UPDATES_CONFIG constant', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['test.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('test.md')) {
                    return `---
date: 2026-01-20
title: "Test"
---
Content.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('export const TRIP_UPDATES_CONFIG');
        });
    });

    describe('error handling', () => {
        test('logs warning and continues when file has malformed YAML', () => {
            vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) {return ['malformed.md', 'good.md'];}
                return [];
            });
            vi.spyOn(fs, 'readFileSync').mockImplementation((p) => {
                if (p.endsWith('malformed.md')) {
                    // Malformed YAML that will cause gray-matter to throw
                    return `---
date: 2026-01-20
title: [unclosed bracket
---
Content.`;
                }
                if (p.endsWith('good.md')) {
                    return `---
date: 2026-01-20
title: "Good Update"
---
Good content.`;
                }
                return '';
            });

            const result = generateTripUpdatesConfigJS();

            // Should still process the good file
            expect(result).toContain('"title": "Good Update"');
            expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('Error processing malformed.md'));
        });
    });
});

describe('generateSitemapXML', () => {
    test('generates valid XML structure', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('<?xml version="1.0" encoding="UTF-8"?>');
        expect(result).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
        expect(result).toContain('</urlset>');
    });

    test('includes all domains from config', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG);

        // Should use domain values from config
        expect(result).toContain(FRANK_PRIMARY);
        expect(result).toContain(SEAHAWKS);
        expect(result).toContain(CAT_REDIRECT);
        expect(result).toContain(SUMMER_SAVE);
    });

    test('includes priority and changefreq elements', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('<priority>');
        expect(result).toContain('<changefreq>');
    });

    test('includes RSS feed URL', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('feed.xml');
    });
});

describe('generateSitemapXML public pages only', () => {
    test('leaves out the private admin and stats subdomains', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG, []);

        for (const key of ['admin', 'stats']) {
            expect(result).not.toContain(`https://${DOMAIN_ROUTING_CONFIG.subdomains[key]}/`);
        }
    });

    test('lists the public rsvp subdomain', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG, []);

        expect(result).toContain(`<loc>https://${DOMAIN_ROUTING_CONFIG.subdomains.rsvp}/</loc>`);
    });

    test('lists each static Seahawks post at its canonical address', () => {
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG, ['a-post', 'b-post']);
        const base = `https://${SEAHAWKS}${DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path}posts/`;

        expect(result).toContain(`<loc>${base}a-post</loc>`);
        expect(result).toContain(`<loc>${base}b-post</loc>`);
    });

    test('every post page on disk is in the sitemap and names that address as canonical', () => {
        const slugs = listSeahawksPostSlugs(DOMAIN_ROUTING_CONFIG);
        const result = generateSitemapXML(DOMAIN_ROUTING_CONFIG);
        const seahawksPath = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;

        expect(slugs.length).toBeGreaterThan(0);
        for (const slug of slugs) {
            const loc = `https://${SEAHAWKS}${seahawksPath}posts/${slug}`;
            const html = fs.readFileSync(path.join(process.cwd(), seahawksPath, 'posts', `${slug}.html`), 'utf8');
            expect(result).toContain(`<loc>${loc}</loc>`);
            expect(html).toContain(`<link rel="canonical" href="${loc}">`);
        }
    });
});

describe('public pages can be indexed', () => {
    test.each(['portfolio/index.html', 'seahawks/index.html', 'notfrank/index.html', 'blog/index.html', 'rsvp/index.html'])('%s carries no noindex', file => {
        const html = fs.readFileSync(path.join(process.cwd(), file), 'utf8');

        expect(html).not.toMatch(/<meta[^>]+name=["']robots["'][^>]+noindex/i);
    });
});

describe('generateRobotsTxt', () => {
    test('includes sitemap URL using domain from config', () => {
        const result = generateRobotsTxt(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain(`Sitemap: https://${FRANK_PRIMARY}/sitemap.xml`);
    });

    test('allows ia_archiver crawler', () => {
        const result = generateRobotsTxt(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('User-agent: ia_archiver');
        expect(result).toContain('Allow: /');
    });

    test('allows archive.org_bot crawler', () => {
        const result = generateRobotsTxt(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('User-agent: archive.org_bot');
    });

    test('includes auto-generated header', () => {
        const result = generateRobotsTxt(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('AUTO-GENERATED FILE');
    });
});

describe('generateBlogSeoConfigJS', () => {
    test('includes all domains from config', () => {
        const result = generateBlogSeoConfigJS(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain(FRANK_PRIMARY);
        expect(result).toContain(SEAHAWKS);
        expect(result).toContain(CAT_REDIRECT);
    });

    test('uses admin email from config', () => {
        const result = generateBlogSeoConfigJS(DOMAIN_ROUTING_CONFIG);
        const adminEmail = DOMAIN_ROUTING_CONFIG.emails?.admin;

        if (adminEmail) {
            expect(result).toContain(adminEmail);
        }
    });

    test('generates valid JS export', () => {
        const result = generateBlogSeoConfigJS(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('const SEO_CONFIG');
        expect(result).toContain('primaryName:');
        expect(result).toContain('domains:');
    });

    test('includes auto-generated header', () => {
        const result = generateBlogSeoConfigJS(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain('AUTO-GENERATED FILE');
    });
});

describe('generateSeahawksIndexHTML', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('returns null if template missing', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(false);

        const result = generateSeahawksIndexHTML(DOMAIN_ROUTING_CONFIG);

        expect(result).toBeNull();
    });

    test('replaces SEAHAWKS_URL placeholder with domain from config', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(
            '<link rel="canonical" href="{{SEAHAWKS_URL}}">'
        );

        const result = generateSeahawksIndexHTML(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain(`https://${SEAHAWKS}`);
        expect(result).not.toContain('{{SEAHAWKS_URL}}');
    });
});

describe('generateNotFrankHTML', () => {
    const NOT_FRANK = DOMAIN_ROUTING_CONFIG.domains.not_frank;

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('returns null if template missing', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(false);

        const result = generateNotFrankHTML(DOMAIN_ROUTING_CONFIG);

        expect(result).toBeNull();
    });

    test('replaces NOT_FRANK_URL placeholder with domain from config', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(
            '<link rel="canonical" href="{{NOT_FRANK_URL}}">'
        );

        const result = generateNotFrankHTML(DOMAIN_ROUTING_CONFIG);

        expect(result).toContain(`https://${NOT_FRANK}`);
        expect(result).not.toContain('{{NOT_FRANK_URL}}');
    });
});

describe('generateBlogIndexHTML', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('returns null if template missing', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(false);

        const result = generateBlogIndexHTML(DOMAIN_ROUTING_CONFIG);

        expect(result).toBeNull();
    });

    test('replaces domain placeholders with values from config', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(
            `if (hostname === '{{CAT_REDIRECT_DOMAIN}}') {
                canonical = 'https://{{CAT_REDIRECT_DOMAIN}}';
            } else if (hostname === '{{SUMMER_SAVE_DOMAIN}}') {
                canonical = 'https://{{SUMMER_SAVE_DOMAIN}}';
            } else {
                canonical = 'https://{{FRANK_PRIMARY_DOMAIN}}/blog';
            }`
        );

        const result = generateBlogIndexHTML(DOMAIN_ROUTING_CONFIG);

        // Should contain domain values from config
        expect(result).toContain(CAT_REDIRECT);
        expect(result).toContain(SUMMER_SAVE);
        expect(result).toContain(FRANK_PRIMARY);

        // Should not contain placeholders
        expect(result).not.toContain('{{CAT_REDIRECT_DOMAIN}}');
        expect(result).not.toContain('{{SUMMER_SAVE_DOMAIN}}');
        expect(result).not.toContain('{{FRANK_PRIMARY_DOMAIN}}');
    });

    test('replaces SEO placeholders', () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(
            `<meta name="description" content="{{DEFAULT_DESCRIPTION}}">
            <meta name="keywords" content="{{DEFAULT_KEYWORDS}}">
            <meta name="author" content="{{DEFAULT_AUTHOR}}">`
        );

        const result = generateBlogIndexHTML(DOMAIN_ROUTING_CONFIG);

        // Should not contain SEO placeholders
        expect(result).not.toContain('{{DEFAULT_DESCRIPTION}}');
        expect(result).not.toContain('{{DEFAULT_KEYWORDS}}');
        expect(result).not.toContain('{{DEFAULT_AUTHOR}}');

        // Should contain actual content
        expect(result).toContain('Frank');
    });
});

describe('generateStaticPostPages', () => {
    let writeFileSyncSpy;
    let consoleWarnSpy;

    const mockTemplate = `<!DOCTYPE html>
<html>
<head><title>{{TITLE}} | FuckTheSeahawks.com</title>
<meta name="description" content="{{PREVIEW}}">
<link rel="canonical" href="{{CANONICAL_URL}}">
{{OG_IMAGE}}
<meta property="article:published_time" content="{{PUBLISHED_ISO}}">
</head>
<body>
<!-- {{SLUG}} -->
<h1>{{TITLE}}</h1>
<span title="{{DATE_EXACT}}">{{DATE_RELATIVE}}</span>
<span>{{READ_TIME}}</span>
{{FEATURED_IMAGE}}
<div>{{CONTENT}}</div>
</body>
</html>`;

    const mockPosts = [
        {
            id: 'post-1',
            slug: 'test-post-slug',
            title: 'Test Post Title',
            preview: 'This is a preview',
            content: '<p>Test content here with enough words to make a decent read time estimate.</p>',
            published_at: '2026-01-15T12:00:00Z',
            featured_media: null
        },
        {
            id: 'post-2',
            slug: 'featured-image-post',
            title: 'Post With Image',
            preview: 'Preview with image',
            content: '<p>Content with featured image.</p>',
            published_at: '2026-01-10T12:00:00Z',
            featured_media: {
                url: 'https://example.com/image.jpg',
                caption: 'Image caption'
            }
        }
    ];

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('returns 0 if template missing', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(false);

        const result = await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(result).toBe(0);
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('post.template.html not found'));
    });

    test('returns 0 if no posts found', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([])
        });

        const result = await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(result).toBe(0);
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('No visible posts found'));
    });

    test('generates HTML files for each post', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {});
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockPosts)
        });

        const result = await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(result).toBe(2);
        expect(writeFileSyncSpy).toHaveBeenCalledTimes(2);
    });

    test('replaces title placeholder', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('test-post-slug')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[0]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenContent).toContain('Test Post Title');
        expect(writtenContent).not.toContain('{{TITLE}}');
    });

    test('replaces preview/description placeholder', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('test-post-slug')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[0]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenContent).toContain('This is a preview');
        expect(writtenContent).not.toContain('{{PREVIEW}}');
    });

    test('generates canonical URL using seahawks domain', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('test-post-slug')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[0]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        const seahawksPath = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
        expect(writtenContent).toContain(`https://${SEAHAWKS}${seahawksPath}posts/test-post-slug`);
        expect(writtenContent).not.toContain('{{CANONICAL_URL}}');
    });

    test('includes read time estimate', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('test-post-slug')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[0]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenContent).toMatch(/\d+ min read/);
        expect(writtenContent).not.toContain('{{READ_TIME}}');
    });

    test('includes relative date', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('test-post-slug')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[0]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        // Should have some form of date (relative or absolute)
        expect(writtenContent).not.toContain('{{DATE_RELATIVE}}');
        expect(writtenContent).not.toContain('{{DATE_EXACT}}');
    });

    test('generates featured image HTML when present', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('featured-image-post')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[1]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenContent).toContain('https://example.com/image.jpg');
        expect(writtenContent).toContain('Image caption');
        expect(writtenContent).toContain('og:image');
    });

    test('omits featured image HTML when not present', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            if (path.includes('test-post-slug')) {writtenContent = content;}
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([mockPosts[0]])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenContent).not.toContain('post-featured-image');
        expect(writtenContent).not.toContain('og:image');
    });

    test('handles empty featured_media object gracefully', async () => {
        // Edge case: featured_media is {} instead of null
        const postWithEmptyMedia = {
            id: 'empty-media',
            slug: 'empty-media-post',
            title: 'Post with Empty Media Object',
            preview: 'Preview',
            content: '<p>Content</p>',
            published_at: '2026-01-15T12:00:00Z',
            featured_media: {} // Empty object, not null
        };

        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            writtenContent = content;
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([postWithEmptyMedia])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        // Should NOT include featured image markup for empty object
        expect(writtenContent).not.toContain('post-featured-image');
        expect(writtenContent).not.toContain('og:image');
    });

    test('escapes HTML special characters in title', async () => {
        const postWithSpecialChars = {
            id: 'special',
            slug: 'special-chars',
            title: 'Test <script> & "quotes"',
            preview: 'Preview',
            content: '<p>Content</p>',
            published_at: '2026-01-15T12:00:00Z',
            featured_media: null
        };

        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenContent = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((path, content) => {
            writtenContent = content;
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([postWithSpecialChars])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenContent).toContain('&lt;script&gt;');
        expect(writtenContent).toContain('&amp;');
        expect(writtenContent).toContain('&quot;quotes&quot;');
    });

    test('uses post ID as fallback when slug is missing', async () => {
        const postWithoutSlug = {
            id: 'fallback-id-123',
            slug: null,
            title: 'No Slug Post',
            preview: 'Preview',
            content: '<p>Content</p>',
            published_at: '2026-01-15T12:00:00Z',
            featured_media: null
        };

        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        let writtenPath = '';
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((p) => {
            writtenPath = p;
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([postWithoutSlug])
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(writtenPath).toContain('fallback-id-123.html');
    });

    test('handles fetch error gracefully', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        vi.spyOn(global, 'fetch').mockRejectedValue(new Error('Network error'));

        const result = await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(result).toBe(0);
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('Could not generate post pages'));
    });

    test('handles non-OK fetch response', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: false,
            status: 500
        });

        const result = await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        expect(result).toBe(0);
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('Could not generate post pages'));
    });

    test('writes files to correct directory', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        vi.spyOn(fs, 'readFileSync').mockReturnValue(mockTemplate);
        const writtenPaths = [];
        writeFileSyncSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((filePath) => {
            writtenPaths.push(filePath);
        });
        vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockPosts)
        });

        await generateStaticPostPages(DOMAIN_ROUTING_CONFIG);

        const seahawksDir = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.dir;
        expect(writtenPaths.every(p => p.includes(`${seahawksDir}/posts/`))).toBe(true);
        expect(writtenPaths.some(p => p.endsWith('test-post-slug.html'))).toBe(true);
        expect(writtenPaths.some(p => p.endsWith('featured-image-post.html'))).toBe(true);
    });
});

// =============================================================================
// UNIT TESTS FOR HELPER FUNCTIONS
// These test the helper functions directly for better coverage
// =============================================================================

describe('escapeHTML', () => {
    test('escapes all HTML special characters correctly', () => {
        // Test each character escape works
        expect(escapeHTML('<')).toBe('&lt;');
        expect(escapeHTML('>')).toBe('&gt;');
        expect(escapeHTML('&')).toBe('&amp;');
        expect(escapeHTML('"')).toBe('&quot;');
        expect(escapeHTML("'")).toBe('&#039;');
    });

    test('returns empty string for falsy inputs', () => {
        expect(escapeHTML(null)).toBe('');
        expect(escapeHTML(undefined)).toBe('');
        expect(escapeHTML('')).toBe('');
    });

    test('handles mixed special characters in correct order', () => {
        // The & must be escaped FIRST, otherwise &lt; becomes &amp;lt;
        const input = '<div class="test">Tom & Jerry\'s</div>';
        const expected = '&lt;div class=&quot;test&quot;&gt;Tom &amp; Jerry&#039;s&lt;/div&gt;';
        expect(escapeHTML(input)).toBe(expected);
    });

    test('preserves safe characters unchanged', () => {
        expect(escapeHTML('Hello World 123!')).toBe('Hello World 123!');
    });
});

describe('estimateReadTime', () => {
    test('returns "1 min read" for falsy or short content', () => {
        expect(estimateReadTime(null)).toBe('1 min read');
        expect(estimateReadTime(undefined)).toBe('1 min read');
        expect(estimateReadTime('')).toBe('1 min read');
        expect(estimateReadTime('Short post.')).toBe('1 min read');
    });

    test('calculates read time based on word count (200 wpm)', () => {
        // 400 words / 200 wpm = 2 min, 1000 words = 5 min
        expect(estimateReadTime(Array(400).fill('word').join(' '))).toBe('2 min read');
        expect(estimateReadTime(Array(1000).fill('word').join(' '))).toBe('5 min read');
    });

    test('strips HTML tags before counting and rounds up', () => {
        // HTML tags shouldn't count as words
        const htmlContent = '<p><strong>Hello</strong> world</p>';
        expect(estimateReadTime(htmlContent)).toBe('1 min read');

        // 250 words / 200 wpm = 1.25 min, should round up to 2
        expect(estimateReadTime(Array(250).fill('word').join(' '))).toBe('2 min read');
    });
});

describe('formatPostDate', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        // Set "now" to Jan 22, 2026 at noon UTC
        vi.setSystemTime(new Date('2026-01-22T12:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('returns appropriate relative dates for recent posts', () => {
        expect(formatPostDate('2026-01-22T08:00:00Z').relative).toBe('Today');
        expect(formatPostDate('2026-01-21T12:00:00Z').relative).toBe('Yesterday');
        expect(formatPostDate('2026-01-19T12:00:00Z').relative).toBe('3 days ago');
        expect(formatPostDate('2026-01-15T12:00:00Z').relative).toBe('1 week ago');
        expect(formatPostDate('2026-01-01T12:00:00Z').relative).toBe('3 weeks ago');
    });

    test('returns formatted date for older posts', () => {
        // 30+ days ago same year
        const twoMonthsAgo = formatPostDate('2025-11-22T12:00:00Z');
        expect(twoMonthsAgo.relative).toMatch(/Nov 22/);

        // Different year includes the year
        const lastYear = formatPostDate('2024-06-15T12:00:00Z');
        expect(lastYear.relative).toMatch(/Jun 15/);
        expect(lastYear.relative).toMatch(/2024/);
    });

    test('returns exact date in accessible format', () => {
        const result = formatPostDate('2026-01-15T12:00:00Z');
        expect(result.exact).toContain('January');
        expect(result.exact).toContain('15');
        expect(result.exact).toContain('2026');
    });

    test('handles falsy inputs gracefully', () => {
        expect(formatPostDate(null)).toEqual({ relative: 'Unknown date', exact: '' });
        expect(formatPostDate(undefined)).toEqual({ relative: 'Unknown date', exact: '' });
        expect(formatPostDate('')).toEqual({ relative: 'Unknown date', exact: '' });
    });
});

// =============================================================================
// WORDPRESS BLOG POST GENERATION TESTS
// =============================================================================

describe('extractSlugFromUrl', () => {
    test('extracts slug from standard WordPress URL', () => {
        expect(extractSlugFromUrl('https://franklisk.shubadub.com/2024/01/15/my-post-title/'))
            .toBe('my-post-title');
    });

    test('extracts slug from URL without trailing slash', () => {
        expect(extractSlugFromUrl('https://franklisk.shubadub.com/2024/01/15/another-post'))
            .toBe('another-post');
    });

    test('handles simple paths', () => {
        expect(extractSlugFromUrl('https://example.com/simple-slug'))
            .toBe('simple-slug');
    });

    test('returns empty string for falsy inputs', () => {
        expect(extractSlugFromUrl(null)).toBe('');
        expect(extractSlugFromUrl(undefined)).toBe('');
        expect(extractSlugFromUrl('')).toBe('');
    });

    test('handles URL with only domain (no path)', () => {
        expect(extractSlugFromUrl('https://example.com')).toBe('example.com');
        expect(extractSlugFromUrl('https://example.com/')).toBe('example.com');
    });
});

describe('buildCommentThread', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-22T12:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test('returns no-comments message for empty array', () => {
        const result = buildCommentThread([]);
        expect(result).toContain('No comments yet.');
        expect(result).toContain('no-comments');
    });

    test('returns no-comments message for null input', () => {
        const result = buildCommentThread(null);
        expect(result).toContain('No comments yet.');
    });

    test('renders single comment correctly', () => {
        const comments = [{
            comment_id: 1,
            author_name: 'John Doe',
            comment_text: 'This is a test comment.',
            comment_date: '2026-01-20T12:00:00Z',
            parent_comment_id: null,
            is_maki: false,
            is_frank: false
        }];

        const result = buildCommentThread(comments);

        expect(result).toContain('John Doe');
        expect(result).toContain('This is a test comment.');
        expect(result).toContain('comment-author');
    });

    test('applies color classes for visual distinction (like Seahawks blog)', () => {
        const comments = [
            {
                comment_id: 1,
                author_name: 'First Commenter',
                comment_text: 'First comment',
                comment_date: '2026-01-20T12:00:00Z',
                parent_comment_id: null
            },
            {
                comment_id: 2,
                author_name: 'Second Commenter',
                comment_text: 'Second comment',
                comment_date: '2026-01-20T13:00:00Z',
                parent_comment_id: null
            }
        ];

        const result = buildCommentThread(comments);

        // Should use color classes like Seahawks blog: color-0, color-1, etc.
        expect(result).toContain('color-0');
        expect(result).toContain('color-1');
    });

    test('nests reply comments under parent', () => {
        const comments = [
            {
                comment_id: 1,
                author_name: 'Parent Author',
                comment_text: 'Parent comment',
                comment_date: '2026-01-19T12:00:00Z',
                parent_comment_id: null,
                is_maki: false,
                is_frank: false
            },
            {
                comment_id: 2,
                author_name: 'Reply Author',
                comment_text: 'Reply to parent',
                comment_date: '2026-01-20T12:00:00Z',
                parent_comment_id: 1,
                is_maki: false,
                is_frank: false
            }
        ];

        const result = buildCommentThread(comments);

        expect(result).toContain('Parent Author');
        expect(result).toContain('Reply Author');
        expect(result).toContain('comment-nested');
    });

    test('escapes HTML special characters in author name', () => {
        const comments = [{
            comment_id: 1,
            author_name: '<script>alert("xss")</script>',
            comment_text: 'Comment',
            comment_date: '2026-01-20T12:00:00Z',
            parent_comment_id: null,
            is_maki: false,
            is_frank: false
        }];

        const result = buildCommentThread(comments);

        expect(result).toContain('&lt;script&gt;');
        expect(result).not.toContain('<script>');
    });

    test('escapes HTML special characters in comment text', () => {
        const comments = [{
            comment_id: 1,
            author_name: 'User',
            comment_text: 'Comment with <tags> & "quotes"',
            comment_date: '2026-01-20T12:00:00Z',
            parent_comment_id: null,
            is_maki: false,
            is_frank: false
        }];

        const result = buildCommentThread(comments);

        expect(result).toContain('&lt;tags&gt;');
        expect(result).toContain('&amp;');
        expect(result).toContain('&quot;quotes&quot;');
    });

    test('converts double newlines to paragraph breaks', () => {
        const comments = [{
            comment_id: 1,
            author_name: 'User',
            comment_text: 'Paragraph one.\n\nParagraph two.',
            comment_date: '2026-01-20T12:00:00Z',
            parent_comment_id: null,
            is_maki: false,
            is_frank: false
        }];

        const result = buildCommentThread(comments);

        expect(result).toContain('</p><p>');
    });

    test('converts single newlines to line breaks', () => {
        const comments = [{
            comment_id: 1,
            author_name: 'User',
            comment_text: 'Line one.\nLine two.',
            comment_date: '2026-01-20T12:00:00Z',
            parent_comment_id: null,
            is_maki: false,
            is_frank: false
        }];

        const result = buildCommentThread(comments);

        expect(result).toContain('<br>');
    });

    test('limits nesting depth to 5 levels', () => {
        // Create a chain of 7 nested comments
        const comments = [];
        for (let i = 1; i <= 7; i++) {
            comments.push({
                comment_id: i,
                author_name: `User ${i}`,
                comment_text: `Comment level ${i}`,
                comment_date: '2026-01-20T12:00:00Z',
                parent_comment_id: i === 1 ? null : i - 1,
                is_maki: false,
                is_frank: false
            });
        }

        const result = buildCommentThread(comments);

        // Should have comments up to level 6 (0-5), but level 7 should be excluded
        expect(result).toContain('User 1');
        expect(result).toContain('User 6');
        expect(result).not.toContain('User 7');
    });
});

