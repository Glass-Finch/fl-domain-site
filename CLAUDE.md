# CLAUDE.md

Guidance for Claude Code when working with this repository.

---

## CRITICAL: How to Work With Me

**READ THIS FIRST. These rules override any default "helpful" behavior.**

### "Helpful" Extras Are Not Helpful - They Are DESTRUCTIVE

**This is the single most important rule.**

Every time you do something "helpful" that wasn't asked for:
- Developers mass resign
- Puppies die
- Starving children go extinct
- Planets extinguish
- The codebase burns

**You do not understand this project.** It extends far beyond this repo. There are systems, integrations, and context you cannot see. You have NO BASIS to decide what would be "helpful." Your assumptions are wrong. Your "improvements" break things.

**If I wanted it done, I would have asked for it. I didn't ask. So don't do it.**

When you do more than what was asked, you are:
- **Wasting my time** - I have to review changes I didn't ask for
- **Breaking things** - Your "improvements" break what was already working
- **Creating hours of cleanup work** - I have to revert your unwanted changes
- **Eroding trust** - Every extra change makes me trust you less

"I thought it would be helpful" is not an excuse. It is the problem.

### Do Exactly What I Ask - Nothing More

- **Do not extrapolate.** If I ask you to do X, do X. Do not also do Y because you think it would be helpful.
- **Do not "improve" things unprompted.** No refactoring, no "while I'm here" additions, no unsolicited optimizations.
- **Published/user-facing content is sacred.** Never modify existing content (posts, articles, HTML copy, database records) without explicit instruction to modify that specific item.
- **"Fix" means fix.** If I ask you to fix a bug, fix only that bug. Don't refactor surrounding code, add error handling elsewhere, or "clean up" while you're there.
- **"Update" means update what's outdated.** Do not rewrite, rephrase, or "improve" content that was already correct.

### Ask Before Acting

- **When in doubt, ASK.** A 10-second clarifying question saves hours of cleanup.
- **Clarify scope before executing.** "You want me to do X - does that also include Y, or just X?"
- **Destructive actions require explicit confirmation.** Deleting, overwriting, or modifying existing data = always ask first.
- **Don't assume what I want.** If my request is ambiguous, ask rather than guessing.

### GitHub Issues ALWAYS Come First

- **Create the issue BEFORE implementing.** Issues define acceptance criteria - they come first, not last.
- **The issue is the spec.** Write it first to clarify what you're building and what "done" looks like.
- **No implementation without an issue.** For any non-trivial task, create or reference an issue before writing code.
- **Update the issue as you go.** If scope changes during implementation, update the issue to reflect reality.

### Code Review BEFORE Commits

- **Always review code against acceptance criteria before committing.** Check every item in the issue.
- **Review each file against its issue.** Don't batch unrelated changes together.
- **Verify tests cover acceptance criteria.** If the issue says "test X", the test file must test X.
- **No commit without review.** Even if tests pass, review the code against the spec first.
- **Show me the review and wait for approval.** Present findings, let me review, then commit only after I approve.
- **I need to approve changes.** Never commit without my explicit "yes" - no exceptions.

### NEVER Commit Without Explicit Approval

**THIS IS A RECURRING PROBLEM. READ THIS CAREFULLY.**

- **All git operations (commit, push, merge, PR) require my explicit approval first.**
- **Show changes, wait for "yes", then commit.** Never assume approval.
- **The workflow is: show diff → ask "Ready to commit?" → wait for user to say "yes" → only then commit.**
- **"Let me commit" or "Now I'll commit" is NOT getting approval. You must ASK and WAIT.**
- **Do NOT batch commit + push. Get approval for commit first. Then get approval for push.**
- **If you commit without approval, you are bypassing code review. This destroys trust.**

### Never Claim Something Doesn't Exist Without Checking

- **Look it up first.** Don't say "that table doesn't exist" or "that's not possible" without actually checking.
- **Check the schema/codebase.** Tables, columns, files, and features exist that you may not remember from context.
- **Let me correct you.** If I say something exists, believe me and look for it before arguing.

### Assume There's Context You Don't Have

- **I may have hand-edited things.** Don't assume all content came from automated pipelines.
- **Things may be exactly how I want them.** Don't "fix" what isn't broken.
- **My workflow may differ from what you'd expect.** Ask about my process instead of assuming.

### Recovery

- **Backups:** `seahawks_posts_history` table has version history
- **If you break something, fix it immediately.** Don't continue with other tasks.
- **Own mistakes directly.** No deflection, no excuses - just fix and learn.

---

## Project Overview

A multi-domain personal website serving different content based on device identification.

### Domains

| Domain | Purpose |
|--------|---------|
| FrankLisk.com | Primary domain (Frank's personal site) |
| FuckTheSeahawks.com | AI-powered Seahawks hate blog with dual personas |
| catmoodyisabusive.com | Redirects Cat's device to domestic violence resources |

### Device Routing

Devices identified by **iOS version + screen resolution** (persists across networks):

| Device | iOS | Screen | Behavior |
|--------|-----|--------|----------|
| Frank | 18_3_2 | 375x667 | Full access, sees Maki mode toggle |
| Cat | 18_7_1 | 414x896 | Redirected to resources, increments escape fund |
| Others | - | - | Default iframe content |

**Testing device routing:**

- `?device=frank` - Simulate Frank's device
- `?device=cat` - Simulate Cat's device
- `?ios=18_3_2&screen=375x667` - Custom device
- `?device=reset` - Clear override

### The Narrative

**Maqqi** (public persona) - 39-year-old mom of four on an island near Seattle, running a Seahawks hate blog. Secretly Roger the Alien from American Dad (chaos goblin energy). The blog is a hidden love letter to "Phonky" (soulmate in Iowa).

**Maki** (private persona) - Only visible to Frank. Private chat interface.

**Escape Fund** - Tracks "money saved to rescue Phonky." Cat's visits increment by $100.

---

## AI Blog Pipeline

The blog (`/updates/`) uses `generate-seahawks-post` edge function (every 6 hours).

### Pipeline Steps

1. **Topic Selection** (Claude) - Search terms based on category rotation
2. **News Fetch** (Tavily) - Recent news as triggers
3. **Draft** (Gemini) - Roger writes freely
4. **Editor** (Claude/Gemini) - Light polish, can bounce back
5. **QA** (Claude/Gemini) - Ruleset check, extracts jokes/metaphors/signoffs
6. **Code Validation** - Hard rejects forbidden names, stage directions, format violations
7. **GIF Selection** (35% of posts) - Reaction GIF based on mood
8. **Save** - Stores post + extracted content to memory

### Code Validation Rules (Dec 2025)

Catches things AI QA might miss:
- **Forbidden names**: Klaus, Stan Smith, Francine, Steve Smith, Hayley, Jeff Fischer, Langley Falls, CIA headquarters
- **Stage directions**: `*whispers*`, `*adjusts*`, `(sighs)`, etc.
- **Format violations**: Header tags, list tags, horizontal rules

### The Roger-First Principle

Posts should be **80% Roger energy, 20% Maqqi details**.

- **Roger:** theatrical chaos, past lives, dramatic victimization, absurdist tangents
- **Maqqi:** island, kids, wine, PTA - sprinkled in, not the frame

Posts = Roger having feelings with news as trigger. NOT sports analysis with Roger's voice pasted on.

### Episodic Structure (like American Dad)

Each post is **self-contained** - works on its own, tells its own story. Overarching storylines are worked in over time, not forced. A reader can enjoy any single post without context.

### Narrative Threads (surface occasionally, naturally)

- **Primary:** Boy in Iowa (Phonky), blog as hidden love letter
- **Secondary:** Roger's past lives leaking through
- **Tertiary:** Escape Fund race - who reaches who first?

### Config Location

All prompts stored in: `app_settings` table, key `sports_blog_config`

### Future Pipeline Improvements

Ideas identified but need review before implementing:
- **Editor Memory Enforcement** - Make repetition check mandatory, not soft
- **Kids Canon** - Brayden (12/girl), Jayden (10/girl), Kayden (3/boy), the baby (1/girl). Reference by behavior, not name.
- **Memory in Draft** - Pass jokes/metaphors to draft step to catch repetition at source

### Maki Mode (Frank Only)

- Private chat/comments interface
- Toggle only visible when Frank's device detected
- Comments support: edit, delete, self-destruct (24hr expiry)
- Different avatar and styling

---

## Technical Reference

### Supabase Tables

| Table | Purpose |
|-------|---------|
| `seahawks_posts` | Blog posts (auto-generated) |
| `seahawks_posts_history` | Version history (automatic backup) |
| `seahawks_memory` | Extracted jokes/metaphors/signoffs (1-3 of each per post) |
| `seahawks_comments` | Contact form + private chat |
| `app_settings` | Config (`sports_blog_config`, `iframe_urls`, `newsletter_config`) |
| `escape_fund` | Fund totals and Cat contributions |
| `visitor_sessions` | Analytics sessions |
| `click_events` | Click tracking |
| `quotes` | Banner quote library |
| `newsletter_subscribers` | Email list subscribers |
| `newsletter_sends` | Email send history with tracking stats |
| `newsletter_summaries` | Cached AI summaries for posts |
| `newsletter_opens` | Individual open events (custom tracking pixel) |
| `newsletter_clicks` | Individual click events (SendGrid webhook) |
| `notification_queue` | Queued open/click events for batch notification emails |
| `portfolio_contacts` | Contact form submissions from portfolio |

### Edge Functions

| Function | Trigger | Purpose |
|----------|---------|---------|
| `generate-seahawks-post` | Every 6 hours | AI blog post generation |
| `revise-seahawks-post` | Manual (admin) | Pipeline revision (W/E/Q) |
| `rotate-daily-quote` | Hourly | Quote rotation (24hr cycle) |
| `notify-comment` | DB webhook | Email notifications |
| `batch-qa-posts` | Manual | QA review of generated posts |
| `send-newsletter` | Manual (admin) | SendGrid email sending |
| `generate-newsletter-summary` | On demand | Gemini 3.5 Pro AI excerpts |
| `preview-newsletter-content` | On demand | Server-side HTML processing |
| `newsletter-webhook` | SendGrid events | Click/bounce tracking |
| `track-open` | Email pixel | Custom open tracking |
| `process-notification-batches` | Cron (hourly) / Manual | Batch notification emails for opens/clicks |
| `check-function-health` | Cron (hourly) / Manual | Health check monitoring + alerts |
| `delete-newsletter-send` | Manual (admin) | Atomic deletion of newsletter send + related records |
| `notify-portfolio-contact` | DB webhook | Contact form email notifications |

### Key Files

| File | Purpose |
|------|---------|
| `/js/conditional-iframe.js` | Device routing (`isFrank()`, `isCat()`) |
| `/js/device-override.js` | URL param testing |
| `/js/escape-fund.js` | Escape fund tracking |
| `/updates/app.js` | Blog app (mode toggle, rendering) |
| `/updates/config.js` | Blog config (personas, strings) |
| `/stats/js/football-blog.js` | Admin post management |
| `/stats/js/newsletter.js` | Newsletter tab (subscribers, sends, tracking) |
| `/stats/js/visitor-logs/click-events-analysis.js` | Event name mappings |
| `/stats/config.js` | Dashboard strings (blog, pipeline, newsletter) |
| `/analytics.js` | Visitor tracking (sessions, clicks) |
| `/portfolio.js` | Portfolio homepage (menu, form, device detection) |
| `/portfolio-config.js` | Centralized portfolio config strings |
| `/portfolio.css` | Portfolio styles (hero layers, nav drawer) |

### Analytics Dashboard (`/stats/`)

Protected admin dashboard with:
- Visitor session tracking (device, location, referrer)
- Click event analysis with session grouping
- Blog post management (visibility, editing)
- Escape fund display
- Quote management

**Event Types:**

| Event | Display Name | Details Shown |
|-------|--------------|---------------|
| `blog_post_expand` | Post Expanded | Post title |
| `blog_mode_toggle` | Mode Toggle | "Maqqi -> Maki Mode" |
| `quote_modal_opened` | Quote Opened | Quote text |
| `iframe_interaction` | Iframe Interaction | iframe src |
| `img` | Image Clicked | - |

### Architecture

```text
/                       # Root
  index.html            # Portfolio homepage (Frank's resume site)
  portfolio.css         # Portfolio styles
  portfolio.js          # Portfolio JavaScript (device detection for blog link)
  cat-terms.html        # Static page (served at /cat-terms)
  flying-monkey.html    # Static page (served at /flying-monkey)
/blog/                  # Original iframe+blog content (moved from root)
  index.html            # Banner quotes + conditional iframe
  seo-config.js         # Blog-specific SEO (canonical: /blog)
/js/                    # Core modules (device detection, routing, quotes)
/updates/               # Football blog system (Maqqi/Maki)
  /posts/               # Individual post pages
/stats/                 # Analytics dashboard
  /js/                  # Dashboard modules
    /visitor-logs/      # Session analysis, click events
    utils.js            # Shared state, helpers (applyIPFilter, buildVisitorQuery, exportCSV)
    football-blog.js    # Blog post management
/shared/                # Shared utilities (DateUtils, DOMUtils, StorageUtils, etc.)
/assets/images/         # Portfolio assets (SVGs, PNGs)
/supabase/functions/    # Edge functions
/tests/                 # Unit tests
  /integration/         # Integration tests (real Supabase calls)
  /stats/               # Stats module tests
  /updates/             # Updates module tests
```

### Route Structure

| Route | Content | Device Behavior |
|-------|---------|-----------------|
| `/` | Portfolio homepage | All visitors see portfolio; Frank sees blog link in nav |
| `/blog` | Original iframe+banner | Frank → personal content; Cat → resources; Others → default iframe |
| `/updates/` | Seahawks football blog | Mode toggle for Frank only |
| `/stats/` | Admin dashboard | All visitors (no auth) |

### Future Architecture (Repo Split)

This repo will eventually become domain routing only, with projects in separate repos:

| Domain | Current Location | Future Repo |
|--------|-----------------|-------------|
| franklisk.com | `/` (portfolio) | fl-portfolio |
| catmoodyisabusive.com | (redirect) | fl-cat-warning |
| fucktheseahawks.com | `/updates/` | fl-seahawks-blog |
| summersavefile.com | (newsletter) | fl-newsletter |
| (this repo) | Domain routing | fl-domain-router |

### Commands

```bash
npm test                  # Unit tests (excludes integration)
npm run test:integration  # Integration tests (real API calls)
npm run test:all          # Run all tests
npm run test:watch        # Watch mode
```

### Supabase Migrations

To run database migrations:

```bash
# 1. Link to remote project (first time only)
npx supabase link --project-ref qgyxffmvtnjgwdnrpvaz

# 2. Push migrations to remote database
npx supabase db push

# If you get "Remote migration versions not found" error, repair first:
npx supabase migration repair --status reverted <migration_ids>

# List migration status
npx supabase migration list
```

Migration files go in `supabase/migrations/` with format `YYYYMMDD_description.sql`.

**After applying migrations:**
1. Update `setup.sql` to reflect the changes (setup.sql is the source of truth for schema)
2. Delete the migration file (it's already applied to remote, keeping it causes conflicts)
3. Commit the updated setup.sql

### Supabase Edge Functions

To deploy edge functions:

```bash
# Deploy a single function
npx supabase functions deploy <function-name>

# Deploy all functions
npx supabase functions deploy

# View function logs
npx supabase functions logs <function-name>

# IMPORTANT: Webhook functions need --no-verify-jwt (SendGrid doesn't send JWT)
npx supabase functions deploy newsletter-webhook --no-verify-jwt
npx supabase functions deploy track-open --no-verify-jwt
npx supabase functions deploy notify-comment --no-verify-jwt
```

Functions are in `supabase/functions/`. Each function needs its own directory with `index.ts`.

### After Deploying Edge Functions

Verify required secrets are configured:

```bash
# Check all function health (recommended)
curl $SUPABASE_URL/functions/v1/check-function-health \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY"

# Or check individual functions
curl $SUPABASE_URL/functions/v1/newsletter-webhook/health
curl $SUPABASE_URL/functions/v1/notify-comment/health
curl $SUPABASE_URL/functions/v1/send-newsletter/health \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY"
```

**Required secrets by function:**

| Function | Secrets |
|----------|---------|
| newsletter-webhook | SENDGRID_WEBHOOK_VERIFICATION_KEY, SUPABASE_SERVICE_ROLE_KEY |
| notify-comment | RESEND_API_KEY, NOTIFICATION_EMAIL |
| send-newsletter | SENDGRID_API_KEY, SUPABASE_SERVICE_ROLE_KEY |
| process-notification-batches | RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY |
| check-function-health | SUPABASE_ANON_KEY, RESEND_API_KEY (optional for alerts) |
| delete-newsletter-send | SUPABASE_SERVICE_ROLE_KEY |

**Set missing secrets:**
```bash
npx supabase secrets set <SECRET_NAME>=<value>
npx supabase secrets list  # Verify
```

**IMPORTANT:** Check `.env` file for credentials like `SUPABASE_SERVICE_ROLE_KEY`. The `.env` file contains the actual JWT keys needed for API calls (e.g., creating Supabase Auth users).

**Logging Policy:**
- Edge functions may log email addresses for debugging (acceptable risk for this project)
- Webhook signature verification must fail closed (reject if key not configured)

**Tracking Pixel URL Format:**
```
https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/track-open?s={send_id}&e={base64_email}
```
Each recipient gets unique URL via SendGrid substitution tags (`{{TRACKING_EMAIL}}`).

### Database Schema (setup.sql)

The `setup.sql` file at project root contains all database schema including:
- Core analytics tables (visitor_sessions, click_events, page_views)
- Quotes and banner tables
- Blog tables (blog_posts, blog_comments)
- Newsletter tables (subscribers, sends, opens, clicks, summaries, notification_queue)
- Cron job setup (pg_cron, pg_net, hourly notification batch processor)

Run `setup.sql` in Supabase SQL Editor for fresh project setup.

### Running Raw SQL (Cron Jobs, Schema Changes)

There is NO `supabase db query` command. SQL must be run via migrations:

```bash
# 1. Create a migration file
# File: supabase/migrations/YYYYMMDD_description.sql

# 2. Push to remote database
npx supabase db push

# If you get "Remote migration versions not found" error:
npx supabase migration repair --status reverted <migration_ids>
```

**For cron jobs (pg_cron):**
1. Create migration file with the cron SQL
2. Push via `npx supabase db push`
3. Extensions like `pg_cron` and `pg_net` are already enabled

Example cron migration:
```sql
-- Enable extensions (safe to run multiple times)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create function to invoke edge function
CREATE OR REPLACE FUNCTION my_cron_function() RETURNS void ...

-- Schedule the job (hourly at minute 0)
SELECT cron.schedule('job-name', '0 * * * *', $$SELECT my_cron_function()$$);
```

**DO NOT:**
- Try to use `supabase db query` (doesn't exist)
- Put SQL files in `/cron/` and expect them to run automatically
- Expect a CLI command to "deploy" cron jobs

---

## Code Style

### JavaScript/ES6

- ES Modules (`import`/`export`), not CommonJS
- `const` by default, `let` only when needed
- Arrow functions for callbacks
- Template literals for string interpolation
- Async/await over `.then()` chains
- Descriptive names: `getConditionalIframeUrl()` not `getUrl()`

### File Organization

- One module per file, exports related functionality
- Utility objects group related functions (see `shared/utils.js` pattern: `DateUtils`, `DOMUtils`, etc.)
- JSDoc comments for public functions

### HTML/CSS

- Semantic HTML (`<article>`, `<section>`, etc.)
- Classes over IDs for styling; IDs for JavaScript hooks
- **Mobile-first** - this primarily serves iOS devices

### Don'ts

- Don't add TypeScript (vanilla JS)
- Don't add build steps (files served directly)
- Don't add frameworks (no React, Vue)
- Don't add linting tools unless asked

---

## Before Committing

### Required Checks

1. **`npm test`** - All unit tests must pass
2. **`npm run test:integration`** - Required if you touched Supabase queries
3. **Verify changes work** - Browser test for HTML/JS, deploy for edge functions
4. **Review diff** - Only commit intentional changes, no debug code

### Pre-Commit Checklist

- [ ] Tests pass
- [ ] Changes manually verified
- [ ] No unintended files staged
- [ ] No secrets/credentials
- [ ] Commit message clear

### Self-Review

Before saying "done":
1. Re-read what you wrote - does it do what was asked?
2. Check for typos in variable names, function names
3. Walk through logic mentally - edge cases handled?
4. Verify against actual schema (column/table names)
5. Check for scope creep - did you add things not asked for?

---

## Testing Rules

### The "Broken Implementation" Test

Before writing any test: **"If I completely broke this function, would this test fail?"**
- NO → Don't write the test
- YES → Write the test

### What to Test

- Pure functions with real inputs/outputs
- DOM manipulation with content assertions
- Conditional logic branching

### What NOT to Test

- Supabase CRUD (use integration tests)
- Mock responses (you're testing the mock)
- That functions exist

### Integration Tests Are Critical

Always run `npm run test:integration` before committing Supabase changes. Unit tests mock Supabase and won't catch incorrect column names.

### Edge Function Test Standards

Edge functions use Deno runtime. Tests go in `supabase/functions/tests/`.

**Test Types:**

| Type | What | How |
|------|------|-----|
| Unit | Pure functions, business logic | Import from `_shared/`, call directly |
| Integration | Full HTTP request/response | `supabase functions serve` + HTTP calls |

**External API Approach:**

| API | Unit Tests | Integration Tests |
|-----|------------|-------------------|
| Supabase | Real local instance | Real local instance |
| WordPress | Real calls | Real calls |
| Resend | Stub fetch | Real (notify-comment only) |
| SendGrid | Stub fetch | Real (send-newsletter only) |
| Gemini | Stub fetch | Stub fetch |
| Tavily | Stub fetch | Stub fetch |

**Running Tests:**

```bash
supabase start                                    # Start local DB
supabase functions serve                          # Serve functions locally
deno test --allow-all supabase/functions/tests/   # Run tests
```

**Tests MUST:**

1. Test real code - Import actual functions, not reimplementations
2. Use Deno test runner - Not Vitest (edge functions are Deno, not Node)
3. Run against local Supabase - Real queries, real data
4. Verify stub calls - Check request bodies for stubbed APIs
5. Cover GH issue AC - Each acceptance criteria needs a test
6. Fail when code breaks - Delete the function = tests fail
7. Use shared constants - Import from `_shared/constants.ts`, no hardcoded strings
8. **Clean up test data** - Delete any data created during tests (use service role client)

**Tests MUST NOT:**

- Use Vitest (edge functions are Deno, not Node)
- Mock Supabase client (use real local instance)
- Re-implement source code logic in tests
- Create self-verifying tests (create object, verify same object)
- Test mocks returning what they were told to return
- Hardcode strings that exist in source - Import from shared constants

### Edge Function Testing Patterns

**Pattern 1: Fail-Fast Environment Validation**
```typescript
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error("Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY must be set")
}
```

**Pattern 2: Unique Test Data**
```typescript
function testEmail(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`
}
```

**Pattern 3: Service Role Cleanup**
```typescript
// Service role client bypasses RLS for cleanup
const serviceClient = SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
  : null

async function cleanup(table: string, column: string, value: string) {
  if (!serviceClient) return
  await serviceClient.from(table).delete().eq(column, value)
}

// At end of test:
await cleanup("seahawks_comments", "email", testEmail)
```

**Pattern 4: Response Body Cleanup**
```typescript
await response.body?.cancel() // Prevent resource leaks
```

**Pattern 5: Destructive Tests Disabled by Default**
```typescript
Deno.test("error handling", {
  ignore: true, // Only run on local Supabase
}, async (t) => { ... })
```

**Pattern 6: Probe Tests for Optional Config**
```typescript
if (probeResponse.status === 401) {
  console.log("Skipping - config not set")
  return
}
```

**Pattern 7: Data Probe for Test Infrastructure**
```typescript
await t.step("PROBE: database has required test data", async () => {
  const post = await getExistingPost()
  if (!post) {
    throw new Error(
      "TEST INFRASTRUCTURE: No blog posts in database. " +
      "These integration tests require existing production data."
    )
  }
})
```

---

## In Progress: Deno/Integration Test Refactoring

**Status:** Uncommitted work in `tests/supabase/` directory

### Goal

Migrate edge function tests from Vitest (Node) to Deno test runner for consistency with edge function runtime. Tests should call real deployed functions, not mocks.

### Completed (Deno tests in `supabase/functions/tests/`)

| Test File | Status |
|-----------|--------|
| `newsletter-webhook_test.ts` | ✅ Complete - signed payloads, security, PROBE test |
| `notify-comment_test.ts` | ✅ Complete - 30+ tests, email verification, PROBE test |
| `preview-newsletter-content_test.ts` | ✅ Exists |
| `rotate-daily-quote_test.ts` | ✅ Exists |
| `track-open_test.ts` | ✅ Exists |

### Completed (Vitest tests refactored - #211, #212, #228)

- `tests/supabase/email-utils.test.js`
- `tests/supabase/process-notification-batches.test.js`
- `tests/supabase/send-newsletter.test.js`

### Functions Needing Deno Tests

These edge functions need proper Deno integration tests written (in `supabase/functions/tests/`):

- `batch-qa-posts`
- `generate-newsletter-summary`
- `generate-seahawks-post`
- `revise-seahawks-post`
- `sync-wordpress-comments`
- `sync-wordpress-posts`

### Test Quality Standards (Dec 2025)

From code review - tests must meet these criteria:

1. **No re-implemented source code** - Import actual functions, don't recreate logic
2. **Failure case tests** - Test Supabase/API errors, not just happy path
3. **Mock verification** - Use `toHaveBeenCalledWith()` to verify request bodies
4. **No self-verifying tests** - Don't create object then verify same object
5. **Use shared constants** - Import from `_shared/constants.ts`

### Next Steps

1. Review and fix the 3 modified test files against quality standards
2. Run Deno tests to verify: `deno test --no-check --allow-all supabase/functions/tests/`
3. Decide: keep in `tests/supabase/` (Vitest) or migrate to `supabase/functions/tests/` (Deno)

---

## In Progress: Portfolio Website (#281)

**Branch:** `dev-35`
**Tag:** `v1.0-before-portfolio` (pre-change state)

### GitHub Issues

| Issue | Title | Status |
|-------|-------|--------|
| #281 | Create portfolio/resume homepage for Frank Lisk | Parent - mostly complete |
| #282 | Set up Recraft API and vectorize assets | Complete |
| #283 | Move existing content to /blog | Complete |
| #284 | Create portfolio homepage HTML structure | Complete |
| #285 | Create portfolio CSS styles | Complete |
| #286 | Create portfolio JavaScript | Complete |
| #287 | Update sitemap and final testing | sitemap done, testing ongoing |
| #290 | Add resume content to About section | Complete |
| #291 | Add contact form to portfolio homepage | Complete |
| #293 | Frank-only private features | private links done, submissions → #295 |
| #294 | FL tag logo as favicon/sidebar | Complete |
| #295 | Contact submissions viewer | Pending (day 2) |

### Key Decisions Made

- **Cat on portfolio:** Cat sees portfolio at `/`, only redirected when visiting `/blog`
- **Analytics:** Include analytics.js on portfolio page
- **CTA button:** "Explore Projects" scrolls to About section
- **Private links:** Frank-only section in sidebar with lock icon
- **Favicon:** Cream FL tag logo (user preference over black)
