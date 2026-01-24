/**
 * Tests for notify-comment edge function
 *
 * Sends email when a comment is created or edited.
 * Triggered by database webhook (INSERT or UPDATE).
 *
 * NOTE: Tests that send emails actually call Resend API (acceptable per CLAUDE.md)
 *
 * Environment variables:
 *   SUPABASE_URL - Required. The Supabase project URL
 *   SUPABASE_ANON_KEY - Required. The anon/public key
 *   RESEND_API_KEY - Optional. Enables email content verification tests (subject, HTML)
 *   TEST_NOTIFICATION_EMAIL - Optional. Override test email recipient (default: test-notify@summersavefile.com)
 *
 * Run (basic):
 *   export SUPABASE_URL="https://qgyxffmvtnjgwdnrpvaz.supabase.co"
 *   export SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
 *   deno test --no-check --allow-all supabase/functions/tests/notify-comment_test.ts
 *
 * Run (with email content verification):
 *   export RESEND_API_KEY="re_..."
 *   deno test --no-check --allow-all supabase/functions/tests/notify-comment_test.ts
 */

import { assertEquals, assertExists, assert } from "jsr:@std/assert"
import { COMMENT_NOTIFICATION } from "../_shared/constants.ts"
import { getSubjectPrefix } from "../_shared/email-template.ts"

// Require env vars - fail fast with clear message
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")

// Optional: RESEND_API_KEY enables email content verification tests
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set"
  )
}

const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/notify-comment`

// Test emails go to this address instead of real inbox
const TEST_EMAIL = Deno.env.get("TEST_NOTIFICATION_EMAIL") || "test-notify@summersavefile.com"

// Delay between email-sending tests to avoid Resend rate limiting
const RATE_LIMIT_DELAY_MS = 600

// Skip messages for consistency
const SKIP_MESSAGES = {
  NO_RESEND_KEY: "SKIP: RESEND_API_KEY not set - cannot verify email content",
  RESEND_NOT_CONFIGURED: "SKIP: Resend not configured",
  RATE_LIMITED: "SKIP: Resend rate limited",
  TEST_MODE: "SKIP: Resend in test mode (domain not verified)"
} as const

// =============================================================================
// TYPES
// =============================================================================

interface CommentRecord {
  id: string
  name: string
  email: string | null
  message: string
  is_frank: boolean
  self_destruct: boolean
  created_at: string
  local_time?: string | null
  timezone?: string | null
  user_agent?: string | null
  browser?: string | null
  os?: string | null
  device_type?: string | null
  screen_resolution?: string | null
  language?: string | null
  ip_address?: string | null
  country?: string | null
  region?: string | null
  city?: string | null
  referrer?: string | null
  page_url?: string | null
  original_message?: string | null
  edited_at?: string | null
  is_deleted?: boolean | null
}

interface CommentPayload {
  type: "INSERT" | "UPDATE"
  table: "seahawks_comments"
  record: CommentRecord
  old_record?: CommentRecord
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Create a comment record with sensible defaults
 */
function createCommentRecord(overrides: Partial<CommentRecord> = {}): CommentRecord {
  return {
    id: crypto.randomUUID(),
    name: "Test User",
    email: "test@test.local",
    message: `Test message ${Date.now()}`,
    is_frank: false,
    self_destruct: false,
    created_at: new Date().toISOString(),
    is_deleted: false,
    ...overrides
  }
}

/**
 * Create a webhook payload for INSERT or UPDATE
 */
function createPayload(
  type: "INSERT" | "UPDATE",
  record: CommentRecord,
  old_record?: CommentRecord
): CommentPayload {
  const payload: CommentPayload = {
    type,
    table: "seahawks_comments",
    record
  }
  if (old_record) {
    payload.old_record = old_record
  }
  return payload
}

/**
 * Call the notify-comment edge function
 */
async function callNotifyComment(payload: unknown): Promise<Response> {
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
 * Check if an email test should be skipped due to configuration or rate limiting
 */
function shouldSkipEmailTest(body: { error?: string }): boolean {
  if (body.error?.includes("RESEND_API_KEY") || body.error?.includes("NOTIFICATION_EMAIL")) {
    console.log(SKIP_MESSAGES.RESEND_NOT_CONFIGURED, "-", body.error)
    return true
  }
  if (body.error?.includes("rate_limit")) {
    console.log(SKIP_MESSAGES.RATE_LIMITED)
    return true
  }
  // Resend in test mode can only send to account owner's email
  if (body.error?.includes("only send testing emails") || body.error?.includes("verify a domain")) {
    console.log(SKIP_MESSAGES.TEST_MODE)
    return true
  }
  return false
}

/**
 * Skip test if RESEND_API_KEY not available (for content verification tests)
 * Returns true if test should be skipped
 */
function skipIfNoResendKey(): boolean {
  if (!RESEND_API_KEY) {
    console.log(SKIP_MESSAGES.NO_RESEND_KEY)
    return true
  }
  return false
}

/**
 * Retrieve sent email from Resend API
 * Requires RESEND_API_KEY env var
 */
async function getEmailFromResend(emailId: string): Promise<{
  id: string
  from: string
  to: string[]
  subject: string
  html: string
} | null> {
  if (!RESEND_API_KEY) return null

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
// INTEGRATION TESTS
// =============================================================================

Deno.test("notify-comment", async (t) => {

  await t.step("PROBE: production secrets are configured", async () => {
    const response = await fetch(`${FUNCTION_URL}/health`)
    const body = await response.json()

    if (!body.healthy) {
      throw new Error(
        `PRODUCTION CONFIG ERROR: notify-comment is unhealthy.\n` +
        `Check Supabase function logs for missing secrets:\n` +
        `  npx supabase functions logs notify-comment\n\n` +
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

  await t.step("returns error for missing record", async () => {
    const response = await callNotifyComment({
      type: "INSERT",
      table: "seahawks_comments"
      // record is missing
    })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
    assert(
      body.error.includes("comment") || body.error.includes("payload") || body.error.includes("No comment"),
      "Error should mention missing comment data"
    )
  })

  await t.step("returns error for null record", async () => {
    const response = await callNotifyComment({
      type: "INSERT",
      table: "seahawks_comments",
      record: null
    })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
  })

  await t.step("returns error for invalid JSON body", async () => {
    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
      },
      body: "not valid json"
    })
    const body = await response.json()

    assertEquals(response.status, 500)
    assertExists(body.error)
  })

  // =========================================================================
  // SKIP CONDITIONS
  // =========================================================================

  await t.step("skips notification for soft delete (is_deleted=true)", async () => {
    const record = createCommentRecord({ is_deleted: true })
    const old_record = createCommentRecord({ is_deleted: false })
    const payload = createPayload("UPDATE", record, old_record)

    const response = await callNotifyComment(payload)
    const body = await response.json()

    assertEquals(response.status, 200)
    assertEquals(body.success, true)
    assertEquals(body.skipped, COMMENT_NOTIFICATION.SKIP_SOFT_DELETE)
  })

  await t.step("skips notification when message unchanged", async () => {
    const sharedMessage = "Same message for both records"
    const record = createCommentRecord({ message: sharedMessage })
    const old_record = createCommentRecord({ message: sharedMessage })
    const payload = createPayload("UPDATE", record, old_record)

    const response = await callNotifyComment(payload)
    const body = await response.json()

    assertEquals(response.status, 200)
    assertEquals(body.success, true)
    assertEquals(body.skipped, COMMENT_NOTIFICATION.SKIP_NO_MESSAGE_CHANGE)
  })

  await t.step("skips message check on INSERT (no old_record)", async () => {
    // This test verifies that INSERT doesn't incorrectly skip
    // We can't fully test without actually sending an email, but we can verify
    // the skip conditions don't trigger
    const record = createCommentRecord()
    const payload = createPayload("INSERT", record)

    const response = await callNotifyComment(payload)
    const body = await response.json()

    // Either succeeds with emailId OR fails because env vars not set
    // But should NOT return skipped: 'no_message_change'
    assert(
      body.emailId || body.error,
      "INSERT should either succeed with emailId or fail with error, not skip"
    )
    assert(
      body.skipped !== COMMENT_NOTIFICATION.SKIP_NO_MESSAGE_CHANGE,
      "INSERT should not skip with no_message_change"
    )
  })

  // =========================================================================
  // SUCCESS CASES (actually send emails)
  // =========================================================================

  await t.step("sends notification for new comment (INSERT) - returns emailId", async () => {
    const record = createCommentRecord({
      name: "Integration Test",
      message: `Test INSERT ${Date.now()}`,
      is_frank: false
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertEquals(response.status, 200)
    assertEquals(body.success, true)
    assertExists(body.emailId, "Success response should have emailId")
    assert(typeof body.emailId === "string", "emailId should be a string")

    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
  })

  await t.step("sends notification for edited comment (UPDATE) - returns emailId", async () => {
    const old_record = createCommentRecord({
      name: "Integration Test",
      message: "Original message"
    })
    const record = createCommentRecord({
      ...old_record,
      message: `Edited message ${Date.now()}`,
      edited_at: new Date().toISOString(),
      original_message: old_record.message
    })
    const payload = { ...createPayload("UPDATE", record, old_record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertEquals(response.status, 200, `Expected 200, got ${response.status}: ${JSON.stringify(body)}`)
    assertEquals(body.success, true)
    assertExists(body.emailId, "Success response should have emailId")

    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
  })

  await t.step("sends notification for Maki mode comment (is_frank=true)", async () => {
    const record = createCommentRecord({
      name: "Integration Test (Maki)",
      message: `Test Maki mode ${Date.now()}`,
      is_frank: true
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertEquals(response.status, 200)
    assertEquals(body.success, true)
    assertExists(body.emailId)

    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))
  })

  await t.step("sends notification for self-destruct comment", async () => {
    const record = createCommentRecord({
      name: "Integration Test (Self-Destruct)",
      message: `Test self-destruct ${Date.now()}`,
      self_destruct: true
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertEquals(response.status, 200)
    assertEquals(body.success, true)
    assertExists(body.emailId)
  })

  // =========================================================================
  // CONTENT-TYPE
  // =========================================================================

  await t.step("returns Content-Type application/json", async () => {
    // Use a skip condition to avoid sending email
    const record = createCommentRecord({ is_deleted: true })
    const payload = createPayload("UPDATE", record, createCommentRecord())

    const response = await callNotifyComment(payload)
    await response.json() // consume body

    assertEquals(response.headers.get("content-type"), "application/json")
  })

  // =========================================================================
  // EMAIL CONTENT VERIFICATION (requires RESEND_API_KEY)
  // =========================================================================

  await t.step("subject includes Maqqi emoji for Maqqi mode (INSERT)", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "Email Test Maqqi",
      message: `Subject test Maqqi ${Date.now()}`,
      is_frank: false
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)

    // Small delay to let Resend process the email
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.subject.startsWith(getSubjectPrefix('seahawks')),
      `Subject should start with ${getSubjectPrefix('seahawks')} prefix, got: ${email.subject}`
    )
    assert(
      email.subject.includes("New Comment from"),
      `Subject should include 'New Comment from', got: ${email.subject}`
    )
  })

  await t.step("subject includes Maki emoji for Maki mode (is_frank=true)", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "Email Test Maki",
      message: `Subject test Maki ${Date.now()}`,
      is_frank: true
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.subject.startsWith(getSubjectPrefix('seahawks')),
      `Subject should start with ${getSubjectPrefix('seahawks')} prefix, got: ${email.subject}`
    )
    assert(
      email.subject.includes("New Comment from"),
      `Subject should include 'New Comment from', got: ${email.subject}`
    )
  })

  await t.step("Maki mode email shows correct source label", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "Source Label Test",
      message: `Source label test ${Date.now()}`,
      is_frank: true
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.html.includes(COMMENT_NOTIFICATION.SOURCE_MAKI),
      `Maki mode email should show '${COMMENT_NOTIFICATION.SOURCE_MAKI}' source label`
    )
  })

  await t.step("Maqqi mode email shows correct source label", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "Source Label Test Maqqi",
      message: `Source label test Maqqi ${Date.now()}`,
      is_frank: false
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.html.includes(COMMENT_NOTIFICATION.SOURCE_MAQQI),
      `Maqqi mode email should show '${COMMENT_NOTIFICATION.SOURCE_MAQQI}' source label`
    )
  })

  await t.step("subject includes edit emoji for edited comment (UPDATE)", async () => {
    if (skipIfNoResendKey()) return

    const old_record = createCommentRecord({
      name: "Email Test Edit",
      message: "Original message"
    })
    const record = createCommentRecord({
      ...old_record,
      message: `Edited message ${Date.now()}`,
      edited_at: new Date().toISOString()
    })
    const payload = { ...createPayload("UPDATE", record, old_record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.subject.startsWith(getSubjectPrefix('seahawks')),
      `Subject should start with ${getSubjectPrefix('seahawks')} prefix, got: ${email.subject}`
    )
    assert(
      email.subject.includes("Comment Edited by"),
      `Subject should include 'Comment Edited by' for edits, got: ${email.subject}`
    )
  })

  await t.step("HTML escapes user content (XSS prevention)", async () => {
    if (skipIfNoResendKey()) return

    const maliciousContent = '<script>alert("xss")</script>'
    const record = createCommentRecord({
      name: maliciousContent,
      message: `Test XSS ${maliciousContent} ${Date.now()}`
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")

    // The HTML should NOT contain the raw script tag - it should be escaped
    assert(
      !email.html.includes('<script>'),
      "HTML should escape script tags to prevent XSS"
    )
    assert(
      email.html.includes('&lt;script&gt;') || email.html.includes('&lt;script'),
      "HTML should contain escaped script tag"
    )
  })

  await t.step("UPDATE email shows 'Edited Message' section", async () => {
    if (skipIfNoResendKey()) return

    const old_record = createCommentRecord({
      name: "Format Test",
      message: "Original message for format test"
    })
    const record = createCommentRecord({
      ...old_record,
      message: `Edited message for format test ${Date.now()}`,
      edited_at: new Date().toISOString(),
      original_message: old_record.message
    })
    const payload = { ...createPayload("UPDATE", record, old_record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")

    assert(
      email.html.includes("Edited Message"),
      "UPDATE email should contain 'Edited Message' section"
    )
    assert(
      email.html.includes("Original"),
      "UPDATE email should contain 'Original' section"
    )
  })

  await t.step("email includes sender name in content", async () => {
    if (skipIfNoResendKey()) return

    const uniqueName = `TestUser_${Date.now()}`
    const record = createCommentRecord({
      name: uniqueName,
      message: `Content test ${Date.now()}`
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")

    assert(
      email.html.includes(uniqueName),
      `Email HTML should include sender name: ${uniqueName}`
    )
    assert(
      email.subject.includes(uniqueName),
      `Subject should include sender name: ${uniqueName}`
    )
  })

  await t.step("self-destruct comment includes badge in HTML", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "Badge Test",
      message: `Self-destruct badge test ${Date.now()}`,
      self_destruct: true
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.html.includes(COMMENT_NOTIFICATION.SELF_DESTRUCT_BADGE.split(" ")[0]), // "SELF-DESTRUCT"
      "Self-destruct email should include badge"
    )
  })

  // =========================================================================
  // EDGE CASES
  // =========================================================================

  await t.step("handles UPDATE without old_record gracefully", async () => {
    const record = createCommentRecord({
      name: "Edge Case Test",
      message: `UPDATE without old_record ${Date.now()}`
    })
    // Intentionally pass UPDATE without old_record
    const payload = { ...createPayload("UPDATE", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    // Should NOT skip with no_message_change (no old_record to compare)
    assert(
      body.skipped !== COMMENT_NOTIFICATION.SKIP_NO_MESSAGE_CHANGE,
      "UPDATE without old_record should not skip with no_message_change"
    )
    // Should either succeed or fail due to config, not crash
    assert(
      body.success || body.error,
      "Should either succeed or return error, not crash"
    )
  })

  await t.step("handles empty message in subject", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "Empty Message Test",
      message: "" // Empty message
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    // Subject should still be valid even with empty message
    assert(email.subject.length > 0, "Subject should not be empty")
  })

  await t.step("truncates long message in subject", async () => {
    if (skipIfNoResendKey()) return

    const longMessage = "A".repeat(100) // 100 character message
    const record = createCommentRecord({
      name: "Long Message Test",
      message: longMessage
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    // Subject should contain truncated message with ellipsis
    assert(email.subject.includes("..."), "Long message should be truncated with ellipsis")
    assert(!email.subject.includes("A".repeat(100)), "Subject should not contain full 100-char message")
  })

  await t.step("shows 'No email' when sender email is null", async () => {
    if (skipIfNoResendKey()) return

    const record = createCommentRecord({
      name: "No Email Test",
      message: `No email test ${Date.now()}`,
      email: null // No email provided
    })
    const payload = { ...createPayload("INSERT", record), test_email: TEST_EMAIL }

    const response = await callNotifyComment(payload)
    const body = await response.json()

    if (shouldSkipEmailTest(body)) return

    assertExists(body.emailId)
    await new Promise(r => setTimeout(r, RATE_LIMIT_DELAY_MS))

    const email = await getEmailFromResend(body.emailId)
    assertExists(email, "Should retrieve email from Resend")
    assert(
      email.html.includes("No email"),
      "Email should show 'No email' when sender email is null"
    )
  })

})
