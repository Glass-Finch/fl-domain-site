/**
 * Tests for preview-newsletter-content edge function
 *
 * Returns processed HTML for newsletter preview. Uses existing blog posts
 * and newsletter summaries from the database.
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *
 * Run:
 *   deno test --no-check --allow-all supabase/functions/tests/preview-newsletter-content_test.ts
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

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/preview-newsletter-content`
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Call the preview-newsletter-content edge function
 */
async function callPreview(body: object): Promise<Response> {
  return await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
    },
    body: JSON.stringify(body)
  })
}

/**
 * Get an existing blog post to use for testing
 */
async function getExistingPost(): Promise<{ post_id: number; title: string; url: string } | null> {
  const { data } = await supabase
    .from("blog_posts")
    .select("post_id, title, url")
    .limit(1)
    .single()
  return data
}

/**
 * Get a post that has a cached summary
 */
async function getPostWithSummary(): Promise<{ post_id: number; title: string } | null> {
  const { data } = await supabase
    .from("newsletter_summaries")
    .select("post_id, blog_posts!inner(title)")
    .limit(1)
    .single()

  if (data) {
    return {
      post_id: data.post_id,
      title: (data.blog_posts as { title: string }).title
    }
  }
  return null
}

/**
 * Get a post that does NOT have a cached summary
 */
async function getPostWithoutSummary(): Promise<number | null> {
  // Get all post_ids that have summaries
  const { data: summaries } = await supabase
    .from("newsletter_summaries")
    .select("post_id")

  const summaryPostIds = summaries?.map(s => s.post_id) || []

  // Find a post without a summary
  let query = supabase
    .from("blog_posts")
    .select("post_id")
    .limit(1)

  if (summaryPostIds.length > 0) {
    // Use NOT IN to exclude posts with summaries
    query = query.not("post_id", "in", `(${summaryPostIds.join(",")})`)
  }

  const { data } = await query.single()
  return data?.post_id || null
}

// =============================================================================
// INTEGRATION TESTS
// =============================================================================

Deno.test("preview-newsletter-content", async (t) => {

  await t.step("CORS preflight returns 200 with headers", async () => {
    const response = await fetch(FUNCTION_URL, { method: "OPTIONS" })
    await response.body?.cancel()

    assertEquals(response.status, 200)
    assertExists(response.headers.get("access-control-allow-origin"))
    assertExists(response.headers.get("access-control-allow-headers"))
  })

  // =========================================================================
  // DATA PROBE - Fail fast if test infrastructure is broken
  // =========================================================================

  await t.step("PROBE: database has required test data", async () => {
    const post = await getExistingPost()
    if (!post) {
      throw new Error(
        "TEST INFRASTRUCTURE: No blog posts in database. " +
        "These integration tests require existing production data."
      )
    }
    // If we get here, subsequent tests can rely on data existing
  })

  // =========================================================================
  // INPUT VALIDATION
  // =========================================================================

  await t.step("returns error for missing post_id", async () => {
    const response = await callPreview({ format: "full" })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(body.error.includes("post_id"), "Error should mention post_id")
  })

  await t.step("returns error for missing format", async () => {
    const response = await callPreview({ post_id: 1 })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(body.error.includes("format"), "Error should mention format")
  })

  await t.step("returns error for invalid post_id (negative)", async () => {
    const response = await callPreview({ post_id: -1, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(body.error.includes("positive"), "Error should mention positive number")
  })

  await t.step("returns error for invalid post_id (zero)", async () => {
    const response = await callPreview({ post_id: 0, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    // Note: 0 is falsy in JS, so it's caught by "missing required fields" check first
    assert(
      body.error.includes("Missing") || body.error.includes("positive"),
      "Error should mention missing or positive number"
    )
  })

  await t.step("returns error for invalid format", async () => {
    const response = await callPreview({ post_id: 1, format: "invalid" })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(body.error.includes("format"), "Error should mention format")
  })

  // =========================================================================
  // POST NOT FOUND
  // =========================================================================

  await t.step("returns error for non-existent post", async () => {
    const response = await callPreview({ post_id: 999999999, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(body.error.includes("not found") || body.error.includes("Post"), "Error should mention post not found")
  })

  // =========================================================================
  // FULL FORMAT (SUCCESS)
  // =========================================================================

  await t.step("returns HTML for full format with valid post", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({ post_id: post.post_id, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 200)
    assertExists(body.processed_html, "Response should have processed_html")
    assert(body.processed_html.includes("<!DOCTYPE html") || body.processed_html.includes("<html"), "Should return HTML content")
  })

  await t.step("includes post title in response", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({ post_id: post.post_id, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 200)
    assertExists(body.title, "Response should have title")
    assertEquals(body.title, post.title, "Title should match post title")
  })

  await t.step("returns Content-Type application/json", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({ post_id: post.post_id, format: "full" })
    await response.json() // consume body

    assertEquals(response.headers.get("content-type"), "application/json")
  })

  // =========================================================================
  // SUMMARY FORMAT
  // =========================================================================

  await t.step("returns HTML for summary format with cached summary", async () => {
    const postWithSummary = await getPostWithSummary()
    if (!postWithSummary) {
      console.warn("SKIP: No posts with cached summaries in database")
      return
    }

    const response = await callPreview({ post_id: postWithSummary.post_id, format: "summary" })
    const body = await response.json()

    assertEquals(response.status, 200)
    assertExists(body.processed_html, "Response should have processed_html")
    assertExists(body.title, "Response should have title")
  })

  await t.step("returns error when no cached summary exists", async () => {
    const postIdWithoutSummary = await getPostWithoutSummary()
    if (!postIdWithoutSummary) {
      console.warn("SKIP: All posts have cached summaries")
      return
    }

    const response = await callPreview({ post_id: postIdWithoutSummary, format: "summary" })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(
      body.error.includes("summary") || body.error.includes("cached"),
      "Error should mention missing summary"
    )
  })

  // =========================================================================
  // OPTIONAL PARAMETERS
  // =========================================================================

  await t.step("accepts notification_tagline override", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({
      post_id: post.post_id,
      format: "full",
      notification_tagline: "Custom tagline for testing"
    })
    const body = await response.json()

    // Should succeed (we can't easily verify the tagline is used without parsing HTML)
    assertEquals(response.status, 200)
    assertExists(body.processed_html)
  })

  await t.step("accepts intro_text parameter", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({
      post_id: post.post_id,
      format: "full",
      intro_text: "This is a custom intro for the newsletter!"
    })
    const body = await response.json()

    assertEquals(response.status, 200)
    assertExists(body.processed_html)
    // Verify intro text is included in the HTML
    assert(
      body.processed_html.includes("custom intro"),
      "HTML should include intro_text content"
    )
  })

  // =========================================================================
  // HTML CONTENT VERIFICATION
  // =========================================================================

  await t.step("HTML includes UTM tracking parameters", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({ post_id: post.post_id, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 200)
    // UTM params should be present in links
    assert(
      body.processed_html.includes("utm_source") || body.processed_html.includes("utm_medium"),
      "HTML should include UTM tracking parameters"
    )
  })

  await t.step("HTML includes unsubscribe link", async () => {
    const post = await getExistingPost()
    if (!post) {
      console.warn("SKIP: No blog posts in database")
      return
    }

    const response = await callPreview({ post_id: post.post_id, format: "full" })
    const body = await response.json()

    assertEquals(response.status, 200)
    assert(
      body.processed_html.toLowerCase().includes("unsubscribe"),
      "HTML should include unsubscribe link"
    )
  })

})
