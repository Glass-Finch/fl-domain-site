/**
 * Domain Routing Tests
 *
 * Tests the domain routing logic used in index.html to redirect
 * visitors based on domain. Uses DOMAIN_ROUTING_CONFIG as source of truth.
 */

import { describe, it, expect } from 'vitest'
import { getDomainRedirect } from '../js/domain-routing.js'
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js'

// Shorthand for readability
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.domains.seahawks
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.domains.cat_redirect
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.domains.summer_save

describe('Domain Routing', () => {

    describe('seahawks_domain', () => {

        it('redirects homepage to /updates/', () => {
            const result = getDomainRedirect(SEAHAWKS, '/', null)
            expect(result).toBe('/updates/')
        })

        it('redirects www subdomain homepage to /updates/', () => {
            const result = getDomainRedirect(`www.${SEAHAWKS}`, '/', null)
            expect(result).toBe('/updates/')
        })

        it('preserves device param on redirect', () => {
            const result = getDomainRedirect(SEAHAWKS, '/', 'frank')
            expect(result).toBe('/updates/?device=frank')
        })

        it('does not redirect /updates/ path', () => {
            const result = getDomainRedirect(SEAHAWKS, '/updates/', null)
            expect(result).toBeNull()
        })

        it('does not redirect /stats/ path', () => {
            const result = getDomainRedirect(SEAHAWKS, '/stats/', null)
            expect(result).toBeNull()
        })

        it('handles uppercase hostname', () => {
            const result = getDomainRedirect(SEAHAWKS.toUpperCase(), '/', null)
            expect(result).toBe('/updates/')
        })
    })

    describe('cat_redirect_domain (redirects to /blog/ for conditional-iframe.js)', () => {
        // cat_redirect_domain redirects homepage to /blog/ where conditional-iframe.js
        // handles device-specific routing (Cat sees iframe, others redirect to frank_primary_domain)

        it('redirects homepage to /blog/', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/', null)
            expect(result).toBe('/blog/')
        })

        it('redirects www subdomain homepage to /blog/', () => {
            const result = getDomainRedirect(`www.${CAT_REDIRECT}`, '/', null)
            expect(result).toBe('/blog/')
        })

        it('preserves device param on redirect', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/', 'frank')
            expect(result).toBe('/blog/?device=frank')
        })

        it('preserves cat device param on redirect', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/', 'cat')
            expect(result).toBe('/blog/?device=cat')
        })

        it('does not redirect /blog/ path', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/blog/', null)
            expect(result).toBeNull()
        })

        it('handles uppercase hostname', () => {
            const result = getDomainRedirect(CAT_REDIRECT.toUpperCase(), '/', null)
            expect(result).toBe('/blog/')
        })
    })

    describe('frank_primary_domain (no redirect)', () => {

        it('does not redirect homepage', () => {
            const result = getDomainRedirect(FRANK_PRIMARY, '/', null)
            expect(result).toBeNull()
        })

        it('does not redirect www subdomain', () => {
            const result = getDomainRedirect(`www.${FRANK_PRIMARY}`, '/', null)
            expect(result).toBeNull()
        })

        it('does not redirect /blog/ path', () => {
            const result = getDomainRedirect(FRANK_PRIMARY, '/blog/', null)
            expect(result).toBeNull()
        })

        it('does not redirect /updates/ path', () => {
            const result = getDomainRedirect(FRANK_PRIMARY, '/updates/', null)
            expect(result).toBeNull()
        })

        it('does not redirect with device param', () => {
            const result = getDomainRedirect(FRANK_PRIMARY, '/', 'frank')
            expect(result).toBeNull()
        })
    })

    describe('localhost (no redirect for local dev)', () => {

        it('does not redirect localhost', () => {
            const result = getDomainRedirect('localhost', '/', null)
            expect(result).toBeNull()
        })

        it('does not redirect 127.0.0.1', () => {
            const result = getDomainRedirect('127.0.0.1', '/', null)
            expect(result).toBeNull()
        })

        it('does not redirect localhost with port', () => {
            // Note: hostname doesn't include port, but test anyway
            const result = getDomainRedirect('localhost:3000', '/', null)
            expect(result).toBeNull()
        })
    })

    describe('edge cases', () => {

        it('handles empty hostname', () => {
            const result = getDomainRedirect('', '/', null)
            expect(result).toBeNull()
        })

        it('handles empty pathname', () => {
            // Empty pathname shouldn't match '/'
            const result = getDomainRedirect(SEAHAWKS, '', null)
            expect(result).toBeNull()
        })

        it('handles undefined device param', () => {
            const result = getDomainRedirect(SEAHAWKS, '/', undefined)
            expect(result).toBe('/updates/')
        })

        it('handles empty string device param', () => {
            // Empty string is falsy, should not append to URL
            const result = getDomainRedirect(SEAHAWKS, '/', '')
            expect(result).toBe('/updates/')
        })
    })

    describe('sessionStorage redirect tracking format', () => {
        // Documents the contract between index.html inline script and analytics.js
        // The inline script stores: sessionStorage.setItem('domain_redirect', JSON.stringify({ from, to }))
        // The analytics.js trackPendingRedirect() method reads and parses this

        it('sessionStorage format matches analytics.js expectations', () => {
            // Simulate what index.html inline script stores
            const hostname = SEAHAWKS
            const redirectUrl = getDomainRedirect(hostname, '/', null)
            const storedData = JSON.stringify({ from: hostname, to: redirectUrl })

            // Verify it can be parsed as analytics.js expects
            const parsed = JSON.parse(storedData)
            expect(parsed).toHaveProperty('from', hostname)
            expect(parsed).toHaveProperty('to', redirectUrl)
        })

        it('sessionStorage format works with device param', () => {
            const hostname = SUMMER_SAVE
            const deviceParam = 'frank'
            const redirectUrl = getDomainRedirect(hostname, '/', deviceParam)
            const storedData = JSON.stringify({ from: hostname, to: redirectUrl })

            const parsed = JSON.parse(storedData)
            expect(parsed.from).toBe(hostname)
            expect(parsed.to).toBe('/blog/?device=frank')
        })
    })
})
