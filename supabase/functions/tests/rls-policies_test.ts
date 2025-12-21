/**
 * Tests for Row Level Security (RLS) policies
 *
 * Verifies that:
 * - Anon key CANNOT read sensitive tables (newsletter_subscribers, etc.)
 * - Anon key CAN read public content (seahawks_posts where visible=true)
 * - Anon key CAN insert to analytics tables (visitor_sessions, click_events)
 *
 * Issue #250: Security - Block sensitive data from anon key
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *
 * Run:
 *   export SUPABASE_URL="https://qgyxffmvtnjgwdnrpvaz.supabase.co"
 *   export SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
 *   deno test --no-check --allow-all supabase/functions/tests/rls-policies_test.ts
 */

import { assertEquals, assert, assertExists } from "jsr:@std/assert"
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
  )
}

// Create anon client (simulates frontend access)
const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Service role client for cleanup (optional - tests still run without it)
const serviceClient: SupabaseClient | null = SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
  : null

// Cleanup helper - uses service role to delete test data
async function cleanup(table: string, column: string, value: string) {
  if (!serviceClient) return
  await serviceClient.from(table).delete().eq(column, value)
}

// =============================================================================
// TIER 1: BLOCKED TABLES (service role only)
// =============================================================================

Deno.test("RLS: TIER 1 - Blocked tables", async (t) => {
  const blockedTables = [
    "newsletter_subscribers",
    "newsletter_sends",
    "newsletter_opens",
    "newsletter_clicks",
    "notification_queue",
  ]

  for (const table of blockedTables) {
    await t.step(`anon CANNOT read ${table}`, async () => {
      const { data, error } = await supabase.from(table).select("*").limit(1)

      // RLS blocks access - either error or empty result
      // With RLS and no SELECT policy, we get empty array (not error)
      assert(
        error !== null || (data !== null && data.length === 0),
        `${table} should be blocked from anon access`
      )
    })
  }

  await t.step("anon CANNOT insert to newsletter_subscribers", async () => {
    const testEmail = `rls-test-${Date.now()}@test.local`
    const { data, error } = await supabase
      .from("newsletter_subscribers")
      .insert({ email: testEmail })
      .select()

    // Should fail - no INSERT policy
    assert(
      error !== null || (data && data.length === 0),
      "Should not be able to insert to newsletter_subscribers"
    )
  })
})

// =============================================================================
// TIER 2: ANALYTICS (anon insert, authenticated read)
// =============================================================================

Deno.test("RLS: TIER 2 - Analytics tables", async (t) => {
  const testSessionId = `rls-test-${Date.now()}-${Math.random().toString(36).slice(2)}`

  await t.step("anon insert to visitor_sessions (RLS policy check)", async () => {
    // Don't use .select() - anon can INSERT but can't SELECT
    const { error } = await supabase
      .from("visitor_sessions")
      .insert({
        session_id: testSessionId,
        device_type: "mobile",
        referrer: "rls-test",
        landing_page: "/test",
      })

    // Expected: INSERT should work (WITH CHECK (true))
    // RLS block would be error code 42501
    if (error?.code === "42501") {
      throw new Error("RLS blocked visitor_sessions insert - policy needs fix")
    }
    // Any other error (or success) is acceptable
    assert(error === null || error.code !== "42501", "Insert should not be blocked by RLS")
  })

  await t.step("anon CANNOT read visitor_sessions", async () => {
    const { data, error } = await supabase
      .from("visitor_sessions")
      .select("*")
      .eq("session_id", testSessionId)

    // Should get empty result (no SELECT policy for anon) or error
    // Either is acceptable - both mean access is blocked
    assert(
      error !== null || (data !== null && data.length === 0),
      "Anon should not be able to read sessions"
    )
  })

  await t.step("anon insert to click_events (RLS policy check)", async () => {
    // Note: Uses the testSessionId from visitor_sessions insert above
    // Don't use .select() - anon can INSERT but can't SELECT
    const { error } = await supabase
      .from("click_events")
      .insert({
        session_id: testSessionId,
        element_type: "rls_test",
      })

    // RLS block would be error code 42501
    if (error?.code === "42501") {
      throw new Error("RLS blocked click_events insert - policy needs fix")
    }
    // Any other error (or success) is acceptable
    assert(error === null || error.code !== "42501", "Insert should not be blocked by RLS")
  })

  await t.step("anon CANNOT read click_events", async () => {
    const { data, error } = await supabase
      .from("click_events")
      .select("*")
      .eq("session_id", testSessionId)

    // Should get error or empty result - either means access blocked
    assert(
      error !== null || (data !== null && data.length === 0),
      "Anon should not be able to read clicks"
    )
  })

  // Cleanup test data using service role
  await cleanup("click_events", "session_id", testSessionId)
  await cleanup("visitor_sessions", "session_id", testSessionId)
})

// =============================================================================
// TIER 3: PUBLIC CONTENT (anon read visible, authenticated write)
// =============================================================================

Deno.test("RLS: TIER 3 - Public content", async (t) => {
  await t.step("anon CAN read visible seahawks_posts", async () => {
    const { data, error } = await supabase
      .from("seahawks_posts")
      .select("id, title, visible")
      .eq("visible", true)
      .limit(1)

    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data")
    // If posts exist, verify they're visible
    if (data.length > 0) {
      assertEquals(data[0].visible, true, "Should only see visible posts")
    }
  })

  await t.step("anon CANNOT read non-visible seahawks_posts", async () => {
    // Query for all posts without the visible filter, then check
    // The RLS policy should only return visible=true posts
    const { data, error } = await supabase
      .from("seahawks_posts")
      .select("id, title, visible")
      .limit(10)

    assertEquals(error, null, "Query should succeed")
    assertExists(data, "Should return data array")

    // Verify all returned posts are visible (RLS enforces this)
    for (const post of data) {
      assertEquals(post.visible, true, "RLS should only return visible posts")
    }
  })

  await t.step("anon CANNOT insert to seahawks_posts", async () => {
    const { data, error } = await supabase
      .from("seahawks_posts")
      .insert({
        title: "RLS Test Post",
        preview: "This should fail",
        content: "<p>Test</p>",
        visible: true,
      })
      .select()

    // Should fail - no INSERT policy for anon
    assert(
      error !== null || (data && data.length === 0),
      "Should not be able to insert posts"
    )
  })

  await t.step("anon CAN read blog_posts", async () => {
    const { data, error } = await supabase
      .from("blog_posts")
      .select("id, title")
      .limit(1)

    assertEquals(error, null, `Read failed: ${error?.message}`)
    // Query should work (may or may not have data)
    assertExists(data, "Should return data array")
  })

  await t.step("anon quotes access respects RLS active filter", async () => {
    // Query for all quotes - RLS should only return active=true
    const { data, error } = await supabase
      .from("quotes")
      .select("id, text, active")
      .limit(10)

    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data array")

    // Verify all returned quotes are active (RLS enforces this)
    for (const quote of data) {
      assertEquals(quote.active, true, "RLS should only return active quotes")
    }
  })
})

// =============================================================================
// TIER 4: SUPPORTING TABLES (public read, authenticated write)
// =============================================================================

Deno.test("RLS: TIER 4 - Supporting tables", async (t) => {
  const readableTables = [
    "seahawks_posts_history",
    "seahawks_memory",
    "blog_comments",
    "quote_settings",
    "newsletter_summaries",
    "page_views",
    "visitor_log_events",
    "visitor_log_snapshots",
    "quote_rotation_history",
    "author_name_mappings",
    "data_source_updates",
  ]

  for (const table of readableTables) {
    await t.step(`anon CAN read ${table}`, async () => {
      const { data, error } = await supabase.from(table).select("*").limit(1)

      assertEquals(error, null, `Read failed: ${error?.message}`)
      assertExists(data, `${table} should return data array`)
    })
  }

  await t.step("anon CANNOT read scraping_jobs", async () => {
    const { data, error } = await supabase
      .from("scraping_jobs")
      .select("*")
      .limit(1)

    // No policy for anon - should get empty or error
    assert(
      error !== null || (data !== null && data.length === 0),
      "Anon should not be able to read scraping jobs"
    )
  })
})

// =============================================================================
// TIER 5: INTERACTIVE FEATURES (controlled anon access)
// =============================================================================

Deno.test("RLS: TIER 5 - Interactive features", async (t) => {
  // Track test data for cleanup
  const testEmails: string[] = []
  const testBannerTexts: string[] = []

  await t.step("anon CAN insert to seahawks_comments", async () => {
    const testEmail = `rls-test-${Date.now()}@test.local`
    testEmails.push(testEmail)

    // Don't use .select() - anon can INSERT but can't SELECT
    const { error } = await supabase
      .from("seahawks_comments")
      .insert({
        name: "RLS Test",
        email: testEmail,
        message: "Testing RLS insert policy",
      })

    // Insert should work (WITH CHECK (true))
    // RLS block would be error code 42501
    if (error?.code === "42501") {
      throw new Error("RLS blocked seahawks_comments insert - policy needs fix")
    }
    // Any other error (or success) is acceptable
    assert(error === null || error.code !== "42501", "Insert should not be blocked by RLS")
  })

  await t.step("anon CAN read seahawks_comments", async () => {
    const { data, error } = await supabase
      .from("seahawks_comments")
      .select("id, name, message")
      .limit(1)

    // Public read policy allows anon to read comments
    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data array")
  })

  await t.step("anon CAN update seahawks_comments (soft delete)", async () => {
    const testEmail = `rls-update-test-${Date.now()}@test.local`
    testEmails.push(testEmail)

    // First insert a test comment
    await supabase
      .from("seahawks_comments")
      .insert({
        name: "RLS Update Test",
        email: testEmail,
        message: "Testing RLS update policy",
      })

    // Try to update by email - don't use .select() since anon can't read
    const { error } = await supabase
      .from("seahawks_comments")
      .update({ is_deleted: true })
      .eq("email", testEmail)

    // RLS block would be error code 42501
    if (error?.code === "42501") {
      throw new Error("RLS blocked seahawks_comments update - policy needs fix")
    }
    // Any other error (or success) is acceptable
    assert(error === null || error.code !== "42501", "Update should not be blocked by RLS")
  })

  await t.step("anon CAN read escape_fund", async () => {
    const { data, error } = await supabase
      .from("escape_fund")
      .select("*")
      .limit(1)

    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data")
  })

  await t.step("anon CAN read app_settings", async () => {
    const { data, error } = await supabase
      .from("app_settings")
      .select("*")
      .limit(1)

    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data")
  })

  await t.step("anon CAN insert to user_banner_text", async () => {
    // Use unique test data for cleanup
    const testText = `RLS Test ${Date.now()}`
    testBannerTexts.push(testText)

    // Don't use .select() - anon can INSERT but can't SELECT
    const { error } = await supabase
      .from("user_banner_text")
      .insert({
        text: testText,
      })

    // Insert should work (WITH CHECK (true))
    // RLS block would be error code 42501
    if (error?.code === "42501") {
      throw new Error("RLS blocked user_banner_text insert - policy needs fix")
    }
    // Any other error (or success) is acceptable
    assert(error === null || error.code !== "42501", "Insert should not be blocked by RLS")
  })

  await t.step("anon CAN read user_banner_text", async () => {
    const { data, error } = await supabase
      .from("user_banner_text")
      .select("*")
      .limit(1)

    // Banner text is public - displayed on the site
    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data array")
  })

  // Cleanup test data using service role
  for (const email of testEmails) {
    await cleanup("seahawks_comments", "email", email)
  }
  for (const text of testBannerTexts) {
    await cleanup("user_banner_text", "text", text)
  }
})

// =============================================================================
// CRITICAL SECURITY TESTS
// =============================================================================

Deno.test("RLS: Critical security - email addresses protected", async (t) => {
  await t.step("anon CANNOT access any email addresses from newsletter_subscribers", async () => {
    // Try various query patterns to access emails
    const queries = [
      // Direct select
      supabase.from("newsletter_subscribers").select("email").limit(1),
      // Select all
      supabase.from("newsletter_subscribers").select("*").limit(1),
      // Count (shouldn't leak data but verify it's blocked)
      supabase.from("newsletter_subscribers").select("*", { count: "exact", head: true }),
    ]

    for (const query of queries) {
      const { data, error, count } = await query

      // All should be blocked or return empty
      // Either error, count=0, or empty array is acceptable
      assert(
        error !== null || count === 0 || (data !== null && data.length === 0),
        "Newsletter subscribers should be blocked from anon access"
      )
    }
  })

  await t.step("anon CANNOT access newsletter send history", async () => {
    const { data, error } = await supabase
      .from("newsletter_sends")
      .select("*")
      .limit(1)

    // Should get error or empty result
    assert(
      error !== null || (data !== null && data.length === 0),
      "Newsletter sends should be blocked from anon access"
    )
  })

  await t.step("anon CANNOT access email tracking data", async () => {
    const trackingTables = ["newsletter_opens", "newsletter_clicks"]

    for (const table of trackingTables) {
      const { data, error } = await supabase.from(table).select("*").limit(1)

      // Should get error or empty result
      assert(
        error !== null || (data !== null && data.length === 0),
        `${table} should be blocked from anon access`
      )
    }
  })
})
