/**
 * Domain Routing Tests
 *
 * Tests the domain routing logic used in index.html to redirect
 * visitors from fucktheseahawks.com and catmoodyisabusive.com.
 */

import { describe, it, expect } from 'vitest'
import { getDomainRedirect } from '../js/domain-routing.js'

describe('Domain Routing', () => {

    describe('fucktheseahawks.com', () => {

        it('redirects homepage to /updates/', () => {
            const result = getDomainRedirect('fucktheseahawks.com', '/', null)
            expect(result).toBe('/updates/')
        })

        it('redirects www subdomain homepage to /updates/', () => {
            const result = getDomainRedirect('www.fucktheseahawks.com', '/', null)
            expect(result).toBe('/updates/')
        })

        it('preserves device param on redirect', () => {
            const result = getDomainRedirect('fucktheseahawks.com', '/', 'frank')
            expect(result).toBe('/updates/?device=frank')
        })

        it('does not redirect /updates/ path', () => {
            const result = getDomainRedirect('fucktheseahawks.com', '/updates/', null)
            expect(result).toBeNull()
        })

        it('does not redirect /stats/ path', () => {
            const result = getDomainRedirect('fucktheseahawks.com', '/stats/', null)
            expect(result).toBeNull()
        })

        it('handles uppercase hostname', () => {
            const result = getDomainRedirect('FUCKTHESEAHAWKS.COM', '/', null)
            expect(result).toBe('/updates/')
        })
    })

    describe('catmoodyisabusive.com', () => {

        it('redirects homepage to /blog/', () => {
            const result = getDomainRedirect('catmoodyisabusive.com', '/', null)
            expect(result).toBe('/blog/')
        })

        it('redirects www subdomain homepage to /blog/', () => {
            const result = getDomainRedirect('www.catmoodyisabusive.com', '/', null)
            expect(result).toBe('/blog/')
        })

        it('preserves device param on redirect', () => {
            const result = getDomainRedirect('catmoodyisabusive.com', '/', 'frank')
            expect(result).toBe('/blog/?device=frank')
        })

        it('preserves device param for cat device', () => {
            const result = getDomainRedirect('catmoodyisabusive.com', '/', 'cat')
            expect(result).toBe('/blog/?device=cat')
        })

        it('does not redirect /blog/ path', () => {
            const result = getDomainRedirect('catmoodyisabusive.com', '/blog/', null)
            expect(result).toBeNull()
        })

        it('handles uppercase hostname', () => {
            const result = getDomainRedirect('CATMOODYISABUSIVE.COM', '/', null)
            expect(result).toBe('/blog/')
        })
    })

    describe('franklisk.com (no redirect)', () => {

        it('does not redirect homepage', () => {
            const result = getDomainRedirect('franklisk.com', '/', null)
            expect(result).toBeNull()
        })

        it('does not redirect www subdomain', () => {
            const result = getDomainRedirect('www.franklisk.com', '/', null)
            expect(result).toBeNull()
        })

        it('does not redirect /blog/ path', () => {
            const result = getDomainRedirect('franklisk.com', '/blog/', null)
            expect(result).toBeNull()
        })

        it('does not redirect /updates/ path', () => {
            const result = getDomainRedirect('franklisk.com', '/updates/', null)
            expect(result).toBeNull()
        })

        it('does not redirect with device param', () => {
            const result = getDomainRedirect('franklisk.com', '/', 'frank')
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
            const result = getDomainRedirect('fucktheseahawks.com', '', null)
            expect(result).toBeNull()
        })

        it('handles undefined device param', () => {
            const result = getDomainRedirect('fucktheseahawks.com', '/', undefined)
            expect(result).toBe('/updates/')
        })

        it('handles empty string device param', () => {
            // Empty string is falsy, should not append to URL
            const result = getDomainRedirect('fucktheseahawks.com', '/', '')
            expect(result).toBe('/updates/')
        })
    })

    describe('sessionStorage redirect tracking format', () => {
        // Documents the contract between index.html inline script and analytics.js
        // The inline script stores: sessionStorage.setItem('domain_redirect', JSON.stringify({ from, to }))
        // The analytics.js trackPendingRedirect() method reads and parses this

        it('sessionStorage format matches analytics.js expectations', () => {
            // Simulate what index.html inline script stores
            const hostname = 'fucktheseahawks.com'
            const redirectUrl = getDomainRedirect(hostname, '/', null)
            const storedData = JSON.stringify({ from: hostname, to: redirectUrl })

            // Verify it can be parsed as analytics.js expects
            const parsed = JSON.parse(storedData)
            expect(parsed).toHaveProperty('from', hostname)
            expect(parsed).toHaveProperty('to', redirectUrl)
        })

        it('sessionStorage format works with device param', () => {
            const hostname = 'catmoodyisabusive.com'
            const deviceParam = 'frank'
            const redirectUrl = getDomainRedirect(hostname, '/', deviceParam)
            const storedData = JSON.stringify({ from: hostname, to: redirectUrl })

            const parsed = JSON.parse(storedData)
            expect(parsed.from).toBe(hostname)
            expect(parsed.to).toBe('/blog/?device=frank')
        })
    })
})
