/**
 * Tests for newsletter-webhook edge function
 *
 * Uses a test ECDSA keypair to sign webhook payloads, testing the full flow
 * including signature verification against real Supabase.
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *   SUPABASE_SERVICE_ROLE_KEY - Required for DB verification tests
 *
 * Run:
 *   deno test --no-check --allow-all supabase/functions/tests/newsletter-webhook_test.ts
 *
 * For full integration tests, set SENDGRID_WEBHOOK_VERIFICATION_KEY to test public key:
 *   MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE41UjoC5pvCzDPgtNXdiIC4EmDZmpABH2dacasc6DjBJ3vVVPPSk8uGgOsrYdVOlP8ltkKWgaZlvbRrV0LU4h6A==
 */

import { assertEquals, assertExists } from "jsr:@std/assert"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3"

// Import the pure function we're testing
import { parseUtmCampaign } from "../newsletter-webhook/index.ts"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
  )
}

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/newsletter-webhook`

// Create Supabase client for DB verification (needs service role for full access)
const supabase = SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// =============================================================================
// TEST KEYPAIR FOR SIGNING WEBHOOK PAYLOADS
// =============================================================================
//
// To use these tests, set SENDGRID_WEBHOOK_VERIFICATION_KEY in the edge function
// environment to the TEST_PUBLIC_KEY_BASE64 value below.
//
// Generate new keypair if needed:
//   const keyPair = await crypto.subtle.generateKey(
//     { name: "ECDSA", namedCurve: "P-256" },
//     true,
//     ["sign", "verify"]
//   )

// Pre-generated test keypair (ECDSA P-256)
// Private key in PKCS8 format, base64 encoded
const TEST_PRIVATE_KEY_BASE64 = "MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgH4AUGPqArGxf0zk+XA6t0D6B1zMo70EqZBh5HKnlPGOhRANCAATjVSOgLmm8LMM+C01d2IgLgSYNmakAEfZ1pxqxzoOMEne9VU89KTy4aA6yth1U6U/yW2QpaBpmW9tGtXQtTiHo"

// Public key in SPKI format, base64 encoded - SET THIS AS SENDGRID_WEBHOOK_VERIFICATION_KEY
const TEST_PUBLIC_KEY_BASE64 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE41UjoC5pvCzDPgtNXdiIC4EmDZmpABH2dacasc6DjBJ3vVVPPSk8uGgOsrYdVOlP8ltkKWgaZlvbRrV0LU4h6A=="

/**
 * Sign a webhook payload using our test private key
 */
async function signPayload(payload: string, timestamp: string): Promise<string> {
  // Import the private key
  const keyBytes = Uint8Array.from(atob(TEST_PRIVATE_KEY_BASE64), c => c.charCodeAt(0))
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  )

  // Sign timestamp + payload (same format SendGrid uses)
  const encoder = new TextEncoder()
  const data = encoder.encode(timestamp + payload)
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    data
  )

  // Return base64 encoded signature
  return btoa(String.fromCharCode(...new Uint8Array(signature)))
}

/**
 * Generate a unique test email to avoid conflicts
 */
function testEmail(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2)}@webhook-test.local`
}

/**
 * Clean up test data after tests
 */
async function cleanupTestEmail(email: string): Promise<void> {
  await supabase.from("notification_queue").delete().eq("email", email)
  await supabase.from("newsletter_clicks").delete().eq("email", email)
  await supabase.from("newsletter_subscribers").delete().eq("email", email)
}

// =============================================================================
// UNIT TESTS - Pure functions only (no DB, no mocks)
// =============================================================================

Deno.test("parseUtmCampaign", async (t) => {
  await t.step("extracts utm_campaign from valid URL", () => {
    const result = parseUtmCampaign("https://example.com/post?utm_campaign=my-post-slug")
    assertEquals(result, "my-post-slug")
  })

  await t.step("extracts utm_campaign with multiple params", () => {
    const result = parseUtmCampaign(
      "https://example.com/post?utm_source=newsletter&utm_campaign=test-slug&utm_medium=email"
    )
    assertEquals(result, "test-slug")
  })

  await t.step("returns null for URL without utm_campaign", () => {
    const result = parseUtmCampaign("https://example.com/post?utm_source=newsletter")
    assertEquals(result, null)
  })

  await t.step("returns null for invalid URL", () => {
    const result = parseUtmCampaign("not-a-url")
    assertEquals(result, null)
  })

  await t.step("returns null for undefined input", () => {
    const result = parseUtmCampaign(undefined)
    assertEquals(result, null)
  })

  await t.step("returns null for empty string", () => {
    const result = parseUtmCampaign("")
    assertEquals(result, null)
  })
})

// =============================================================================
// INTEGRATION TESTS - Security (no signature needed)
// =============================================================================

Deno.test("newsletter-webhook security", async (t) => {
  await t.step("PROBE: production secrets are configured", async () => {
    const response = await fetch(`${FUNCTION_URL}/health`)
    const body = await response.json()

    if (!body.healthy) {
      throw new Error(
        `PRODUCTION CONFIG ERROR: newsletter-webhook is unhealthy.\n` +
        `Check Supabase function logs for missing secrets:\n` +
        `  npx supabase functions logs newsletter-webhook\n\n` +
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
    assertExists(response.headers.get("access-control-allow-headers"))
  })

  await t.step("rejects request without signature headers (401)", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
      },
      body: JSON.stringify([{ event: "click", email: "test@test.com" }])
    })

    assertEquals(response.status, 401)
    const body = await response.json()
    assertExists(body.error)
  })

  await t.step("rejects request with invalid signature (401)", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "X-Twilio-Email-Event-Webhook-Signature": "invalid-signature",
        "X-Twilio-Email-Event-Webhook-Timestamp": "1234567890"
      },
      body: JSON.stringify([{ event: "click", email: "test@test.com" }])
    })

    assertEquals(response.status, 401)
    const body = await response.json()
    assertExists(body.error)
  })

  await t.step("rejects request with missing timestamp (401)", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "X-Twilio-Email-Event-Webhook-Signature": "some-signature"
      },
      body: JSON.stringify([{ event: "click" }])
    })

    assertEquals(response.status, 401)
    const body = await response.json()
    assertExists(body.error)
  })
})

// =============================================================================
// INTEGRATION TESTS - Full flow with signed payloads
// =============================================================================
//
// These tests require SENDGRID_WEBHOOK_VERIFICATION_KEY to be set to the test public key.
// If not configured, these tests will be skipped.

Deno.test("newsletter-webhook signed requests", async (t) => {
  // First, verify we can sign and the function accepts our signature
  const testPayload = JSON.stringify([{ event: "delivered", email: "probe@test.com" }])
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const signature = await signPayload(testPayload, timestamp)

  const probeResponse = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
      "X-Twilio-Email-Event-Webhook-Signature": signature,
      "X-Twilio-Email-Event-Webhook-Timestamp": timestamp
    },
    body: testPayload
  })

  // If we get 401, the test keypair isn't configured - skip remaining tests
  if (probeResponse.status === 401) {
    await probeResponse.body?.cancel()
    console.log("\n⚠️  Skipping signed request tests - SENDGRID_WEBHOOK_VERIFICATION_KEY not set to test key")
    console.log(`   Set it to: ${TEST_PUBLIC_KEY_BASE64}\n`)
    return
  }

  await probeResponse.body?.cancel()

  await t.step("handles empty events array gracefully", async () => {
    const payload = JSON.stringify([])
    const ts = Math.floor(Date.now() / 1000).toString()
    const sig = await signPayload(payload, ts)

    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "X-Twilio-Email-Event-Webhook-Signature": sig,
        "X-Twilio-Email-Event-Webhook-Timestamp": ts
      },
      body: payload
    })

    assertEquals(response.status, 200)
    const body = await response.json()
    assertEquals(body.processed, 0)
    assertEquals(body.clicks, 0)
  })

  await t.step("processes click event and creates subscriber", async () => {
    const email = testEmail()
    const sgEventId = `test-click-${Date.now()}`

    try {
      const payload = JSON.stringify([{
        event: "click",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: sgEventId,
        sg_message_id: "test-msg-123",
        url: "https://example.com/post?utm_campaign=test-post"
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      const body = await response.json()
      assertEquals(body.processed, 1)
      assertEquals(body.clicks, 1)

      // Verify subscriber was auto-created as inactive
      const { data: subscriber } = await supabase
        .from("newsletter_subscribers")
        .select("email, name, is_active")
        .eq("email", email)
        .single()

      assertExists(subscriber, "Subscriber should be auto-created")
      assertEquals(subscriber.email, email)
      assertEquals(subscriber.name, "Auto-added (click tracking)")
      assertEquals(subscriber.is_active, false)

      // Verify click was recorded with sg_event_id
      const { data: click } = await supabase
        .from("newsletter_clicks")
        .select("email, sg_event_id, url")
        .eq("sg_event_id", sgEventId)
        .single()

      assertExists(click, "Click should be recorded")
      assertEquals(click.email, email)
      assertEquals(click.sg_event_id, sgEventId)
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("deduplicates clicks by sg_event_id", async () => {
    const email = testEmail()
    const sgEventId = `test-dedup-${Date.now()}`

    try {
      const event = {
        event: "click",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: sgEventId,
        url: "https://example.com"
      }

      // Send the same event twice
      for (let i = 0; i < 2; i++) {
        const payload = JSON.stringify([event])
        const ts = Math.floor(Date.now() / 1000).toString()
        const sig = await signPayload(payload, ts)

        const response = await fetch(FUNCTION_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
            "X-Twilio-Email-Event-Webhook-Signature": sig,
            "X-Twilio-Email-Event-Webhook-Timestamp": ts
          },
          body: payload
        })
        assertEquals(response.status, 200)
        await response.body?.cancel()
      }

      // Should only have one click record despite two requests
      const { data: clicks } = await supabase
        .from("newsletter_clicks")
        .select("id")
        .eq("sg_event_id", sgEventId)

      assertEquals(clicks?.length, 1, "Should deduplicate by sg_event_id")
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("marks subscriber inactive on unsubscribe", async () => {
    const email = testEmail()

    try {
      // First create an active subscriber
      await supabase.from("newsletter_subscribers").insert({
        email: email,
        name: "Test User",
        is_active: true
      })

      // Send unsubscribe event
      const payload = JSON.stringify([{
        event: "unsubscribe",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: `test-unsub-${Date.now()}`
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      await response.body?.cancel()

      // Verify subscriber is now inactive
      const { data: subscriber } = await supabase
        .from("newsletter_subscribers")
        .select("is_active")
        .eq("email", email)
        .single()

      assertEquals(subscriber?.is_active, false, "Subscriber should be marked inactive")
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("marks subscriber inactive on bounce", async () => {
    const email = testEmail()

    try {
      // First create an active subscriber
      await supabase.from("newsletter_subscribers").insert({
        email: email,
        name: "Bounce Test",
        is_active: true
      })

      // Send bounce event
      const payload = JSON.stringify([{
        event: "bounce",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: `test-bounce-${Date.now()}`
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      await response.body?.cancel()

      // Verify subscriber is now inactive
      const { data: subscriber } = await supabase
        .from("newsletter_subscribers")
        .select("is_active")
        .eq("email", email)
        .single()

      assertEquals(subscriber?.is_active, false, "Subscriber should be marked inactive on bounce")
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("processes multiple events in single request", async () => {
    const email1 = testEmail()
    const email2 = testEmail()

    try {
      const payload = JSON.stringify([
        {
          event: "click",
          email: email1,
          timestamp: Math.floor(Date.now() / 1000),
          sg_event_id: `test-multi-1-${Date.now()}`,
          url: "https://example.com"
        },
        {
          event: "click",
          email: email2,
          timestamp: Math.floor(Date.now() / 1000),
          sg_event_id: `test-multi-2-${Date.now()}`,
          url: "https://example.com"
        }
      ])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      const body = await response.json()
      assertEquals(body.processed, 2)
      assertEquals(body.clicks, 2)
    } finally {
      await cleanupTestEmail(email1)
      await cleanupTestEmail(email2)
    }
  })

  await t.step("returns 200 even on malformed event data", async () => {
    // Send event with missing required fields - function should return 200 to prevent SendGrid retries
    const payload = JSON.stringify([{
      event: "click"
      // Missing: email, sg_event_id, timestamp
    }])
    const ts = Math.floor(Date.now() / 1000).toString()
    const sig = await signPayload(payload, ts)

    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "X-Twilio-Email-Event-Webhook-Signature": sig,
        "X-Twilio-Email-Event-Webhook-Timestamp": ts
      },
      body: payload
    })

    // Should return 200 even if processing fails (prevents SendGrid retries)
    assertEquals(response.status, 200)
    await response.body?.cancel()
  })

  await t.step("queues click notification", async () => {
    const email = testEmail()
    const sgEventId = `test-queue-${Date.now()}`

    try {
      const payload = JSON.stringify([{
        event: "click",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: sgEventId,
        url: "https://example.com/post?utm_campaign=queue-test"
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      await response.body?.cancel()

      // Verify notification was queued (notifications ARE enabled in production config)
      const { data: queued } = await supabase
        .from("notification_queue")
        .select("event_type, email")
        .eq("email", email)

      // Assert unconditionally - notifications are enabled in config
      assertExists(queued, "Notification should be queued")
      assertEquals(queued.length, 1, "Should have exactly 1 queued notification")
      assertEquals(queued[0].event_type, "click")
      assertEquals(queued[0].email, email)
    } finally {
      await cleanupTestEmail(email)
    }
  })

  await t.step("updates scheduled send to sent on delivered event (#274)", async () => {
    // Create a scheduled send record
    const { data: send, error: insertError } = await supabase.from("newsletter_sends").insert({
      post_id: 1,
      format: "full",
      subject: "Delivered Test",
      recipient_count: 1,
      status: "scheduled",
      scheduled_for: new Date().toISOString(),
      sent_at: null
    }).select("id, status, sent_at").single()

    assertEquals(insertError, null, `Failed to create test send record: ${insertError?.message}`)
    assertEquals(send.status, "scheduled")
    assertEquals(send.sent_at, null)

    const email = testEmail()
    try {
      // Send delivered event with send_id (simulating custom_args from SendGrid)
      const deliveredTimestamp = Math.floor(Date.now() / 1000)
      const payload = JSON.stringify([{
        event: "delivered",
        email: email,
        timestamp: deliveredTimestamp,
        sg_event_id: `test-delivered-${Date.now()}`,
        send_id: send.id  // This comes from custom_args in real webhook
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      await response.body?.cancel()

      // Verify status changed from 'scheduled' to 'sent'
      const { data: updated } = await supabase.from("newsletter_sends")
        .select("status, sent_at")
        .eq("id", send.id)
        .single()

      assertEquals(updated?.status, "sent", "Status should be updated to 'sent'")
      assertExists(updated?.sent_at, "sent_at should be populated")
    } finally {
      await cleanupTestEmail(email)
      await supabase.from("newsletter_sends").delete().eq("id", send.id)
    }
  })

  await t.step("delivered event is idempotent (multiple events don't re-update)", async () => {
    // Create a send that's already 'sent'
    const { data: send, error: insertError } = await supabase.from("newsletter_sends").insert({
      post_id: 1,
      format: "full",
      subject: "Idempotent Test",
      recipient_count: 1,
      status: "sent",
      sent_at: "2025-12-15T12:00:00Z"
    }).select("id, sent_at").single()

    assertEquals(insertError, null, `Failed to create test send record: ${insertError?.message}`)
    const originalSentAt = send.sent_at

    const email = testEmail()
    try {
      // Send another delivered event - should NOT update sent_at
      const payload = JSON.stringify([{
        event: "delivered",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: `test-idempotent-${Date.now()}`,
        send_id: send.id
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      await response.body?.cancel()

      // Verify sent_at was NOT changed (idempotent)
      const { data: updated } = await supabase.from("newsletter_sends")
        .select("status, sent_at")
        .eq("id", send.id)
        .single()

      assertEquals(updated?.status, "sent")
      assertEquals(updated?.sent_at, originalSentAt, "sent_at should not change for already-sent records")
    } finally {
      await cleanupTestEmail(email)
      await supabase.from("newsletter_sends").delete().eq("id", send.id)
    }
  })

  await t.step("increments click count via RPC", async () => {
    // Create a test send record (most recent by sent_at so RPC targets it)
    const { data: send, error: insertError } = await supabase.from("newsletter_sends").insert({
      post_id: 1,
      format: "full",
      subject: "RPC Test",
      recipient_count: 1,
      status: "sent",
      sent_at: new Date().toISOString(),
      clicks: 0
    }).select("id, clicks").single()

    // Fail loudly if fixture creation fails - test must not silently skip
    assertEquals(insertError, null, `Failed to create test send record: ${insertError?.message}`)

    const email = testEmail()
    try {
      // Send click event
      const payload = JSON.stringify([{
        event: "click",
        email: email,
        timestamp: Math.floor(Date.now() / 1000),
        sg_event_id: `test-rpc-${Date.now()}`,
        sg_message_id: "test-rpc-msg",
        url: "https://example.com"
      }])
      const ts = Math.floor(Date.now() / 1000).toString()
      const sig = await signPayload(payload, ts)

      const response = await fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
          "X-Twilio-Email-Event-Webhook-Signature": sig,
          "X-Twilio-Email-Event-Webhook-Timestamp": ts
        },
        body: payload
      })

      assertEquals(response.status, 200)
      await response.body?.cancel()

      // Verify clicks was incremented via RPC
      const { data: updated } = await supabase.from("newsletter_sends")
        .select("clicks").eq("id", send.id).single()

      assertEquals(updated?.clicks, 1, "clicks should be incremented from 0 to 1")
    } finally {
      await cleanupTestEmail(email)
      await supabase.from("newsletter_sends").delete().eq("id", send.id)
    }
  })
})
