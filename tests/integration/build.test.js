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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '../..');

describe('build output (integration)', () => {
    let originalIndex;
    const indexPath = path.join(ROOT, 'index.html');

    beforeAll(() => {
        // Save original index.html
        originalIndex = fs.readFileSync(indexPath, 'utf8');
    });

    afterAll(() => {
        // Restore original index.html
        fs.writeFileSync(indexPath, originalIndex);
    });

    test('generates index.html with SEO values from config', async () => {
        // Run build (async - fetches from Supabase)
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // Check SEO meta tags
        expect(output).toContain('<title>Frank Lisk | Electrician & Artist | Cedar Rapids, Iowa</title>');
        expect(output).toContain('content="Frank Lisk - Electrician');
        expect(output).toContain('Illuminating lives with line, light, and wire');
    });

    test('generates index.html with domain routing script', async () => {
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // Check domain routing is inlined
        expect(output).toContain("hostname.includes('fucktheseahawks.com')");
        expect(output).toContain("hostname.includes('catmoodyisabusive.com')");
        expect(output).toContain('window.location.replace(url)');
    });

    test('replaces all placeholders', async () => {
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // No placeholders should remain
        expect(output).not.toContain('{{SEO_');
        expect(output).not.toContain('{{OG_');
        expect(output).not.toContain('{{DOMAIN_ROUTING_SCRIPT}}');
    });

    test('preserves HTML structure', async () => {
        await build();

        const output = fs.readFileSync(indexPath, 'utf8');

        // Check key HTML elements
        expect(output).toContain('<!DOCTYPE html>');
        expect(output).toContain('<section id="hero"');
        expect(output).toContain('<section id="about"');
        expect(output).toContain('<section id="contact"');
        expect(output).toContain('portfolio.js');
    });
});
