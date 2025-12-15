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

### NEVER Commit Without Explicit Approval

- **All git operations (commit, push, merge, PR) require my explicit approval first.**
- **Show changes, wait for "yes", then commit.** Never assume approval.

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
| `process-notification-batches` | Cron (15 min) / Manual | Batch notification emails for opens/clicks |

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
/                       # Root HTML pages
  cat-terms.html        # Static page (served at /cat-terms)
  flying-monkey.html    # Static page (served at /flying-monkey)
/js/                    # Core modules (device detection, routing, quotes)
/updates/               # Blog system (Maqqi/Maki)
  /posts/               # Individual post pages
/stats/                 # Analytics dashboard
  /js/                  # Dashboard modules
    /visitor-logs/      # Session analysis, click events
    utils.js            # Shared state, helpers (applyIPFilter, buildVisitorQuery, exportCSV)
    football-blog.js    # Blog post management
/shared/                # Shared utilities (DateUtils, DOMUtils, StorageUtils, etc.)
/supabase/functions/    # Edge functions
/tests/                 # Unit tests
  /integration/         # Integration tests (real Supabase calls)
  /stats/               # Stats module tests
  /updates/             # Updates module tests
```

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

### Supabase Edge Functions

To deploy edge functions:

```bash
# Deploy a single function
npx supabase functions deploy <function-name>

# Deploy all functions
npx supabase functions deploy

# View function logs
npx supabase functions logs <function-name>
```

Functions are in `supabase/functions/`. Each function needs its own directory with `index.ts`.

**Logging Policy:**
- Edge functions may log email addresses for debugging (acceptable risk for this project)
- Webhook signature verification must fail closed (reject if key not configured)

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

-- Schedule the job
SELECT cron.schedule('job-name', '*/15 * * * *', $$SELECT my_cron_function()$$);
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

---

## Open GitHub Issues

| # | Title | Status |
|---|-------|--------|
| 174 | Newsletter: HTML character codes not translated in subject | Bug |
| 178 | Newsletter: DRY violations (15 HTTP error handlers) | Code quality |
| 173 | Newsletter: Track individual email delivery status | Feature (deferred) |
| 118 | Auto-save for edit modal | Planned |
| 117 | Writer incorrectly portraying Phonky as Maqqi's son | Bug |
| 110 | Implement Roger-first principle across AI pipeline | Open |
| 104 | Refactor codebase to TypeScript | Future |

---

## Issue #106: Pipeline Controls

### User Stories

**Quick Revision**
- As admin, I want to click a pipeline button (W/E/Q) on any post to quickly rerun that step without feedback
- As admin, I want the modal to show which step I selected and the post title so I know what I'm revising
- As admin, I want to submit immediately without typing feedback for quick iterations

**Detailed Feedback**
- As admin, I want to provide specific feedback in a textarea before running a pipeline step
- As admin, I want my feedback passed to the AI so it knows exactly what to fix
- As admin, I want to see a summary of what the AI changed after each step completes

**Chaining Steps**
- As admin, I want optional checkboxes to chain additional steps (e.g., Writer → Editor → QA)
- As admin, I want chaining checkboxes unchecked by default so I don't accidentally run extra steps
- As admin, I want chaining hidden when I select QA (since QA is the final step)

**Background Processing**
- As admin, I want to close the modal while processing continues in the background
- As admin, I want a toast notification when background processing completes
- As admin, I want the toast to show the new version number so I know the update saved

**Cancellation**
- As admin, I want a Cancel button that stops the pipeline if I made a mistake
- As admin, I want Cancel to be separate from Close (Close = keep running, Cancel = stop everything)
- As admin, I want Cancel only visible during processing (not before submit)

**Error Handling**
- As admin, I want to see error details in the modal if a pipeline step fails
- As admin, I want a Retry button that re-runs with the same settings after an error
- As admin, I want retry to work even if I briefly closed the modal

**Safety**
- As admin, I want step progress visible so I know the pipeline is running
- As admin, I want clear visual feedback (spinners, checkmarks) for each step's status
- As admin, I want the UI to prevent double-submission while processing

### Requirements
- 3 buttons (Writer, Editor, QA) in both row AND expanded view
- Optional feedback textarea
- Chaining checkboxes (unchecked by default)
- Step status + brief AI summary during progress
- Toast notification if modal closed before completion
- Manual retry on errors

### Architecture
- **Backend:** New `revise-seahawks-post` edge function
- **UI:** Reuse existing modal/button patterns from stats dashboard

### Files to Modify
- `stats/index.html` - Pipeline modal HTML, toast container
- `stats/js/football-blog.js` - Buttons, modal logic, toast system
- `supabase/functions/revise-seahawks-post/index.ts` - NEW

### Edge Function API
```
POST /revise-seahawks-post
{
  "post_id": 67,
  "step": "writer",           // writer | editor | qa
  "feedback": "Make it more chaotic",
  "chain_steps": ["editor"]   // optional
}
```

### Implementation (Complete)

**Files Modified:**
- `stats/index.html` - Pipeline modal, toast container
- `stats/js/football-blog.js` - Pipeline buttons, modal logic, toast system
- `stats/config.js` - UI strings extracted to config
- `supabase/functions/revise-seahawks-post/index.ts` - NEW edge function
- `tests/stats/football-blog.test.js` - Pipeline and toast tests

**Key Functions:**
- `openPipelineModal(postId, step)` - Opens modal with step pre-selected
- `submitPipeline()` - Sends request with optional chaining
- `cancelPipeline()` - Aborts active request
- `showToast(message, type)` - Toast notification system
- `createPipelineButtonsHtml(postId, isMobile)` - DRY helper for buttons

---

## Issue #116: Version Management

### User Stories

**Version Display**
- As admin, I want to see a version badge in the post row so I can quickly identify post versions
- As admin, I want a version dropdown in the edit modal showing all historical versions with timestamps
- As admin, I want the dropdown disabled when a post has no history (only v1)
- As admin, I want duplicate/unchanged versions grayed out with "(Duplicate)" label so I can identify meaningful changes

**Version Comparison**
- As admin, I want to select an older version from the dropdown to compare it with current
- As admin, I want side-by-side diff panels showing old version (left) vs current (right)
- As admin, I want all three fields (title, preview, content) compared with changes highlighted
- As admin, I want deletions shown in red and additions shown in green

**Restore**
- As admin, I want a Restore button that appears when viewing an older version
- As admin, I want a confirmation dialog before restoring to prevent accidents
- As admin, I want restore to create a new version (not delete history) so I can always undo
- As admin, I want to stay in the modal after restore with the dropdown updated
- As admin, I want a toast confirmation after successful restore

### Implementation (Complete)

**Files Modified:**
- `stats/index.html` - jsdiff library, version dropdown, diff container
- `stats/js/football-blog.js` - Version history functions
- `stats/config.js` - UI strings for version management
- `tests/stats/football-blog.test.js` - Version management tests

**Key Functions:**
- `fetchVersionHistory(postId)` - Fetches and filters meaningful versions
- `populateVersionDropdown(history)` - Populates dropdown with versions
- `onVersionSelect(version)` - Handles dropdown selection
- `showVersionDiff(oldVersion)` - Generates side-by-side diff
- `clearVersionDiff()` - Clears diff display
- `restoreVersion()` - Restores post to selected version

---

## Issue #121: Email Newsletter

### Overview

Send WordPress blog posts to mailing list subscribers via SendGrid. Two formats: full HTML or AI-generated summary (Gemini 3.5 Pro).

### Sender Identity (SendGrid)

| Field | Value |
|-------|-------|
| From Name | Serenity Falloughs |
| From Email | restore@summersavefile.com |
| Reply To | vault@summersavefile.com |
| Address | Dept. of Quantum Collapse, 96404 Museum Dr. |
| City/State | Amnesia, Iowa 696969 |

### Key Features

- **Subscriber Management** - Manual input on Newsletter tab, no confirmation emails
- **Two Formats** - Toggle between Full HTML and AI Summary per send
- **AI Summaries** - Gemini 3.5 Pro extracts 500-750 word contiguous section, minimal edits
- **Scheduling** - Date/time picker for delayed sends
- **Tracking** - SendGrid open/click tracking, Resend notification on opens

### Database Tables

| Table | Purpose |
|-------|---------|
| `newsletter_subscribers` | email, name, is_active |
| `newsletter_sends` | post_id, format, subject, scheduled_for, sent_at, opens, clicks, recipient_count |
| `newsletter_summaries` | cached AI summaries (post_id, summary_html) |
| `newsletter_opens` | individual open events (email, send_id, sg_event_id) |
| `newsletter_clicks` | individual click events (email, send_id, url, sg_event_id) |

### Config Storage

`app_settings` key: `newsletter_config` - all sender details, AI prompt, word counts configurable in dashboard

### Implementation (Complete)

**Files Created:**
- `stats/js/newsletter.js` - Dashboard Newsletter tab module
- `supabase/functions/send-newsletter/` - SendGrid integration
- `supabase/functions/generate-newsletter-summary/` - Gemini 3.5 Pro excerpts
- `supabase/functions/preview-newsletter-content/` - Server-side HTML processing for email
- `supabase/functions/newsletter-webhook/` - SendGrid events + Resend notifications
- `tests/stats/newsletter.test.js` - Unit tests

**Key Functions (newsletter.js):**
- `init()` - Loads subscribers, posts, config, and history
- `addSubscriber()` / `removeSubscriber(id)` - Subscriber CRUD with validation
- `openNewsletterPreview(postId)` - Opens preview modal for a post
- `setPreviewFormat(format)` - Toggles Full HTML vs AI Summary
- `regenerateSummary()` - Force regenerates AI summary (with loading state)
- `sendNewsletter()` / `sendTestNewsletter()` - Bulk/test email sending
- `toggleNewsletterSettings()` - Shows/hides settings panel
- `saveNewsletterSetting(key)` - Persists config changes

**Edge Functions:**
- `send-newsletter` - Sends via SendGrid, validates schedule, stores send record
- `generate-newsletter-summary` - Gemini 3.5 Pro generates 500-750 word excerpt
- `preview-newsletter-content` - Processes WordPress HTML for email compatibility
- `newsletter-webhook` - Handles SendGrid events (opens, clicks, bounces, unsubscribes)

**UI Strings:**
All UI strings in `stats/config.js` under `strings.newsletter` (no hardcoded text)

---

## Issue #133: Custom Open Tracking Pixel

### Problem

SendGrid's open tracking is unreliable - events aren't reaching our webhook. Click tracking works fine.

### Solution

Implement our own tracking pixel for **opens only**. Keep SendGrid for clicks.

### Architecture

1. `send-newsletter` creates `newsletter_sends` record FIRST (status='pending')
2. Email HTML includes tracking pixel with `send_id` + encoded `email`
3. After SendGrid send, update status to 'sent'
4. When recipient opens email, their client loads tracking pixel
5. `track-open` function logs open + sends notification

### Tracking Pixel URL

```
https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/track-open?s={send_id}&e={base64_email}
```

Each recipient gets unique URL via SendGrid substitution tags (`{{TRACKING_EMAIL}}`).

### Files

| File | Action |
|------|--------|
| `supabase/functions/track-open/index.ts` | CREATE - Return 1x1 GIF, log open, notify |
| `supabase/functions/_shared/notification-utils.ts` | CREATE - Shared sendNotification() |
| `supabase/functions/_shared/email-utils.ts` | MODIFY - Add tracking pixel |
| `supabase/functions/send-newsletter/index.ts` | MODIFY - Create send record first |
| `supabase/functions/newsletter-webhook/index.ts` | MODIFY - Use shared notification utils |

### Limitations

- Gmail caches images (repeated opens not tracked)
- Apple Mail may pre-load (false positives)
- ~40-60% accuracy typical

