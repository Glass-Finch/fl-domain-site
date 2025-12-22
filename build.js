#!/usr/bin/env node
/**
 * Build Script
 *
 * Generates index.html from:
 * - index.template.html (HTML structure with placeholders)
 * - portfolio-config.js (SEO meta tags)
 * - js/domain-routing.js (domain redirect logic)
 *
 * Usage: npm run build
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = __dirname;

/**
 * Extract PORTFOLIO_CONFIG.seo from ES module
 * Parses the file as text since we need synchronous access
 */
export function parsePortfolioConfig(content) {
    // Extract the SEO section using regex
    const seoMatch = content.match(/seo:\s*\{([\s\S]*?)\n    \}/);
    if (!seoMatch) {
        throw new Error('Could not find seo section in portfolio-config.js');
    }

    const seoBlock = seoMatch[1];

    // Parse individual values
    const getValue = (key) => {
        const match = seoBlock.match(new RegExp(`${key}:\\s*['"]([^'"]+)['"]`));
        return match ? match[1] : '';
    };

    // Parse nested og object
    const ogMatch = seoBlock.match(/og:\s*\{([\s\S]*?)\}/);
    const ogBlock = ogMatch ? ogMatch[1] : '';
    const getOgValue = (key) => {
        const match = ogBlock.match(new RegExp(`${key}:\\s*['"]([^'"]+)['"]`));
        return match ? match[1] : '';
    };

    return {
        title: getValue('title'),
        description: getValue('description'),
        keywords: getValue('keywords'),
        author: getValue('author'),
        canonicalUrl: getValue('canonicalUrl'),
        og: {
            title: getOgValue('title'),
            description: getOgValue('description'),
            type: getOgValue('type'),
            siteName: getOgValue('siteName')
        }
    };
}

/**
 * Extract domain routing rules from js/domain-routing.js module
 * Returns array of { domain, basePath } objects
 */
export function extractDomainRoutes(moduleContent) {
    const routes = [];

    // Match patterns like: if (hostname.includes('domain.com')) { return ... '/path/' }
    const regex = /if\s*\(hostname\.includes\(['"]([^'"]+)['"]\)\)\s*\{[\s\S]*?['"`]([^'"`]+)['"`:]/g;
    let match;

    while ((match = regex.exec(moduleContent)) !== null) {
        const domain = match[1];
        const pathMatch = moduleContent.slice(match.index).match(/['"`]\/([^'":`]+)\//);
        if (pathMatch) {
            routes.push({
                domain,
                basePath: `/${pathMatch[1]}/`
            });
        }
    }

    return routes;
}

/**
 * Generate inline domain routing script from extracted routes
 * Creates an IIFE that runs before modules load
 */
export function generateDomainRoutingScript(moduleContent) {
    const routes = extractDomainRoutes(moduleContent);

    if (routes.length === 0) {
        throw new Error('No domain routes found in js/domain-routing.js');
    }

    // Generate route checks
    const routeChecks = routes.map(({ domain, basePath }) => {
        // Determine comment based on path
        const comment = basePath === '/updates/'
            ? `// ${domain} → ${basePath}`
            : `// ${domain} → ${basePath} (handles Cat/Frank/Other logic there)`;

        return `
        ${comment}
        if (hostname.includes('${domain}') && pathname === '/') {
            const url = deviceParam ? \`${basePath}?device=\${deviceParam}\` : '${basePath}';
            sessionStorage.setItem('domain_redirect', JSON.stringify({ from: hostname, to: url }));
            window.location.replace(url);
            return;
        }`;
    }).join('\n');

    return `    (function() {
        const hostname = window.location.hostname.toLowerCase();
        const pathname = window.location.pathname;
        const params = new URLSearchParams(window.location.search);
        const deviceParam = params.get('device');
${routeChecks}
    })();`;
}

/**
 * Main build function
 */
export function build() {
    console.log('Building index.html...\n');

    // Read source files
    const templatePath = path.join(ROOT, 'index.template.html');
    const configPath = path.join(ROOT, 'portfolio-config.js');
    const routingPath = path.join(ROOT, 'js', 'domain-routing.js');
    const outputPath = path.join(ROOT, 'index.html');

    const template = fs.readFileSync(templatePath, 'utf8');
    const configContent = fs.readFileSync(configPath, 'utf8');
    const routingContent = fs.readFileSync(routingPath, 'utf8');

    // Parse config
    const seo = parsePortfolioConfig(configContent);
    console.log('SEO config loaded:');
    console.log(`  Title: ${seo.title}`);
    console.log(`  Description: ${seo.description.substring(0, 50)}...`);

    // Generate domain routing script from module
    const routingScript = generateDomainRoutingScript(routingContent);
    const routes = extractDomainRoutes(routingContent);
    console.log(`\nDomain routing extracted: ${routes.length} routes`);
    routes.forEach(r => console.log(`  ${r.domain} → ${r.basePath}`));

    // Replace placeholders
    let output = template
        .replace('{{SEO_TITLE}}', seo.title)
        .replace('{{SEO_DESCRIPTION}}', seo.description)
        .replace('{{SEO_KEYWORDS}}', seo.keywords)
        .replace('{{SEO_AUTHOR}}', seo.author)
        .replace(/\{\{SEO_CANONICAL\}\}/g, seo.canonicalUrl)
        .replace('{{OG_TITLE}}', seo.og.title)
        .replace('{{OG_DESCRIPTION}}', seo.og.description)
        .replace('{{OG_TYPE}}', seo.og.type)
        .replace('{{OG_SITE_NAME}}', seo.og.siteName)
        .replace('{{DOMAIN_ROUTING_SCRIPT}}', routingScript);

    // Validate no placeholders remain
    const remainingPlaceholders = output.match(/\{\{[A-Z_]+\}\}/g);
    if (remainingPlaceholders) {
        throw new Error(`Unreplaced placeholders found: ${remainingPlaceholders.join(', ')}`);
    }

    // Write output
    fs.writeFileSync(outputPath, output);

    console.log(`\nGenerated: ${outputPath}`);
    console.log('Build complete!');
}

// Run if executed directly
const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMainModule) {
    build();
}
