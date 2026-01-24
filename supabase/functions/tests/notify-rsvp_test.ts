/**
 * Tests for notify-rsvp edge function
 *
 * Sends email when Frank responds to the RSVP invitation.
 * Called directly from the RSVP page (not triggered by webhook).
 *
 * Environment variables (ALL REQUIRED):
 *   SUPABASE_URL - The Supabase project URL
 *   SUPABASE_ANON_KEY - The anon/public key
 *   SUPABASE_SERVICE_ROLE_KEY - For DB verification (bypasses RLS)
 *   RESEND_API_KEY - For email content verification
 *
 * Run:
 *   export SUPABASE_URL="https://qgyxffmvtnjgwdnrpvaz.supabase.co"
 *   export SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
 *   export SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
 *   export RESEND_API_KEY="re_..."
 *   deno test --no-check --allow-all supabase/functions/tests/notify-rsvp_test.ts
 */

import { assertEquals, assertExists, assert } from "jsr:@std/assert"
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2"
import { CONFIG_KEYS, TEST_EMAIL } from "../_shared/constants.ts"
import { getFromEmail, getSubjectPrefix } from "../_shared/email-template.ts"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
        "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
    )
}

if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
        "Missing SUPABASE_SERVICE_ROLE_KEY - required for database verification tests"
    )
}

if (!RESEND_API_KEY) {
    throw new Error(
        "Missing RESEND_API_KEY - required for email verification tests"
    )
}

// Service role client for DB verification (bypasses RLS)
const supabaseAdmin: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/notify-rsvp`

// Delay between email-sending tests to avoid Resend rate limiting
const RATE_LIMIT_DELAY_MS = 600

// Track test fingerprints for cleanup
const testFingerprints: string[] = []

// =============================================================================
// TYPES
// =============================================================================

interface RSVPPayload {
    response: "yes" | "need_time"
    preferred_date?: string
    device_fingerprint?: string
    user_agent?: string
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Create an RSVP payload with sensible defaults
 * Tracks fingerprint for cleanup
 */
function createRSVPPayload(overrides: Partial<RSVPPayload> = {}): RSVPPayload {
    const fingerprint = overrides.device_fingerprint || `test_${Date.now()}`
    testFingerprints.push(fingerprint)
    return {
        response: "yes",
        device_fingerprint: fingerprint,
        user_agent: `Vitest Test Runner ${Date.now()}`, // Vitest pattern triggers test email routing
        ...overrides
    }
}

/**
 * Query rsvp_responses table for a record by fingerprint
 */
async function getRSVPRecord(fingerprint: string): Promise<{
    id: string
    response: string
    preferred_date: string | null
    device_fingerprint: string | null
    user_agent: string | null
} | null> {
    const { data, error } = await supabaseAdmin
        .from("rsvp_responses")
        .select("*")
        .eq("device_fingerprint", fingerprint)
        .order("created_at", { ascending: false })
        .limit(1)
        .single()

    if (error) {
        if (error.code === "PGRST116") return null // No rows returned
        console.error("Error querying rsvp_responses:", error)
        return null
    }

    return data
}

/**
 * Delete test records from rsvp_responses
 */
async function cleanupTestRecords(): Promise<void> {
    if (testFingerprints.length === 0) return

    const { error } = await supabaseAdmin
        .from("rsvp_responses")
        .delete()
        .like("device_fingerprint", "test_%")

    if (error) {
        console.error("Warning: Failed to cleanup test records:", error)
    }
}

/**
 * Fetch RSVP config from Supabase app_settings
 */
async function getRSVPConfig(): Promise<{
    eventDate: string
    deadline: string
    display_location: string
    notification_recipient: string
}> {
    const { data, error } = await supabaseAdmin
        .from("app_settings")
        .select("setting_value")
        .eq("setting_key", CONFIG_KEYS.RSVP)
        .single()

    if (error || !data) {
        throw new Error(`Failed to fetch rsvp_config: ${error?.message}`)
    }

    return data.setting_value
}

/**
 * Call the notify-rsvp edge function
 */
async function callNotifyRSVP(payload: unknown): Promise<Response> {
    return await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    })
}

/**
 * Retrieve sent email from Resend API
 */
async function getEmailFromResend(emailId: string): Promise<{
    id: string
    from: string
    to: string[]
    subject: string
    html: string
} | null> {
    const response = await fetch(`https://api.resend.com/emails/${emailId}`, {
        headers: {
            "Authorization": `Bearer ${RESEND_API_KEY}`
        }
    })

    if (!response.ok) {
        console.error("Failed to retrieve email from Resend:", await response.text())
        return null
    }

    return await response.json()
}

// =============================================================================
// TESTS
// =============================================================================

Deno.test("notify-rsvp", async (t) => {

    await t.step("PROBE: production secrets are configured", async () => {
        const response = await fetch(`${FUNCTION_URL}/health`)
        const body = await response.json()

        if (!body.healthy) {
            throw new Error(
                `PRODUCTION CONFIG ERROR: notify-rsvp is unhealthy.\n` +
                `Check Supabase function logs for missing secrets:\n` +
                `  npx supabase functions logs notify-rsvp\n\n` +
                `Then set missing secrets:\n` +
                `  npx supabase secrets set <SECRET_NAME>=<value>`
            )
        }

        assertEquals(body.healthy, true)
    })

    await t.step("CORS preflight returns 200 with headers", async () => {
        const response = await fetch(FUNCTION_URL, { method: "OPTIONS" })
        await response.body?.cancel()

        assertEquals(response.status, 200)
        assertExists(response.headers.get("access-control-allow-origin"))
        assertExists(response.headers.get("access-control-allow-methods"))
        assertExists(response.headers.get("access-control-allow-headers"))
    })

    // =========================================================================
    // INPUT VALIDATION
    // =========================================================================

    await t.step("returns error for missing response field", async () => {
        const response = await callNotifyRSVP({
            device_fingerprint: "test"
            // response is missing
        })
        const body = await response.json()

        assertEquals(response.status, 500)
        assertExists(body.error)
        assert(
            body.error.includes("response") || body.error.includes("Invalid"),
            "Error should mention missing/invalid response"
        )
    })

    await t.step("returns error for invalid response type", async () => {
        const response = await callNotifyRSVP({
            response: "maybe", // invalid - must be 'yes' or 'need_time'
            device_fingerprint: "test"
        })
        const body = await response.json()

        assertEquals(response.status, 500)
        assertExists(body.error)
        assert(
            body.error.includes("Invalid") || body.error.includes("response"),
            "Error should mention invalid response type"
        )
    })

    await t.step("returns error for invalid JSON body", async () => {
        const response = await fetch(FUNCTION_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: "not valid json"
        })
        const body = await response.json()

        assertEquals(response.status, 500)
        assertExists(body.error)
    })

    // =========================================================================
    // SUCCESS CASES
    // =========================================================================

    await t.step("returns success for 'yes' response", async () => {
        const payload = createRSVPPayload({ response: "yes" })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertEquals(body.success, true)
        assertExists(body.emailId, "Success response should have emailId")
        assertEquals(body.response, "yes")

        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
    })

    await t.step("returns success for 'need_time' with preferred_date", async () => {
        const payload = createRSVPPayload({
            response: "need_time",
            preferred_date: "2026-02-10"
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertEquals(body.success, true)
        assertExists(body.emailId, "Success response should have emailId")
        assertEquals(body.response, "need_time")

        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
    })

    await t.step("returns Content-Type application/json", async () => {
        const payload = createRSVPPayload()

        const response = await callNotifyRSVP(payload)
        await response.json() // consume body

        assertEquals(response.headers.get("content-type"), "application/json")
    })

    // =========================================================================
    // DATABASE VERIFICATION
    // Tests ensure records are stored in rsvp_responses table
    // =========================================================================

    await t.step("stores 'yes' response in rsvp_responses table", async () => {
        const fingerprint = `db_test_yes_${Date.now()}`
        const payload = createRSVPPayload({
            response: "yes",
            device_fingerprint: fingerprint
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)

        // Give the DB a moment to commit
        await new Promise(r => setTimeout(r, 200))

        // Verify record was stored
        const record = await getRSVPRecord(fingerprint)
        assertExists(record, "Record should exist in rsvp_responses table")
        assertEquals(record.response, "yes")
        assertEquals(record.device_fingerprint, fingerprint)

        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
    })

    await t.step("stores 'need_time' with preferred_date in database", async () => {
        const fingerprint = `db_test_needtime_${Date.now()}`
        const preferredDate = "2026-02-15"
        const payload = createRSVPPayload({
            response: "need_time",
            preferred_date: preferredDate,
            device_fingerprint: fingerprint
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)

        // Give the DB a moment to commit
        await new Promise(r => setTimeout(r, 200))

        // Verify record was stored with correct data
        const record = await getRSVPRecord(fingerprint)
        assertExists(record, "Record should exist in rsvp_responses table")
        assertEquals(record.response, "need_time")
        assertEquals(record.preferred_date, preferredDate)
        assertEquals(record.device_fingerprint, fingerprint)

        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
    })

    await t.step("stores user_agent from request", async () => {
        const fingerprint = `db_test_ua_${Date.now()}`
        const userAgent = "Vitest Test Runner - User Agent Test"
        const payload = createRSVPPayload({
            response: "yes",
            device_fingerprint: fingerprint,
            user_agent: userAgent
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)

        await new Promise(r => setTimeout(r, 200))

        const record = await getRSVPRecord(fingerprint)
        assertExists(record, "Record should exist in rsvp_responses table")
        assertEquals(record.user_agent, userAgent)

        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
    })

    // =========================================================================
    // EMAIL CONTENT VERIFICATION
    // =========================================================================

    await t.step("subject includes 'YES' for yes response", async () => {
        const payload = createRSVPPayload({ response: "yes" })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertExists(body.emailId)
        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

        const email = await getEmailFromResend(body.emailId)
        assertExists(email, "Should retrieve email from Resend")
        assert(
            email.subject.toLowerCase().includes("yes"),
            `Subject should include 'yes' for yes response, got: ${email.subject}`
        )
    })

    await t.step("subject includes preferred date for need_time response", async () => {
        const payload = createRSVPPayload({
            response: "need_time",
            preferred_date: "2026-02-15"
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertExists(body.emailId)
        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

        const email = await getEmailFromResend(body.emailId)
        assertExists(email, "Should retrieve email from Resend")
        assert(
            email.subject.includes("2026-02-15") || email.subject.toLowerCase().includes("time"),
            `Subject should mention date or 'time' for need_time response, got: ${email.subject}`
        )
    })

    await t.step("email HTML includes event details", async () => {
        const payload = createRSVPPayload({ response: "yes" })
        const rsvpConfig = await getRSVPConfig()

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertExists(body.emailId)
        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

        const email = await getEmailFromResend(body.emailId)
        assertExists(email, "Should retrieve email from Resend")
        assert(
            email.html.includes(rsvpConfig.display_location),
            `Email should include location "${rsvpConfig.display_location}"`
        )
        assert(
            email.html.includes(rsvpConfig.deadline),
            `Email should include deadline "${rsvpConfig.deadline}"`
        )
    })

    await t.step("email sent from correct address", async () => {
        const payload = createRSVPPayload({ response: "yes" })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertExists(body.emailId)
        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

        const email = await getEmailFromResend(body.emailId)
        assertExists(email, "Should retrieve email from Resend")
        const expectedFromEmail = getFromEmail('rsvp')
        assert(
            email.from.includes(expectedFromEmail),
            `Email should be from ${expectedFromEmail}, got: ${email.from}`
        )
    })

    // =========================================================================
    // EDGE CASES
    // =========================================================================

    await t.step("handles need_time without preferred_date", async () => {
        const payload = createRSVPPayload({
            response: "need_time"
            // preferred_date is optional
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        // Should succeed even without date
        assertEquals(response.status, 200)
        assertEquals(body.success, true)
    })

    await t.step("test emails go to sink address (Vitest user agent)", async () => {
        const payload = createRSVPPayload({
            response: "yes",
            user_agent: "Vitest Test Runner" // Should trigger test routing
        })

        const response = await callNotifyRSVP(payload)
        const body = await response.json()

        assertEquals(response.status, 200)
        assertExists(body.emailId)
        await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

        const email = await getEmailFromResend(body.emailId)
        assertExists(email, "Should retrieve email from Resend")
        assert(
            email.to.includes(TEST_EMAIL.SINK_ADDRESS),
            `Test email should go to ${TEST_EMAIL.SINK_ADDRESS}, got: ${email.to}`
        )
    })

    // =========================================================================
    // CLEANUP
    // Remove test records from database
    // =========================================================================

    await t.step("CLEANUP: remove test records from rsvp_responses", async () => {
        await cleanupTestRecords()
        console.log(`Cleaned up ${testFingerprints.length} test fingerprints`)
    })

})
