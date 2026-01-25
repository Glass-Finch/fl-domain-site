/**
 * Domain Routing Tests
 *
 * Tests the domain routing logic used in index.html to redirect
 * visitors based on domain. Uses DOMAIN_ROUTING_CONFIG as source of truth.
 */

import { describe, it, expect } from 'vitest'
import { getDomainRedirect } from '../js/domain-routing.js'
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js'

// Shorthand for readability - domains
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.domains.seahawks
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.domains.cat_redirect
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.domains.summer_save

// Shorthand for readability - paths (from config)
const SEAHAWKS_PATH = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path
const CAT_BLOG_PATH = DOMAIN_ROUTING_CONFIG.routes.cat_blog.path
const SUMMER_BLOG_PATH = DOMAIN_ROUTING_CONFIG.routes.summer_blog.path

describe('Domain Routing', () => {

    describe('seahawks_domain', () => {

        it('redirects homepage to config path', () => {
            const result = getDomainRedirect(SEAHAWKS, '/', null)
            expect(result).toBe(SEAHAWKS_PATH)
        })

        it('redirects www subdomain homepage to config path', () => {
            const result = getDomainRedirect(`www.${SEAHAWKS}`, '/', null)
            expect(result).toBe(SEAHAWKS_PATH)
        })

        it('preserves device param on redirect', () => {
            const result = getDomainRedirect(SEAHAWKS, '/', 'frank')
            expect(result).toBe(`${SEAHAWKS_PATH}?device=frank`)
        })

        it('does not redirect when already at config path', () => {
            const result = getDomainRedirect(SEAHAWKS, SEAHAWKS_PATH, null)
            expect(result).toBeNull()
        })

        it('does not redirect /stats/ path', () => {
            const result = getDomainRedirect(SEAHAWKS, '/stats/', null)
            expect(result).toBeNull()
        })

        it('handles uppercase hostname', () => {
            const result = getDomainRedirect(SEAHAWKS.toUpperCase(), '/', null)
            expect(result).toBe(SEAHAWKS_PATH)
        })
    })

    describe('cat_redirect_domain (redirects to config path for conditional-iframe.js)', () => {
        // cat_redirect_domain redirects homepage to config path where conditional-iframe.js
        // handles device-specific routing (Cat sees iframe, others redirect to frank_primary_domain)

        it('redirects homepage to config path', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/', null)
            expect(result).toBe(CAT_BLOG_PATH)
        })

        it('redirects www subdomain homepage to config path', () => {
            const result = getDomainRedirect(`www.${CAT_REDIRECT}`, '/', null)
            expect(result).toBe(CAT_BLOG_PATH)
        })

        it('preserves device param on redirect', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/', 'frank')
            expect(result).toBe(`${CAT_BLOG_PATH}?device=frank`)
        })

        it('preserves cat device param on redirect', () => {
            const result = getDomainRedirect(CAT_REDIRECT, '/', 'cat')
            expect(result).toBe(`${CAT_BLOG_PATH}?device=cat`)
        })

        it('does not redirect when already at config path', () => {
            const result = getDomainRedirect(CAT_REDIRECT, CAT_BLOG_PATH, null)
            expect(result).toBeNull()
        })

        it('handles uppercase hostname', () => {
            const result = getDomainRedirect(CAT_REDIRECT.toUpperCase(), '/', null)
            expect(result).toBe(CAT_BLOG_PATH)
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

        it('does not redirect blog path', () => {
            const result = getDomainRedirect(FRANK_PRIMARY, CAT_BLOG_PATH, null)
            expect(result).toBeNull()
        })

        it('does not redirect seahawks path', () => {
            const result = getDomainRedirect(FRANK_PRIMARY, SEAHAWKS_PATH, null)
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
            expect(result).toBe(SEAHAWKS_PATH)
        })

        it('handles empty string device param', () => {
            // Empty string is falsy, should not append to URL
            const result = getDomainRedirect(SEAHAWKS, '/', '')
            expect(result).toBe(SEAHAWKS_PATH)
        })
    })

    describe('sessionStorage redirect tracking', () => {
        // Contract between inline scripts and analytics.js:
        // - index.html stores: { from, to } (no reason field)
        // - conditional-iframe.js stores: { from, to, reason }
        // - analytics.js reads, parses, and tracks with reason defaulting to 'inline_script'

        beforeEach(() => {
            // Clear sessionStorage before each test
            sessionStorage.removeItem('domain_redirect')
        })

        afterEach(() => {
            sessionStorage.removeItem('domain_redirect')
        })

        it('stores redirect data to sessionStorage with correct key', () => {
            const redirectUrl = getDomainRedirect(SEAHAWKS, '/', null)

            // Simulate what index.html inline script does
            sessionStorage.setItem('domain_redirect', JSON.stringify({
                from: SEAHAWKS,
                to: redirectUrl
            }))

            // Verify data was stored and can be retrieved
            const stored = sessionStorage.getItem('domain_redirect')
            expect(stored).not.toBeNull()

            const parsed = JSON.parse(stored)
            expect(parsed.from).toBe(SEAHAWKS)
            expect(parsed.to).toBe(SEAHAWKS_PATH)
        })

        it('stores redirect with device param correctly', () => {
            const redirectUrl = getDomainRedirect(SUMMER_SAVE, '/', 'frank')

            sessionStorage.setItem('domain_redirect', JSON.stringify({
                from: SUMMER_SAVE,
                to: redirectUrl
            }))

            const parsed = JSON.parse(sessionStorage.getItem('domain_redirect'))
            expect(parsed.to).toBe(`${SUMMER_BLOG_PATH}?device=frank`)
        })

        it('conditional-iframe.js format includes reason field', () => {
            // conditional-iframe.js uses: { from, to, reason }
            // This format is used by redirectTo() function
            sessionStorage.setItem('domain_redirect', JSON.stringify({
                from: SEAHAWKS,
                to: SEAHAWKS_PATH,
                reason: 'seahawks_domain'
            }))

            const parsed = JSON.parse(sessionStorage.getItem('domain_redirect'))
            expect(parsed).toHaveProperty('from')
            expect(parsed).toHaveProperty('to')
            expect(parsed).toHaveProperty('reason', 'seahawks_domain')
        })

        it('missing reason field defaults to inline_script in analytics', () => {
            // Inline script (index.html) omits reason field
            // analytics.js trackPendingRedirect() uses: reason || 'inline_script'
            sessionStorage.setItem('domain_redirect', JSON.stringify({
                from: SEAHAWKS,
                to: SEAHAWKS_PATH
            }))

            const parsed = JSON.parse(sessionStorage.getItem('domain_redirect'))
            const reason = parsed.reason || 'inline_script'
            expect(reason).toBe('inline_script')
        })

        it('reason field is preserved when present', () => {
            sessionStorage.setItem('domain_redirect', JSON.stringify({
                from: SEAHAWKS,
                to: SEAHAWKS_PATH,
                reason: 'cat_summer_domain'
            }))

            const parsed = JSON.parse(sessionStorage.getItem('domain_redirect'))
            const reason = parsed.reason || 'inline_script'
            expect(reason).toBe('cat_summer_domain')
        })
    })
})
