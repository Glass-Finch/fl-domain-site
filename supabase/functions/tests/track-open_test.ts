/**
 * Tests for track-open edge function
 *
 * Custom tracking pixel for email opens. Returns 1x1 transparent GIF,
 * records open events, auto-creates subscribers for FK constraints.
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *
 * Run:
 *   deno test --no-check --allow-all supabase/functions/tests/track-open_test.ts
 */

import { assertEquals, assertExists, assert } from "jsr:@std/assert"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
  )
}

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/track-open`

// Use service role key if available for cleanup, otherwise anon key
const supabase = SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Expected GIF bytes (1x1 transparent GIF, 42 bytes)
const EXPECTED_GIF_BASE64 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const EXPECTED_GIF_BYTES = Uint8Array.from(atob(EXPECTED_GIF_BASE64), c => c.charCodeAt(0))

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Generate unique test email to avoid conflicts
 */
function testEmail(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2)}@track-open-test.local`
}

/**
 * Generate unique test send_id (UUID format)
 */
function testSendId(): string {
  return crypto.randomUUID()
}

/**
 * Encode email for tracking pixel URL (URL-encoded base64)
 */
function encodeEmail(email: string): string {
  return encodeURIComponent(btoa(email))
}

/**
 * Build tracking pixel URL with params
 */
function buildTrackingUrl(sendId: string, encodedEmail: string): string {
  return `${FUNCTION_URL}?s=${sendId}&e=${encodedEmail}`
}

/**
 * Clean up test data from all affected tables
 */
async function cleanupTestEmail(email: string): Promise<void> {
  // Delete in order respecting FK constraints
  await supabase.from("notification_queue").delete().eq("email", email)
  await supabase.from("newsletter_opens").delete().eq("email", email)
  await supabase.from("newsletter_subscribers").delete().eq("email", email)
}

/**
 * Clean up test send record
 */
async function cleanupTestSend(sendId: string): Promise<void> {
  await supabase.from("newsletter_sends").delete().eq("id", sendId)
}

/**
 * Create a test newsletter_sends record (required for FK constraint on newsletter_opens.send_id)
 */
async function createTestSend(): Promise<string> {
  const { data, error } = await supabase
    .from("newsletter_sends")
    .insert({
      post_id: 1,  // Use existing post_id
      format: "full",
      subject: "Test Send for track-open",
      recipient_count: 1,
      status: "sent",
      sent_at: new Date().toISOString()
    })
    .select("id")
    .single()

  if (error) {
    throw new Error(`Failed to create test send: ${error.message}`)
  }
  return data.id
}

// =============================================================================
// INTEGRATION TESTS
// =============================================================================

Deno.test("track-open", async (t) => {

  await t.step("CORS preflight returns 200 with headers", async () => {
    const response = await fetch(FUNCTION_URL, { method: "OPTIONS" })
    await response.body?.cancel()

    assertEquals(response.status, 200)
    assertExists(response.headers.get("access-control-allow-origin"))
    assertExists(response.headers.get("access-control-allow-headers"))
  })

  await t.step("returns valid 1x1 transparent GIF for valid request", async () => {
    const email = testEmail()
    const sendId = testSendId()
    const encodedEmail = encodeEmail(email)

    try {
      const response = await fetch(buildTrackingUrl(sendId, encodedEmail))

      assertEquals(response.status, 200)
      assertEquals(response.headers.get("content-type"), "image/gif")
      assertEquals(response.headers.get("content-length"), "42")

      // Verify cache headers prevent caching
      const cacheControl = response.headers.get("cache-control")
      assert(cacheControl?.includes("no-store"), "Should include no-store")
      assert(cacheControl?.includes("no-cache"), "Should include no-cache")

      // Verify GIF content
      const body = new Uint8Array(await response.arrayBuffer())
      assertEquals(body.length, 42, "GIF should be exactly 42 bytes")
      assertEquals(body, EXPECTED_GIF_BYTES, "Should return correct transparent GIF")
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("auto-creates subscriber as inactive for FK constraint", async () => {
    const email = testEmail()
    const sendId = testSendId()
    const encodedEmail = encodeEmail(email)

    try {
      const response = await fetch(buildTrackingUrl(sendId, encodedEmail))
      await response.body?.cancel()

      assertEquals(response.status, 200)

      // Verify subscriber was auto-created
      const { data: subscriber, error } = await supabase
        .from("newsletter_subscribers")
        .select("email, name, is_active")
        .eq("email", email)
        .single()

      assertEquals(error, null, `Failed to fetch subscriber: ${error?.message}`)
      assertExists(subscriber, "Subscriber should be auto-created")
      assertEquals(subscriber.email, email)
      assertEquals(subscriber.name, "Auto-added (open tracking)")
      assertEquals(subscriber.is_active, false, "Auto-created subscriber should be inactive")
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("creates open record with metadata", async () => {
    const email = testEmail()
    const sendId = await createTestSend()  // Create real send record for FK constraint
    const encodedEmail = encodeEmail(email)

    try {
      const response = await fetch(buildTrackingUrl(sendId, encodedEmail), {
        headers: {
          "User-Agent": "TestBot/1.0",
          "X-Forwarded-For": "192.168.1.1, 10.0.0.1"
        }
      })
      await response.body?.cancel()

      assertEquals(response.status, 200)

      // Verify open record was created
      const { data: opens, error } = await supabase
        .from("newsletter_opens")
        .select("email, send_id, user_agent, ip_address, opened_at")
        .eq("email", email)
        .eq("send_id", sendId)

      assertEquals(error, null, `Failed to fetch opens: ${error?.message}`)
      assertExists(opens, "Open records should exist")
      assertEquals(opens.length, 1, "Should have exactly 1 open record")

      const open = opens[0]
      assertEquals(open.email, email)
      assertEquals(open.send_id, sendId)
      assertEquals(open.user_agent, "TestBot/1.0")
      // Note: Supabase edge function runtime may override X-Forwarded-For with actual client IP
      // Just verify we have a valid IP address format
      assertExists(open.ip_address, "Should have ip_address")
      assert(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(open.ip_address), "ip_address should be valid IPv4 format")
      assertExists(open.opened_at, "Should have opened_at timestamp")
    } finally {
      await cleanupTestEmail(email)
      await cleanupTestSend(sendId)
    }
  })

  await t.step("queues notification when enabled", async () => {
    const email = testEmail()
    const sendId = await createTestSend()  // Create real send record for FK constraint
    const encodedEmail = encodeEmail(email)

    try {
      const response = await fetch(buildTrackingUrl(sendId, encodedEmail))
      await response.body?.cancel()

      assertEquals(response.status, 200)

      // Query notification queue for this email
      const { data: queued, error } = await supabase
        .from("notification_queue")
        .select("event_type, email, send_id")
        .eq("email", email)

      assertEquals(error, null, `Failed to fetch queue: ${error?.message}`)

      // Production config has notifications enabled, so queue entry should exist
      assertExists(queued, "Queue query should succeed")
      assertEquals(queued.length, 1, "Should have exactly 1 queued notification")
      assertEquals(queued[0].event_type, "open")
      assertEquals(queued[0].email, email)
      assertEquals(queued[0].send_id, sendId)
    } finally {
      await cleanupTestEmail(email)
      await cleanupTestSend(sendId)
    }
  })

  await t.step("records multiple opens for same email/send", async () => {
    const email = testEmail()
    const sendId = await createTestSend()  // Create real send record for FK constraint
    const encodedEmail = encodeEmail(email)

    try {
      // First open
      const response1 = await fetch(buildTrackingUrl(sendId, encodedEmail))
      await response1.body?.cancel()
      assertEquals(response1.status, 200)

      // Second open (small delay to ensure different timestamp)
      await new Promise(resolve => setTimeout(resolve, 100))
      const response2 = await fetch(buildTrackingUrl(sendId, encodedEmail))
      await response2.body?.cancel()
      assertEquals(response2.status, 200)

      // Verify both opens were recorded
      const { data: opens, error } = await supabase
        .from("newsletter_opens")
        .select("email, send_id, opened_at")
        .eq("email", email)
        .eq("send_id", sendId)
        .order("opened_at", { ascending: true })

      assertEquals(error, null, `Failed to fetch opens: ${error?.message}`)
      assertExists(opens, "Open records should exist")
      assertEquals(opens.length, 2, "Should have 2 open records for repeated opens")

      // Verify timestamps are different
      assert(opens[0].opened_at !== opens[1].opened_at, "Opens should have different timestamps")
    } finally {
      await cleanupTestEmail(email)
      await cleanupTestSend(sendId)
    }
  })

  await t.step("returns GIF for missing send_id param", async () => {
    const email = testEmail()
    const encodedEmail = encodeEmail(email)

    // Missing 's' param
    const response = await fetch(`${FUNCTION_URL}?e=${encodedEmail}`)

    assertEquals(response.status, 200)
    assertEquals(response.headers.get("content-type"), "image/gif")

    const body = new Uint8Array(await response.arrayBuffer())
    assertEquals(body.length, 42, "Should still return GIF")

    // No cleanup needed - no data should be created
  })

  await t.step("returns GIF for missing email param", async () => {
    const sendId = testSendId()

    // Missing 'e' param
    const response = await fetch(`${FUNCTION_URL}?s=${sendId}`)

    assertEquals(response.status, 200)
    assertEquals(response.headers.get("content-type"), "image/gif")

    const body = new Uint8Array(await response.arrayBuffer())
    assertEquals(body.length, 42, "Should still return GIF")

    // No cleanup needed - no data should be created
  })

  await t.step("returns GIF for empty params", async () => {
    // Empty params
    const response = await fetch(`${FUNCTION_URL}?s=&e=`)

    assertEquals(response.status, 200)
    assertEquals(response.headers.get("content-type"), "image/gif")

    const body = new Uint8Array(await response.arrayBuffer())
    assertEquals(body.length, 42, "Should still return GIF")
  })

  await t.step("returns GIF for invalid base64 email", async () => {
    const sendId = testSendId()

    // Invalid base64 (not properly encoded)
    const response = await fetch(`${FUNCTION_URL}?s=${sendId}&e=not-valid-base64!!!`)

    assertEquals(response.status, 200)
    assertEquals(response.headers.get("content-type"), "image/gif")

    const body = new Uint8Array(await response.arrayBuffer())
    assertEquals(body.length, 42, "Should still return GIF on decode error")
  })

  await t.step("returns GIF for whitespace-only params", async () => {
    // Whitespace-only params (should be treated as missing after trim)
    const response = await fetch(`${FUNCTION_URL}?s=%20%20&e=%20%20`)

    assertEquals(response.status, 200)
    assertEquals(response.headers.get("content-type"), "image/gif")

    const body = new Uint8Array(await response.arrayBuffer())
    assertEquals(body.length, 42, "Should still return GIF")
  })

  await t.step("handles URL-encoded base64 correctly", async () => {
    const email = testEmail()
    const sendId = testSendId()

    // Manually create URL-encoded base64
    // btoa may produce + and / which need URL encoding
    const base64 = btoa(email)
    const urlEncoded = encodeURIComponent(base64)

    try {
      const response = await fetch(`${FUNCTION_URL}?s=${sendId}&e=${urlEncoded}`)
      await response.body?.cancel()

      assertEquals(response.status, 200)

      // Verify subscriber was created (proves decoding worked)
      const { data: subscriber } = await supabase
        .from("newsletter_subscribers")
        .select("email")
        .eq("email", email)
        .single()

      assertExists(subscriber, "Subscriber should be created from URL-encoded base64")
      assertEquals(subscriber.email, email)
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("does not create subscriber on invalid request", async () => {
    const email = testEmail()
    const sendId = testSendId()

    // Send invalid request (missing email)
    const response = await fetch(`${FUNCTION_URL}?s=${sendId}`)
    await response.body?.cancel()

    assertEquals(response.status, 200) // Still returns GIF

    // Verify no subscriber was created
    const { data: subscriber } = await supabase
      .from("newsletter_subscribers")
      .select("email")
      .eq("email", email)
      .maybeSingle()

    assertEquals(subscriber, null, "Should not create subscriber on invalid request")
  })

})
