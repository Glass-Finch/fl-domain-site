/**
 * Tests for rotate-daily-quote edge function
 *
 * These are integration tests that call the deployed edge function.
 * The audit test validates weighting by querying production history.
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *
 * Run:
 *   deno test --allow-all supabase/functions/tests/rotate-daily-quote_test.ts
 */

import { assertEquals, assertExists, assert } from "jsr:@std/assert"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
  )
}

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/rotate-daily-quote`
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Helper to call the edge function
async function callRotateQuote(): Promise<Response> {
  return await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
    }
  })
}

Deno.test("rotate-daily-quote", async (t) => {

  await t.step("CORS preflight returns 200 with headers", async () => {
    const response = await fetch(FUNCTION_URL, { method: "OPTIONS" })
    await response.body?.cancel() // Consume body to avoid leak

    assertEquals(response.status, 200)
    assertExists(response.headers.get("access-control-allow-origin"))
    assertExists(response.headers.get("access-control-allow-headers"))
  })

  await t.step("returns valid response structure", async () => {
    const response = await callRotateQuote()
    assertEquals(response.status, 200)

    const body = await response.json()

    // Should be either 'skipped' or 'rotated'
    assert(
      body.status === "skipped" || body.status === "rotated",
      `Expected status 'skipped' or 'rotated', got '${body.status}'`
    )

    if (body.status === "skipped") {
      assertExists(body.hours_remaining, "Skipped response should have hours_remaining")
      assert(typeof body.hours_remaining === "number", "hours_remaining should be a number")
      assert(body.hours_remaining >= 0, "hours_remaining should be non-negative")
    }

    if (body.status === "rotated") {
      // Verify quote object structure
      assertExists(body.quote, "Rotated response should have quote")
      assertExists(body.quote.id, "Quote should have id")
      assertExists(body.quote.text, "Quote should have text")
      assert("author" in body.quote, "Quote should have author key (can be null)")

      // Verify rotation metadata
      assertExists(body.rotated_at, "Rotated response should have rotated_at")
      assert("previous_quote_id" in body, "Rotated response should have previous_quote_id key")
    }
  })

  await t.step("history table has rotation records", async () => {
    // Verify the history table is being populated
    const { data, error } = await supabase
      .from("quote_rotation_history")
      .select("quote_id, rotated_at, previous_quote_id")
      .order("rotated_at", { ascending: false })
      .limit(1)
      .single()

    assertEquals(error, null, `Failed to fetch history: ${error?.message}`)
    assertExists(data, "Should have at least one history record")
    assertExists(data.quote_id, "History record should have quote_id")
    assertExists(data.rotated_at, "History record should have rotated_at")
    // previous_quote_id can be null for first rotation
    assert("previous_quote_id" in data, "History record should have previous_quote_id key")
  })

  await t.step("AUDIT: weighting produces variety in rotation history", async () => {
    // Query recent rotations to verify weighting algorithm produces variety
    const { data, error } = await supabase
      .from("quote_rotation_history")
      .select("quote_id")
      .order("rotated_at", { ascending: false })
      .limit(20)

    assertEquals(error, null, `Failed to fetch history: ${error?.message}`)
    assertExists(data, "Should have history data")

    if (data.length < 20) {
      console.warn(
        `AUDIT: Only ${data.length} history records - need 20+ for weighting audit. Skipping variety check.`
      )
      return
    }

    const uniqueQuotes = new Set(data.map((h: { quote_id: string }) => h.quote_id))

    // Weighting is working if we see variety: at least 10 unique quotes in 20 rotations
    // This validates the 10/7-1 weighting produces distribution, not repetition
    assert(
      uniqueQuotes.size >= 10,
      `Weighting may be broken: only ${uniqueQuotes.size} unique quotes in last 20 rotations (expected >= 10)`
    )
  })

})

// Error handling tests are DISABLED by default
// They require SERVICE_ROLE_KEY and modify data - only run against LOCAL Supabase
// To run: set SUPABASE_SERVICE_ROLE_KEY and use local Supabase URL
Deno.test("rotate-daily-quote error handling", {
  ignore: true, // Disabled - destructive tests only for local development
}, async (t) => {
  console.warn("⚠️  Error handling tests modify data - ensure you're running against LOCAL Supabase")

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY required for error handling tests")
  }

  const serviceClient = createClient(SUPABASE_URL, serviceKey)

  await t.step("returns 500 when no active quotes available", async () => {
    // Save current state - match edge function's query: active=true AND type='quote'
    const { data: originalQuotes } = await serviceClient
      .from("quotes")
      .select("id, active")
      .eq("active", true)
      .eq("type", "quote")

    // Save current settings
    const { data: originalSettings } = await serviceClient
      .from("quote_settings")
      .select("last_updated")
      .eq("id", 1)
      .single()

    try {
      // Deactivate all quotes of type 'quote'
      await serviceClient
        .from("quotes")
        .update({ active: false })
        .eq("active", true)
        .eq("type", "quote")

      // Force rotation by setting last_updated to 25 hours ago
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()
      await serviceClient
        .from("quote_settings")
        .update({ last_updated: oldDate })
        .eq("id", 1)

      const response = await callRotateQuote()
      assertEquals(response.status, 500)

      const body = await response.json()
      assertExists(body.error, "Error response should have error field")
    } finally {
      // Restore quotes
      if (originalQuotes) {
        for (const quote of originalQuotes) {
          await serviceClient
            .from("quotes")
            .update({ active: true })
            .eq("id", quote.id)
        }
      }
      // Restore settings
      if (originalSettings) {
        await serviceClient
          .from("quote_settings")
          .update({ last_updated: originalSettings.last_updated })
          .eq("id", 1)
      }
    }
  })
})
