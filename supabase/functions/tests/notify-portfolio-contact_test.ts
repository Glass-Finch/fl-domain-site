/**
 * Tests for notify-portfolio-contact edge function
 *
 * Sends email when a portfolio contact form is submitted.
 * Triggered by database webhook (INSERT).
 *
 * NOTE: Tests that send emails actually call Resend API (acceptable per CLAUDE.md)
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *   RESEND_API_KEY - Optional. Enables email sending tests
 *   TEST_NOTIFICATION_EMAIL - Optional. Override test email recipient
 *
 * Run:
 *   export SUPABASE_URL="https://qgyxffmvtnjgwdnrpvaz.supabase.co"
 *   export SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
 *   deno test --no-check --allow-all supabase/functions/tests/notify-portfolio-contact_test.ts
 */

import { assertEquals, assertExists, assert } from "jsr:@std/assert"
import { PORTFOLIO_NOTIFICATION, CONFIG_KEYS } from "../_shared/constants.ts"
import { getFromEmail, getFromName, getSubjectPrefix } from "../_shared/email-template.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")

// Optional: RESEND_API_KEY enables email sending tests
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
  )
}

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/notify-portfolio-contact`

// Test emails go to this address instead of real inbox
const TEST_EMAIL = Deno.env.get("TEST_NOTIFICATION_EMAIL") || "test-notify@summersavefile.com"

// Delay between email-sending tests to avoid Resend rate limiting
const RATE_LIMIT_DELAY_MS = 600

// =============================================================================
// TYPES
// =============================================================================

interface ContactRecord {
  id: string
  name: string
  email: string | null
  message: string
  created_at: string
  ip_address: string | null
  user_agent: string | null
  referrer: string | null
}

interface ContactPayload {
  type: "INSERT"
  table: "portfolio_contacts"
  record: ContactRecord
  test_email?: string  // Override recipient for testing
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Create a contact record with sensible defaults
 */
function createContactRecord(overrides: Partial<ContactRecord> = {}): ContactRecord {
  return {
    id: crypto.randomUUID(),
    name: "Test User",
    email: "test@test.local",
    message: `Test message ${Date.now()}`,
    created_at: new Date().toISOString(),
    ip_address: "127.0.0.1",
    user_agent: "Test Agent",
    referrer: null,
    ...overrides
  }
}

/**
 * Create a webhook payload for INSERT
 */
function createPayload(
  record: ContactRecord,
  test_email?: string
): ContactPayload {
  return {
    type: "INSERT",
    table: "portfolio_contacts",
    record,
    test_email
  }
}

/**
 * Call the notify-portfolio-contact edge function
 */
async function callFunction(payload: unknown): Promise<Response> {
  return await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
    },
    body: JSON.stringify(payload)
  })
}

/**
 * Sleep for rate limiting
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// =============================================================================
// TESTS
// =============================================================================

Deno.test({
  name: "notify-portfolio-contact",
  // Supabase client creates internal intervals that aren't cleaned up
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async (t) => {

  // -------------------------------------------------------------------------
  // HEALTH CHECK
  // -------------------------------------------------------------------------

  await t.step("GET /health returns 200 when healthy or 503 when missing secrets", async () => {
    const response = await fetch(`${FUNCTION_URL}/health`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
      }
    })

    // Health check returns 200 (healthy) or 503 (missing secrets)
    assert(
      response.status === 200 || response.status === 503,
      `Expected 200 or 503, got ${response.status}`
    )

    const body = await response.json()
    assertExists(body.healthy, "Response should have 'healthy' field")
    assertEquals(typeof body.healthy, "boolean")

    if (response.status === 200) {
      assertEquals(body.healthy, true)
    } else {
      assertEquals(body.healthy, false)
    }
  })

  // -------------------------------------------------------------------------
  // PROBE TEST - Verify config exists
  // -------------------------------------------------------------------------

  await t.step("PROBE: portfolio_contact_config exists in app_settings", async () => {
    const supabase = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)

    const { data, error } = await supabase
      .from("app_settings")
      .select("setting_value")
      .eq("setting_key", CONFIG_KEYS.PORTFOLIO_CONTACT)
      .single()

    if (error) {
      throw new Error(
        `TEST INFRASTRUCTURE: portfolio_contact_config not found in app_settings. ` +
        `Error: ${error.message}. ` +
        `This config is required for the edge function to work.`
      )
    }

    assertExists(data)
    assertExists(data.setting_value)
    assertExists(data.setting_value.recipients)
    assert(data.setting_value.recipients.length > 0, "Must have at least one recipient")
  })

  // -------------------------------------------------------------------------
  // INVALID PAYLOADS
  // -------------------------------------------------------------------------

  await t.step("POST with empty body returns 500", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
      },
      body: ""
    })

    // Empty body causes JSON parse error
    assertEquals(response.status, 500)
    await response.body?.cancel()
  })

  await t.step("POST with missing record field returns 500", async () => {
    const response = await callFunction({
      type: "INSERT",
      table: "portfolio_contacts"
      // Missing record field
    })

    assertEquals(response.status, 500)
    const body = await response.json()
    assertExists(body.error)
    assert(body.error.includes("contact data"), `Error should mention contact data: ${body.error}`)
  })

  await t.step("POST with null record returns 500", async () => {
    const response = await callFunction({
      type: "INSERT",
      table: "portfolio_contacts",
      record: null
    })

    assertEquals(response.status, 500)
    await response.body?.cancel()
  })

  // -------------------------------------------------------------------------
  // VALID PAYLOADS (email sending)
  // -------------------------------------------------------------------------

  await t.step("POST with valid contact sends email (or skips if secrets missing)", async () => {
    // Check if function is healthy (has required secrets)
    const healthResponse = await fetch(`${FUNCTION_URL}/health`, {
      method: "GET",
      headers: { "Authorization": `Bearer ${SUPABASE_ANON_KEY}` }
    })
    const healthBody = await healthResponse.json()

    if (!healthBody.healthy) {
      console.log("SKIP: Function not healthy (missing secrets)")
      return
    }

    await sleep(RATE_LIMIT_DELAY_MS)

    const record = createContactRecord({
      name: "Integration Test User",
      email: "integration-test@test.local",
      message: "This is an integration test message from the Deno test suite."
    })

    const payload = createPayload(record, TEST_EMAIL)
    const response = await callFunction(payload)

    assertEquals(response.status, 200, `Expected 200, got ${response.status}`)

    const body = await response.json()
    assertEquals(body.success, true)
    assertExists(body.emailId, "Response should include emailId")
  })

  await t.step("POST with contact missing email still sends notification (or skips if secrets missing)", async () => {
    // Check if function is healthy (has required secrets)
    const healthResponse = await fetch(`${FUNCTION_URL}/health`, {
      method: "GET",
      headers: { "Authorization": `Bearer ${SUPABASE_ANON_KEY}` }
    })
    const healthBody = await healthResponse.json()

    if (!healthBody.healthy) {
      console.log("SKIP: Function not healthy (missing secrets)")
      return
    }

    await sleep(RATE_LIMIT_DELAY_MS)

    const record = createContactRecord({
      name: "No Email User",
      email: null,  // No email provided
      message: "Contact without email - should still work."
    })

    const payload = createPayload(record, TEST_EMAIL)
    const response = await callFunction(payload)

    assertEquals(response.status, 200)

    const body = await response.json()
    assertEquals(body.success, true)
    assertExists(body.emailId)
  })

  // -------------------------------------------------------------------------
  // CONSTANTS VERIFICATION
  // -------------------------------------------------------------------------

  await t.step("Email config constants are defined", () => {
    // PORTFOLIO_NOTIFICATION still has EMOJI
    assertExists(PORTFOLIO_NOTIFICATION.EMOJI)
    assertEquals(PORTFOLIO_NOTIFICATION.EMOJI, "📬")

    // FROM_EMAIL and FROM_NAME now come from EMAIL_BRAND_CONFIG via helpers
    const fromEmail = getFromEmail('franklisk')
    const fromName = getFromName()
    const subjectPrefix = getSubjectPrefix('franklisk')

    assert(fromEmail.includes("@"), "FROM_EMAIL should be a valid email")
    assertExists(fromName, "FROM_NAME should be defined")
    assertEquals(subjectPrefix, "[FrankLisk.com]", "Subject prefix should match")
  })
}})
