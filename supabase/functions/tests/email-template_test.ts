/**
 * Tests for email-template shared module
 *
 * Tests the shared email template builder used by all notification emails.
 * These are pure function tests - no HTTP calls or external services.
 *
 * Run:
 *   deno test --no-check --allow-all supabase/functions/tests/email-template_test.ts
 */

import { assertEquals, assertExists, assert, assertStringIncludes, assertNotEquals } from "jsr:@std/assert"
import {
    buildEmailHtml,
    getFromName,
    getFromEmail,
    getSubjectPrefix,
    getFromHeader,
    escapeHtml,
    formatDateTime,
    type EmailTemplateOptions
} from "../_shared/email-template.ts"
import { EMAIL_BRAND_CONFIG, type BrandKey } from "../_shared/email-brand-config.ts"

// =============================================================================
// CONFIG VERIFICATION TESTS
// =============================================================================

Deno.test("EMAIL_BRAND_CONFIG exists and has required structure", () => {
    assertExists(EMAIL_BRAND_CONFIG, "EMAIL_BRAND_CONFIG should exist")
    assertExists(EMAIL_BRAND_CONFIG.from_name, "from_name should exist")
    assertExists(EMAIL_BRAND_CONFIG.brands, "brands should exist")

    // Verify all expected brands exist
    const expectedBrands: BrandKey[] = ["franklisk", "seahawks", "rsvp", "system", "summersavefile"]
    for (const brand of expectedBrands) {
        assertExists(EMAIL_BRAND_CONFIG.brands[brand], `Brand '${brand}' should exist`)
    }
})

Deno.test("Each brand has required color values", () => {
    const requiredColorKeys = [
        "wrapper_bg", "card_bg", "banner_bg", "footer_bg",
        "accent", "border", "text_dark", "text_medium", "text_muted", "text_on_banner"
    ]

    for (const [brandName, brand] of Object.entries(EMAIL_BRAND_CONFIG.brands)) {
        assertExists(brand.colors, `${brandName} should have colors`)

        for (const colorKey of requiredColorKeys) {
            assertExists(
                (brand.colors as Record<string, string>)[colorKey],
                `${brandName}.colors.${colorKey} should exist`
            )
        }
    }
})

Deno.test("Each brand has required string values", () => {
    for (const [brandName, brand] of Object.entries(EMAIL_BRAND_CONFIG.brands)) {
        assertExists(brand.subject_prefix, `${brandName} should have subject_prefix`)
        assertExists(brand.from_email, `${brandName} should have from_email`)
        assertExists(brand.footer_text, `${brandName} should have footer_text`)

        // from_email should be a valid email format
        assert(
            brand.from_email.includes("@"),
            `${brandName}.from_email should be a valid email`
        )
    }
})

// =============================================================================
// HELPER FUNCTION TESTS
// =============================================================================

Deno.test("getFromName returns the configured from name", () => {
    const result = getFromName()
    assertEquals(result, EMAIL_BRAND_CONFIG.from_name)
    assertEquals(result, "Mail Bot")
})

Deno.test("getFromEmail returns correct email for each brand", () => {
    const brands: BrandKey[] = ["franklisk", "seahawks", "rsvp", "system", "summersavefile"]

    for (const brand of brands) {
        const result = getFromEmail(brand)
        assertEquals(result, EMAIL_BRAND_CONFIG.brands[brand].from_email)
        assert(result.includes("@"), `${brand} from_email should be valid`)
    }
})

Deno.test("getSubjectPrefix returns correct prefix for each brand", () => {
    assertEquals(getSubjectPrefix("franklisk"), "[FrankLisk.com]")
    assertEquals(getSubjectPrefix("seahawks"), "[FuckTheSeahawks.com]")
    assertEquals(getSubjectPrefix("rsvp"), "[RSVP]")
    assertEquals(getSubjectPrefix("system"), "[System]")
    assertEquals(getSubjectPrefix("summersavefile"), "[SummerSaveFile.com]")
})

Deno.test("getFromHeader combines from name and email correctly", () => {
    const header = getFromHeader("franklisk")

    assertStringIncludes(header, "Mail Bot")
    assertStringIncludes(header, "<")
    assertStringIncludes(header, ">")
    assertStringIncludes(header, "@")

    // Should match format: "Mail Bot <email@domain.com>"
    const expectedFormat = /^.+ <.+@.+>$/
    assert(expectedFormat.test(header), `Header should match format: ${header}`)
})

// =============================================================================
// escapeHtml TESTS
// =============================================================================

Deno.test("escapeHtml escapes ampersands", () => {
    assertEquals(escapeHtml("Tom & Jerry"), "Tom &amp; Jerry")
})

Deno.test("escapeHtml escapes less-than signs", () => {
    assertEquals(escapeHtml("<script>"), "&lt;script&gt;")
})

Deno.test("escapeHtml escapes greater-than signs", () => {
    assertEquals(escapeHtml("1 > 0"), "1 &gt; 0")
})

Deno.test("escapeHtml escapes double quotes", () => {
    assertEquals(escapeHtml('class="test"'), 'class=&quot;test&quot;')
})

Deno.test("escapeHtml escapes single quotes", () => {
    assertEquals(escapeHtml("it's"), "it&#39;s")
})

Deno.test("escapeHtml handles multiple special characters in correct order", () => {
    // Important: & must be escaped first, otherwise &lt; becomes &amp;lt;
    const input = '<div class="test">Tom & Jerry\'s</div>'
    const result = escapeHtml(input)

    assertStringIncludes(result, "&lt;div")
    assertStringIncludes(result, "&gt;")
    assertStringIncludes(result, "&amp;")
    assertStringIncludes(result, "&#39;")
    assertStringIncludes(result, "&quot;")

    // Verify no double-escaping
    assert(!result.includes("&amp;lt;"), "Should not double-escape")
    assert(!result.includes("&amp;gt;"), "Should not double-escape")
})

Deno.test("escapeHtml preserves safe characters unchanged", () => {
    assertEquals(escapeHtml("Hello World 123!"), "Hello World 123!")
})

// =============================================================================
// formatDateTime TESTS
// =============================================================================

Deno.test("formatDateTime formats date in Pacific Time", () => {
    // Note: Exact output depends on locale, but should include key components
    const result = formatDateTime("2026-01-24T12:30:45Z")

    assertStringIncludes(result, "Jan")
    assertStringIncludes(result, "24")
    assertStringIncludes(result, "2026")
    assertStringIncludes(result, "PT")
})

Deno.test("formatDateTime includes time components", () => {
    const result = formatDateTime("2026-01-24T20:30:45Z")  // 12:30 PM PT

    assertStringIncludes(result, "at")
    // Should have some form of time (depends on 12h/24h format)
    assert(result.includes(":"), "Should include time separator")
})

// =============================================================================
// buildEmailHtml STRUCTURE TESTS
// =============================================================================

Deno.test("buildEmailHtml returns valid HTML5 document", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test Email",
        bodyHtml: "<p>Test content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "<!DOCTYPE html>")
    assertStringIncludes(result, "<html")
    assertStringIncludes(result, "</html>")
    assertStringIncludes(result, "<head>")
    assertStringIncludes(result, "</head>")
    assertStringIncludes(result, "<body")
    assertStringIncludes(result, "</body>")
})

Deno.test("buildEmailHtml includes meta tags for email clients", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test Email",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, 'charset="utf-8"')
    assertStringIncludes(result, 'name="viewport"')
    assertStringIncludes(result, 'name="color-scheme"')
})

Deno.test("buildEmailHtml includes title in HTML head", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "My Test Title",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "<title>My Test Title</title>")
})

Deno.test("buildEmailHtml includes body content", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>This is the body content.</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "<p>This is the body content.</p>")
})

Deno.test("buildEmailHtml includes subtitle when provided", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Main Title",
        subtitle: "This is the subtitle",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "This is the subtitle")
})

Deno.test("buildEmailHtml includes footer text from brand config", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, EMAIL_BRAND_CONFIG.brands.franklisk.footer_text)
})

Deno.test("buildEmailHtml allows footer override", () => {
    const customFooter = "Custom footer text for this email only"
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>",
        footerText: customFooter
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, customFooter)
})

Deno.test("buildEmailHtml includes preheader text when provided", () => {
    const preheader = "Preview text that appears in email clients"
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>",
        preheaderText: preheader
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, preheader)
    assertStringIncludes(result, "display: none")  // Preheader should be hidden
})

// =============================================================================
// BRAND COLOR TESTS
// =============================================================================

Deno.test("buildEmailHtml includes brand colors from config", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)
    const colors = EMAIL_BRAND_CONFIG.brands.franklisk.colors

    // Should include the brand's colors in the HTML
    assertStringIncludes(result, colors.wrapper_bg)
    assertStringIncludes(result, colors.card_bg)
    assertStringIncludes(result, colors.accent)
})

Deno.test("buildEmailHtml uses different colors for seahawks brand", () => {
    const frankOptions: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }
    const seahawksOptions: EmailTemplateOptions = {
        brand: "seahawks",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const frankResult = buildEmailHtml(frankOptions)
    const seahawksResult = buildEmailHtml(seahawksOptions)

    // Results should be different due to different brand colors
    assertNotEquals(frankResult, seahawksResult)

    // Verify seahawks uses its specific colors
    const seahawksColors = EMAIL_BRAND_CONFIG.brands.seahawks.colors
    assertStringIncludes(seahawksResult, seahawksColors.accent)  // Neon green
})

// =============================================================================
// DARK MODE TESTS
// =============================================================================

Deno.test("buildEmailHtml includes dark mode CSS when brand has dark config", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",  // Has dark mode colors
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "prefers-color-scheme: dark")
})

Deno.test("buildEmailHtml omits dark mode CSS when brand lacks dark config", () => {
    const options: EmailTemplateOptions = {
        brand: "seahawks",  // dark: null in config
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    // Seahawks has dark: null, so no dark mode CSS
    // The dark mode block should not be present
    const darkModeCount = (result.match(/prefers-color-scheme: dark/g) || []).length

    // Could be 0 or could still have the root color-scheme declaration
    // The key is that no dark mode overrides exist
    assert(
        !result.includes(".email-wrapper { background-color:") ||
        darkModeCount === 0,
        "Seahawks should not have dark mode wrapper overrides"
    )
})

// =============================================================================
// MOBILE RESPONSIVE TESTS
// =============================================================================

Deno.test("buildEmailHtml includes mobile responsive CSS", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "max-width: 600px")
    assertStringIncludes(result, "@media")
})

// =============================================================================
// BANNER SECTION TESTS
// =============================================================================

Deno.test("buildEmailHtml includes banner image when brand has banner_url", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",  // Has banner_url
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)
    const brandConfig = EMAIL_BRAND_CONFIG.brands.franklisk

    if (brandConfig.banner_url) {
        assertStringIncludes(result, brandConfig.banner_url)
        assertStringIncludes(result, "<img")
    }
})

Deno.test("buildEmailHtml wraps banner in link when banner_link is provided", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)
    const brandConfig = EMAIL_BRAND_CONFIG.brands.franklisk

    if (brandConfig.banner_url && brandConfig.banner_link) {
        assertStringIncludes(result, `href="${brandConfig.banner_link}"`)
    }
})

Deno.test("buildEmailHtml shows text header when brand has no banner_url", () => {
    const options: EmailTemplateOptions = {
        brand: "system",  // banner_url is null
        title: "System Alert",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    // Should still show the title
    assertStringIncludes(result, "System Alert")
})

// =============================================================================
// TABLE-BASED LAYOUT TESTS (Email Client Compatibility)
// =============================================================================

Deno.test("buildEmailHtml uses table-based layout for email client compatibility", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "<table")
    assertStringIncludes(result, "</table>")
    assertStringIncludes(result, "<tr>")
    assertStringIncludes(result, "<td")
    assertStringIncludes(result, 'role="presentation"')
})

Deno.test("buildEmailHtml includes email-specific CSS resets", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test",
        bodyHtml: "<p>Content</p>"
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, "border-spacing: 0")
    assertStringIncludes(result, "border-collapse: collapse")
})

// =============================================================================
// EDGE CASE TESTS
// =============================================================================

Deno.test("buildEmailHtml handles empty bodyHtml", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Empty Body Test",
        bodyHtml: ""
    }

    const result = buildEmailHtml(options)

    // Should still produce valid HTML
    assertStringIncludes(result, "<!DOCTYPE html>")
    assertStringIncludes(result, "</html>")
})

Deno.test("buildEmailHtml handles HTML content in bodyHtml", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "HTML Content Test",
        bodyHtml: '<div class="custom"><p>Styled <strong>content</strong></p></div>'
    }

    const result = buildEmailHtml(options)

    assertStringIncludes(result, '<div class="custom">')
    assertStringIncludes(result, "<strong>content</strong>")
})

Deno.test("buildEmailHtml handles special characters in title", () => {
    const options: EmailTemplateOptions = {
        brand: "franklisk",
        title: "Test & Special <Characters>",
        bodyHtml: "<p>Content</p>"
    }

    // Note: Title goes in <title> tag, so special chars should be preserved
    const result = buildEmailHtml(options)

    assertStringIncludes(result, "<title>Test &amp; Special &lt;Characters&gt;</title>")
})

// =============================================================================
// BRANDED EMAIL SEND TESTS (requires RESEND_API_KEY)
// =============================================================================

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")
const TEST_EMAIL = "delivered@resend.dev" // Resend's test sink address
const RATE_LIMIT_DELAY_MS = 600

// Fail fast if RESEND_API_KEY is not configured
if (!RESEND_API_KEY) {
    throw new Error(
        "Missing required environment variable: RESEND_API_KEY must be set for email template tests"
    )
}

/**
 * Sleep for rate limiting between email sends
 */
function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Send a test email via Resend API
 */
async function sendTestEmail(brand: BrandKey, testName: string): Promise<{ success: boolean; emailId?: string; error?: string }> {
    const html = buildEmailHtml({
        brand,
        title: `Template Test: ${brand}`,
        subtitle: `Testing ${brand} brand email`,
        bodyHtml: `<p>This is a test email for the <strong>${brand}</strong> brand.</p>`,
        preheaderText: `Test: ${testName}`
    })

    try {
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${RESEND_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from: getFromHeader(brand),
                to: TEST_EMAIL,
                subject: `${getSubjectPrefix(brand)} Template Test: ${testName}`,
                html
            })
        })

        if (!response.ok) {
            const error = await response.text()
            return { success: false, error }
        }

        const result = await response.json()
        return { success: true, emailId: result.id }
    } catch (error) {
        return { success: false, error: error.message }
    }
}

Deno.test({
    name: "BRANDED EMAIL SEND TESTS",
    sanitizeOps: false,
    sanitizeResources: false,
    fn: async (t) => {
        const brands: BrandKey[] = ["franklisk", "seahawks", "rsvp", "system", "summersavefile"]

        for (const brand of brands) {
            await t.step(`sends ${brand} branded email successfully`, async () => {
                await sleep(RATE_LIMIT_DELAY_MS)
                const result = await sendTestEmail(brand, brand)

                assert(result.success, `${brand} email should send: ${result.error}`)
                assertExists(result.emailId, `${brand} should return email ID`)
                console.log(`  ✓ ${brand} email sent: ${result.emailId}`)
            })
        }

        await t.step("all brands produce different HTML", () => {
            const outputs = new Set<string>()
            for (const brand of brands) {
                const html = buildEmailHtml({
                    brand,
                    title: "Test",
                    bodyHtml: "<p>Content</p>"
                })
                outputs.add(html)
            }
            assertEquals(outputs.size, brands.length, "Each brand should produce unique HTML")
        })
    }
})
