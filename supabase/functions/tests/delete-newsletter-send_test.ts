/**
 * Tests for delete-newsletter-send edge function
 *
 * Atomically deletes a newsletter send and all associated records
 * (opens, clicks, notification_queue) via database transaction.
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *   SUPABASE_SERVICE_ROLE_KEY - Required for creating test data
 *
 * Run:
 *   deno test --no-check --allow-all supabase/functions/tests/delete-newsletter-send_test.ts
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

if (!SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error(
    "SUPABASE_SERVICE_ROLE_KEY is required to create test data for delete-newsletter-send tests"
  )
}

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/delete-newsletter-send`

// Use service role key for all operations (creating/reading/deleting test data)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Generate unique test email
 */
function testEmail(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2)}@delete-send-test.local`
}

/**
 * Create a complete test send with opens, clicks, and queue records
 * Returns the send_id and emails used
 */
async function createTestSendWithRecords(): Promise<{ sendId: string; emails: string[] }> {
  const email1 = testEmail()
  const email2 = testEmail()
  const emails = [email1, email2]

  // First, ensure test subscribers exist (for FK constraints)
  for (const email of emails) {
    await supabase
      .from("newsletter_subscribers")
      .upsert({ email, name: "Test Subscriber", is_active: false }, { onConflict: "email" })
  }

  // Create the send record
  const { data: send, error: sendError } = await supabase
    .from("newsletter_sends")
    .insert({
      post_id: 1,
      format: "full",
      subject: "Test Send for delete-newsletter-send test",
      recipient_count: 2,
      status: "sent",
      sent_at: new Date().toISOString(),
      recipients: emails
    })
    .select("id")
    .single()

  if (sendError) {
    throw new Error(`Failed to create test send: ${sendError.message}`)
  }

  const sendId = send.id

  // Create opens
  await supabase.from("newsletter_opens").insert([
    { send_id: sendId, email: email1, opened_at: new Date().toISOString() },
    { send_id: sendId, email: email2, opened_at: new Date().toISOString() }
  ])

  // Create clicks
  await supabase.from("newsletter_clicks").insert([
    { send_id: sendId, email: email1, url: "https://test.com/link1", clicked_at: new Date().toISOString() },
    { send_id: sendId, email: email2, url: "https://test.com/link2", clicked_at: new Date().toISOString() }
  ])

  // Create notification queue entries
  await supabase.from("notification_queue").insert([
    { send_id: sendId, email: email1, event_type: "open", created_at: new Date().toISOString() },
    { send_id: sendId, email: email2, event_type: "click", created_at: new Date().toISOString() }
  ])

  return { sendId, emails }
}

/**
 * Verify all records for a send_id have been deleted
 */
async function verifyAllRecordsDeleted(sendId: string): Promise<{
  sends: number;
  opens: number;
  clicks: number;
  queue: number;
}> {
  const [sendsRes, opensRes, clicksRes, queueRes] = await Promise.all([
    supabase.from("newsletter_sends").select("id", { count: "exact", head: true }).eq("id", sendId),
    supabase.from("newsletter_opens").select("id", { count: "exact", head: true }).eq("send_id", sendId),
    supabase.from("newsletter_clicks").select("id", { count: "exact", head: true }).eq("send_id", sendId),
    supabase.from("notification_queue").select("id", { count: "exact", head: true }).eq("send_id", sendId)
  ])

  return {
    sends: sendsRes.count || 0,
    opens: opensRes.count || 0,
    clicks: clicksRes.count || 0,
    queue: queueRes.count || 0
  }
}

/**
 * Cleanup test subscribers
 */
async function cleanupTestSubscribers(emails: string[]): Promise<void> {
  for (const email of emails) {
    await supabase.from("newsletter_subscribers").delete().eq("email", email)
  }
}

/**
 * Force cleanup a send and all related data (for failed tests)
 */
async function forceCleanupSend(sendId: string, emails: string[]): Promise<void> {
  await supabase.from("notification_queue").delete().eq("send_id", sendId)
  await supabase.from("newsletter_clicks").delete().eq("send_id", sendId)
  await supabase.from("newsletter_opens").delete().eq("send_id", sendId)
  await supabase.from("newsletter_sends").delete().eq("id", sendId)
  await cleanupTestSubscribers(emails)
}

// =============================================================================
// INTEGRATION TESTS
// =============================================================================

Deno.test("delete-newsletter-send", async (t) => {

  await t.step("returns 405 for GET method", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json"
      }
    })

    assertEquals(response.status, 405)

    const body = await response.json()
    assertEquals(body.error, "Method not allowed")
  })

  await t.step("returns 400 when send_id is missing", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({})
    })

    assertEquals(response.status, 400)

    const body = await response.json()
    assertEquals(body.error, "send_id is required")
  })

  await t.step("deletes all associated records atomically", async () => {
    // Create test data
    const { sendId, emails } = await createTestSendWithRecords()

    try {
      // Verify records exist before deletion
      const beforeCounts = await verifyAllRecordsDeleted(sendId)
      assertEquals(beforeCounts.sends, 1, "Send should exist before deletion")
      assertEquals(beforeCounts.opens, 2, "Opens should exist before deletion")
      assertEquals(beforeCounts.clicks, 2, "Clicks should exist before deletion")
      assertEquals(beforeCounts.queue, 2, "Queue should exist before deletion")

      // Call the delete function
      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ send_id: sendId })
      })

      assertEquals(response.status, 200)

      const body = await response.json()
      assertExists(body.deleted, "Response should contain deleted counts")
      assertEquals(body.deleted.sends, 1)
      assertEquals(body.deleted.opens, 2)
      assertEquals(body.deleted.clicks, 2)
      assertEquals(body.deleted.queue, 2)

      // Verify all records are deleted
      const afterCounts = await verifyAllRecordsDeleted(sendId)
      assertEquals(afterCounts.sends, 0, "Send should be deleted")
      assertEquals(afterCounts.opens, 0, "Opens should be deleted")
      assertEquals(afterCounts.clicks, 0, "Clicks should be deleted")
      assertEquals(afterCounts.queue, 0, "Queue should be deleted")

    } finally {
      // Cleanup subscribers (sends and related data should be deleted)
      await cleanupTestSubscribers(emails)
    }
  })

  await t.step("handles non-existent send_id gracefully", async () => {
    const fakeSendId = crypto.randomUUID()

    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ send_id: fakeSendId })
    })

    // Should succeed (delete 0 records is valid)
    assertEquals(response.status, 200)

    const body = await response.json()
    assertExists(body.deleted)
    assertEquals(body.deleted.sends, 1) // Always reports 1 (the RPC doesn't verify existence)
    assertEquals(body.deleted.opens, 0)
    assertEquals(body.deleted.clicks, 0)
    assertEquals(body.deleted.queue, 0)
  })

  await t.step("CORS preflight returns 200 with headers", async () => {
    const response = await fetch(FUNCTION_URL, { method: "OPTIONS" })
    await response.body?.cancel()

    assertEquals(response.status, 200)
    assertExists(response.headers.get("access-control-allow-origin"))
    assertExists(response.headers.get("access-control-allow-headers"))
  })

  await t.step("does NOT delete newsletter_subscribers (data stays)", async () => {
    // Create test data
    const { sendId, emails } = await createTestSendWithRecords()

    try {
      // Verify subscribers exist
      for (const email of emails) {
        const { count } = await supabase
          .from("newsletter_subscribers")
          .select("id", { count: "exact", head: true })
          .eq("email", email)
        assertEquals(count, 1, `Subscriber ${email} should exist before deletion`)
      }

      // Delete the send
      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ send_id: sendId })
      })

      assertEquals(response.status, 200)
      await response.json() // consume body

      // Verify subscribers still exist
      for (const email of emails) {
        const { count } = await supabase
          .from("newsletter_subscribers")
          .select("id", { count: "exact", head: true })
          .eq("email", email)
        assertEquals(count, 1, `Subscriber ${email} should still exist after send deletion`)
      }

    } finally {
      // Cleanup (sends already deleted, but subscribers need cleanup)
      await cleanupTestSubscribers(emails)
    }
  })
})
