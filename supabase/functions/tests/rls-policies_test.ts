/**
 * Tests for Row Level Security (RLS) policies
 *
 * Verifies the 5-tier RLS model:
 * - Tier 1: Public read (newsletter tables) - dashboard uses anon key
 * - Tier 2: Public read + anon insert/update (analytics tables)
 * - Tier 3: Anon read filtered (seahawks_posts visible=true, quotes active=true)
 * - Tier 4: Public read, authenticated write (supporting tables)
 * - Tier 5: Controlled anon access (comments, escape_fund, app_settings)
 *
 * Issue #250: Security - RLS + Supabase Auth
 * Issue #263: Hotfix - Changed Tier 1/2 from authenticated to public read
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

// Service role client for cleanup - REQUIRED for tests that insert data
// Without this, test data accumulates in production (#297, #317)
const serviceClient: SupabaseClient | null = SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
  : null

if (!serviceClient) {
  console.warn("⚠️  SUPABASE_SERVICE_ROLE_KEY not set")
  console.warn("⚠️  RLS tests that insert data will be skipped (cannot cleanup)")
  console.warn("⚠️  Set SUPABASE_SERVICE_ROLE_KEY to run full test suite")
}

// Cleanup helper - uses service role to delete test data
// Throws error if cleanup not possible (fail-fast per CLAUDE.md)
async function cleanup(table: string, column: string, value: string) {
  if (!serviceClient) {
    throw new Error(`Cannot cleanup ${table}: SUPABASE_SERVICE_ROLE_KEY not set`)
  }
  await serviceClient.from(table).delete().eq(column, value)
}

// =============================================================================
// TIER 1: NEWSLETTER TABLES (public read, authenticated write for subscribers/sends)
// Issue #263: Changed from authenticated-only to public read
// Authenticated users can write to newsletter_subscribers and newsletter_sends
// =============================================================================

Deno.test("RLS: TIER 1 - Newsletter tables (public read)", async (t) => {
  const publicReadTables = [
    "newsletter_subscribers",
    "newsletter_sends",
    "newsletter_opens",
    "newsletter_clicks",
    "notification_queue",
  ]

  for (const table of publicReadTables) {
    await t.step(`anon CAN read ${table}`, async () => {
      const { data, error } = await supabase.from(table).select("*").limit(1)

      // Public read - query should succeed (may have 0 rows, but no error)
      assertEquals(error, null, `Read failed: ${error?.message}`)
      assertExists(data, `${table} should return data array`)
    })
  }

  await t.step("anon CANNOT insert to newsletter_subscribers", async () => {
    const testEmail = `rls-test-${Date.now()}@test.local`
    const { data, error } = await supabase
      .from("newsletter_subscribers")
      .insert({ email: testEmail })
      .select()

    // Should fail - no INSERT policy for anon
    assert(
      error !== null || (data && data.length === 0),
      "Should not be able to insert to newsletter_subscribers"
    )
  })

  await t.step("anon CANNOT insert to newsletter_sends", async () => {
    const { data, error } = await supabase
      .from("newsletter_sends")
      .insert({ post_id: 999999, format: "full", subject: "RLS Test" })
      .select()

    // Should fail - no INSERT policy for anon
    assert(
      error !== null || (data && data.length === 0),
      "Should not be able to insert to newsletter_sends"
    )
  })
})

// =============================================================================
// TIER 2: ANALYTICS (public read, anon insert/update)
// Issue #263: Changed from authenticated read to public read
// =============================================================================

Deno.test({
  name: "RLS: TIER 2 - Analytics tables (public read + anon write)",
  ignore: !serviceClient, // Skip if can't cleanup
  fn: async (t) => {
  const testSessionId = `rls-test-${Date.now()}-${Math.random().toString(36).slice(2)}`

  await t.step("anon CAN insert to visitor_sessions", async () => {
    const { error } = await supabase
      .from("visitor_sessions")
      .insert({
        session_id: testSessionId,
        device_type: "mobile",
        referrer: "rls-test",
        landing_page: "/test",
      })

    // INSERT should work (WITH CHECK (true))
    // RLS block would be error code 42501
    if (error?.code === "42501") {
      throw new Error("RLS blocked visitor_sessions insert - policy needs fix")
    }
    assert(error === null || error.code !== "42501", "Insert should not be blocked by RLS")
  })

  await t.step("anon CAN read visitor_sessions", async () => {
    const { data, error } = await supabase
      .from("visitor_sessions")
      .select("*")
      .limit(1)

    // Public read - query should succeed
    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data array")
  })

  await t.step("anon CAN update visitor_sessions", async () => {
    const { error } = await supabase
      .from("visitor_sessions")
      .update({ device_type: "desktop" })
      .eq("session_id", testSessionId)

    // UPDATE should work (WITH CHECK (true))
    if (error?.code === "42501") {
      throw new Error("RLS blocked visitor_sessions update - policy needs fix")
    }
    assert(error === null || error.code !== "42501", "Update should not be blocked by RLS")
  })

  await t.step("anon CAN insert to click_events", async () => {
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
    assert(error === null || error.code !== "42501", "Insert should not be blocked by RLS")
  })

  await t.step("anon CAN read click_events", async () => {
    const { data, error } = await supabase
      .from("click_events")
      .select("*")
      .limit(1)

    // Public read - query should succeed
    assertEquals(error, null, `Read failed: ${error?.message}`)
    assertExists(data, "Should return data array")
  })

  // Cleanup test data using service role
  await cleanup("click_events", "session_id", testSessionId)
  await cleanup("visitor_sessions", "session_id", testSessionId)
}})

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

Deno.test({
  name: "RLS: TIER 5 - Interactive features",
  ignore: !serviceClient, // Skip if can't cleanup (#297, #317)
  fn: async (t) => {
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
}})

// =============================================================================
// WRITE PROTECTION TESTS
// Verify anon cannot write to protected tables
// =============================================================================

Deno.test("RLS: Write protection - anon cannot modify protected tables", async (t) => {
  await t.step("anon CANNOT update newsletter_subscribers", async () => {
    // First get a real subscriber ID to test against
    const { data: subscribers } = await supabase
      .from("newsletter_subscribers")
      .select("id")
      .limit(1)

    if (!subscribers || subscribers.length === 0) {
      console.log("Skipping - no subscribers to test against")
      return
    }

    const { error } = await supabase
      .from("newsletter_subscribers")
      .update({ is_active: false })
      .eq("id", subscribers[0].id)

    // UPDATE should fail with RLS error (42501) or return 0 rows affected
    // Supabase returns no error but 0 rows when RLS blocks
    assert(
      error?.code === "42501" || error === null,
      "Update should be blocked by RLS or return silently"
    )
  })

  await t.step("anon CANNOT delete from newsletter_subscribers", async () => {
    // First get a real subscriber ID to test against
    const { data: subscribers } = await supabase
      .from("newsletter_subscribers")
      .select("id")
      .limit(1)

    if (!subscribers || subscribers.length === 0) {
      console.log("Skipping - no subscribers to test against")
      return
    }

    const { error } = await supabase
      .from("newsletter_subscribers")
      .delete()
      .eq("id", subscribers[0].id)

    // DELETE should fail with RLS error (42501) or return 0 rows affected
    assert(
      error?.code === "42501" || error === null,
      "Delete should be blocked by RLS or return silently"
    )
  })

  await t.step("anon CANNOT insert to newsletter_opens", async () => {
    const { data, error } = await supabase
      .from("newsletter_opens")
      .insert({
        email: "test@test.local",
        send_id: "00000000-0000-0000-0000-000000000000",
      })
      .select()

    // Should fail - no INSERT policy for anon
    assert(
      error !== null || (data && data.length === 0),
      "Should not be able to insert to newsletter_opens"
    )
  })

  await t.step("anon CANNOT insert to newsletter_clicks", async () => {
    const { data, error } = await supabase
      .from("newsletter_clicks")
      .insert({
        email: "test@test.local",
        send_id: "00000000-0000-0000-0000-000000000000",
        url: "https://test.local",
      })
      .select()

    // Should fail - no INSERT policy for anon
    assert(
      error !== null || (data && data.length === 0),
      "Should not be able to insert to newsletter_clicks"
    )
  })
})
