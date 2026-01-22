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
import { extractSeoFromConfig, generateDomainRoutingScript, generatePortfolioConfigJS, showDiff, checkForLocalChanges, generateTripUpdatesConfigJS } from '../build.js';
import { PORTFOLIO_CONFIG } from '../portfolio-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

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

describe('generateDomainRoutingScript', () => {
    test('generates IIFE wrapper', () => {
        const script = generateDomainRoutingScript(DOMAIN_ROUTING_CONFIG);

        expect(script).toContain('(function()');
        expect(script).toContain('})();');
    });

    test('includes routes from config', () => {
        const script = generateDomainRoutingScript(DOMAIN_ROUTING_CONFIG);

        // These should come from the config routes
        expect(script).toContain(`hostname.includes('${SEAHAWKS}')`);
        expect(script).toContain('/updates/');
        expect(script).toContain(`hostname.includes('${CAT_REDIRECT}')`);
        expect(script).toContain(`hostname.includes('${SUMMER_SAVE}')`);
        expect(script).toContain('/blog/');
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
                hyphen_route: { domain: 'my-hyphen-site.com', path: '/path/' }
            }
        };
        const script = generateDomainRoutingScript(config);
        expect(script).toContain("hostname.includes('my-hyphen-site.com')");
    });

    test('includes pathname check in generated script', () => {
        const config = {
            routes: {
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
    let existsSyncSpy;
    let readdirSyncSpy;
    let readFileSyncSpy;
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return false;
                return fs.existsSync.wrappedMethod.call(fs, p);
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No rsvp/updates directory found'));
        });

        test('generates empty config when directory exists but has no markdown files', () => {
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return true;
                return fs.existsSync.wrappedMethod.call(fs, p);
            });
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['readme.txt', 'image.png'];
                return fs.readdirSync.wrappedMethod.call(fs, p);
            });

            const result = generateTripUpdatesConfigJS();

            expect(result).toContain('TRIP_UPDATES_CONFIG = []');
            expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('No markdown files found'));
        });
    });

    describe('frontmatter validation', () => {
        test('skips files missing date field in frontmatter', () => {
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['missing-date.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['missing-title.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['invalid-date.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['with-images.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['single-image.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['no-images.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['markdown.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['special.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['old.md', 'new.md', 'middle.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['dated.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['dated.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['test.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            expect(result).toContain('Source of truth: Markdown files in /rsvp/updates/');
        });

        test('exports TRIP_UPDATES_CONFIG constant', () => {
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['test.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
            existsSyncSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
            readdirSyncSpy = vi.spyOn(fs, 'readdirSync').mockImplementation((p) => {
                if (p === UPDATES_DIR) return ['malformed.md', 'good.md'];
                return [];
            });
            readFileSyncSpy = vi.spyOn(fs, 'readFileSync').mockImplementation((p, encoding) => {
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
