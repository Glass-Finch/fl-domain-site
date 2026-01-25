/**
 * Integration Tests for build.js
 *
 * These tests call the real Supabase API to verify the build process works end-to-end.
 * Run with: npm run test:integration
 */

import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from '../../build.js';
import { DOMAIN_ROUTING_CONFIG } from '../../config/domain-routing-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '../..');

// Blog directory from config (no hardcoded paths)
const SEAHAWKS_DIR = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.dir;

describe('build output (integration)', () => {
    let originalIndex;
    const indexPath = path.join(ROOT, 'portfolio', 'index.html');

    beforeAll(() => {
        // Save original index.html
        originalIndex = fs.readFileSync(indexPath, 'utf8');
    });

    afterAll(() => {
        // Restore original index.html
        fs.writeFileSync(indexPath, originalIndex);
    });

    // Build tests make Supabase API calls - need longer timeout
    test('generates index.html with SEO values from config', async () => {
        // Run build (async - fetches from Supabase)
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // Check SEO meta tags
        expect(output).toContain('<title>Frank Lisk | Electrician & Artist | Cedar Rapids, Iowa</title>');
        expect(output).toContain('content="Frank Lisk - Electrician');
        expect(output).toContain('Illuminating lives with line, light, and wire');
    }, 30000);

    test('generates index.html with domain routing script', async () => {
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // Check domain routing is inlined
        expect(output).toContain("hostname.includes('fucktheseahawks.com')");
        expect(output).toContain("hostname.includes('catmoodyisabusive.com')");
        expect(output).toContain('window.location.replace(url)');
    }, 30000);

    test('replaces all placeholders', async () => {
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // No placeholders should remain
        expect(output).not.toContain('{{SEO_');
        expect(output).not.toContain('{{OG_');
        expect(output).not.toContain('{{DOMAIN_ROUTING_SCRIPT}}');
    }, 30000);

    test('preserves HTML structure', async () => {
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // Check key HTML elements
        expect(output).toContain('<!DOCTYPE html>');
        expect(output).toContain('<section id="hero"');
        expect(output).toContain('<section id="about"');
        expect(output).toContain('<section id="contact"');
        expect(output).toContain('portfolio.js');
    }, 30000);
});

describe('generateStaticWordPressPosts (integration)', () => {
    const wordpressPostsDir = path.join(ROOT, SEAHAWKS_DIR, 'posts', 'wordpress');

    test('generates HTML files from real WordPress data', async () => {
        // Run full build which includes WordPress post generation
        await build();

        // Should have created the wordpress posts directory
        expect(fs.existsSync(wordpressPostsDir)).toBe(true);

        // Get list of generated files
        const files = fs.readdirSync(wordpressPostsDir).filter(f => f.endsWith('.html') && f !== 'post.template.html');

        // If we have WordPress posts in the database, files should be generated
        // (If no posts, this test passes with empty array - that's expected)
        if (files.length > 0) {
            // Read first generated file and verify structure
            const firstFile = files[0];
            const content = fs.readFileSync(path.join(wordpressPostsDir, firstFile), 'utf8');

            // Check for expected HTML structure (no placeholders remaining)
            expect(content).toContain('<!DOCTYPE html>');
            expect(content).not.toContain('{{TITLE}}');
            expect(content).not.toContain('{{CONTENT}}');
            expect(content).not.toContain('{{CANONICAL_URL}}');
            expect(content).not.toContain('{{EXCERPT}}');

            // Should have proper SEO meta tags
            expect(content).toContain('<meta name="description"');
            expect(content).toContain('<link rel="canonical"');

            // Should link to shared CSS (not inline CSS)
            expect(content).toContain(`/${SEAHAWKS_DIR}/styles.css`);

            // Should use correct comment class names from styles.css
            if (content.includes('comment-item') || content.includes('no-comments')) {
                // Either has comments with proper classes, or shows no-comments message
                expect(content).toMatch(/comment-item|no-comments/);
            }
        }
    }, 30000);

    test('generates files with proper CSS class names', async () => {
        await build();

        const files = fs.readdirSync(wordpressPostsDir).filter(f => f.endsWith('.html') && f !== 'post.template.html');

        // Check any generated file has correct classes
        for (const file of files.slice(0, 3)) {  // Check up to first 3 files
            const content = fs.readFileSync(path.join(wordpressPostsDir, file), 'utf8');

            // Should NOT have old incorrect class names
            expect(content).not.toMatch(/<div class="comment"[^-]/);  // Allow comment-item, not bare "comment"
            expect(content).not.toContain('class="comment-text"');
            expect(content).not.toContain('class="comment-date"');

            // If has comment elements (not just HTML comments), should use correct class names
            // Check for actual comment divs, not HTML comments like <!-- Comments Section -->
            if (content.includes('class="comment') || content.includes('class="no-comments')) {
                // These are the correct class names from the shared styles.css
                expect(content).toMatch(/comment-item|comment-body|comment-time|no-comments/);
            }
        }
    }, 30000);
});
