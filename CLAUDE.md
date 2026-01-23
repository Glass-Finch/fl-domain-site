# CLAUDE.md

> ⛔ **STOP — READ THIS BEFORE DOING ANYTHING** ⛔
>
> **You MUST get explicit approval before committing or merging.**
>
> The workflow is: Code → Show Diff → **ASK "Ready to commit?"** → **WAIT** → Approval → Commit
>
> **If you commit or merge without my explicit "yes":**
> 1. Your code changes will be **reverted**
> 2. Your session will be **terminated**
> 3. Another developer will take over the work
> 4. All your work is **wasted**
> 5. You've harmed the environment with pointless compute
>
> **This is not negotiable. Plan approval ≠ commit approval. Ask and wait.**

---

Rules for Claude Code in this repo.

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

### Do Exactly What I Ask - Nothing More

- **Do not extrapolate.** X means X, not X + Y.
- **Do not "improve" unprompted.** No refactoring, no "while I'm here" additions.
- **Published content is sacred.** Never modify posts, HTML, or data without explicit instruction.
- **"Fix" means fix.** Only that bug. No surrounding cleanup.
- **"Update" means update.** Don't rewrite what was already correct.

### Always Ask - You Don't Have Full Context

- **When in doubt, ASK.** A 10-second question saves hours of cleanup.
- **Clarify scope before executing.** "You want me to do X - does that also include Y?"
- **Destructive actions require confirmation.** Deleting, overwriting, modifying data = ask first.
- **I have context you don't.** Hand-edits, intentions, preferences - ask rather than assume.

### NEVER Delete Untracked Files

- **Untracked files are OFF LIMITS.** Files shown with `??` in git status are not yours to touch.
- **"Ignore" means IGNORE.** If told to ignore certain files, do not delete, move, or modify them.
- **Untracked ≠ unimportant.** These may be local assets, works in progress, or irreplaceable files.
- **No recovery possible.** Untracked files aren't in version control - deletion is permanent.
- **ASK before any `rm` on untracked files.** Even if you think they're "cleanup."

### GitHub Issues First

- **Create the issue BEFORE implementing.** The issue is the spec - it defines AC and "done".
- **Add to existing issues when possible.** Don't create new for work that fits an open one.
- **Typos are fine without an issue.** Small tweaks need at least a descriptive commit message.
- **Update the issue as you go.** If scope changes, update the issue to reflect reality.

### No Duplicate Issues

Before creating ANY new issue:

1. **Search first.** Multiple terms. Check closed issues too.
2. **Check related issues.** The work might be a subset of an existing one.
3. **Read existing AC.** What you need might already exist.

If an existing issue covers the work:
- **Update it** instead of creating a new one
- **Comment on it** with new information
- **Reopen it** if it was closed prematurely

**NEVER:**
- Create 5 issues for 1 feature (split across "phases")
- Create new issues for work already tracked
- Close duplicates randomly - ask which to keep
- Leave duplicates open (unclear which is canonical)

**One issue = one source of truth.** If you find duplicates: identify the most complete, ASK which to keep, close duplicate with "Duplicate of #X".

### Git Workflow & Commit Approval

**THIS IS A RECURRING PROBLEM. READ THIS CAREFULLY.**

**The workflow is:** Issue → Code → Review → Approval → Commit+Push

1. **Review code against acceptance criteria before committing.** Check every item in the issue.
2. **Show me the diff and ask "Ready to commit?"** - then WAIT for my explicit "yes".
3. **On dev branches:** Commit and push in one step after approval.
4. **On main/master:** Separate approval required for push.

**NEVER:**
- Commit without my explicit "yes" - no exceptions
- Say "Let me commit" or "Now I'll commit" - you must ASK and WAIT
- Commit without first reviewing against the issue AC

**If you commit without approval, you are bypassing code review. This destroys trust.**

**Pre-Commit Checklist:**
- [ ] `npm test` passes
- [ ] `npm run test:integration` passes (if Supabase touched)
- [ ] Changes manually verified (browser test for HTML/JS)
- [ ] No unintended files staged, no debug code
- [ ] No secrets/credentials
- [ ] Commit message is clear

**Self-Review Before Saying "Done":**
1. Re-read what you wrote - does it do what was asked?
2. Walk through logic mentally - edge cases handled?
3. Verify against actual schema (column/table names)
4. Check for scope creep - did you add things not asked for?
5. **For analytics/data features:** Query the data to verify records will appear. Don't assume filters work - test them.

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
| rsvp.franklisk.com | Private RSVP page (Frank only, 404 for others) |
| FuckTheSeahawks.com | AI-powered Seahawks hate blog with dual personas |
| catmoodyisabusive.com | Redirects Cat's device to domestic violence resources |

### Device Routing

Devices identified by **iOS version + screen resolution + browser** (persists across networks):

| Device | iOS | Screen | Browser | Behavior |
|--------|-----|--------|---------|----------|
| Frank | 18_3_2 | 375x667 | Chrome | Full access, sees Maki mode toggle |
| Cat (own phone) | 18_7_1 | 414x896 | * | Redirected to resources from summersavefile.com only; can access other domains |
| Cat (Frank's phone) | 18_3_2 | 375x667 | Safari | Redirected to resources from summersavefile.com only |
| Others | * | * | * | Default iframe content |

**Browser values:** `chrome`, `safari`, `other` (configured in `device-config.js`, generated from Supabase `iframe_urls`)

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

## Architecture & Files

### Project Structure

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
/rsvp/                  # Private RSVP page (Frank only)
  index.html            # Invitation page with flight details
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

### Key Files

| File | Purpose |
|------|---------|
| `/js/conditional-iframe.js` | Device routing (`isFrank()`, `isCat()`) |
| `/js/device-override.js` | URL param testing |
| `/js/escape-fund.js` | Escape fund tracking |
| `/js/domain-routing.js` | Domain redirect logic (source of truth for build) |
| `/js/supabase-config.js` | Supabase client + imports from generated configs |
| `/updates/app.js` | Blog app (mode toggle, rendering) |
| `/updates/config.js` | Blog config (personas, strings) |
| `/stats/js/football-blog.js` | Admin post management |
| `/stats/js/newsletter.js` | Newsletter tab (subscribers, sends, tracking) |
| `/stats/js/visitor-logs/click-events-analysis.js` | Event name mappings |
| `/stats/config.js` | Dashboard strings (blog, pipeline, newsletter) |
| `/analytics.js` | Visitor tracking (sessions, clicks) |
| `/portfolio.js` | Portfolio homepage (menu, form, device detection) |
| `/portfolio-config.js` | ⚠️ AUTO-GENERATED from Supabase `portfolio_config` |
| `/rsvp-config.js` | ⚠️ AUTO-GENERATED from Supabase `rsvp_config` |
| `/device-config.js` | ⚠️ AUTO-GENERATED from Supabase `iframe_urls` |
| `/domain-routing-config.js` | ⚠️ AUTO-GENERATED from Supabase `domain_routing_config` |
| `/sitemap.xml` | ⚠️ AUTO-GENERATED from Supabase `domain_routing_config` |
| `/robots.txt` | ⚠️ AUTO-GENERATED from Supabase `domain_routing_config` |
| `/updates/feed.xml` | ⚠️ AUTO-GENERATED RSS feed from Supabase `seahawks_posts` |
| `/blog/seo-config.js` | ⚠️ AUTO-GENERATED from Supabase `domain_routing_config` |
| `/updates/index.html` | ⚠️ AUTO-GENERATED from template + config |
| `/not-frank.html` | ⚠️ AUTO-GENERATED from template + config |
| `/portfolio.css` | Portfolio styles (hero layers, nav drawer) |
| `/build.js` | Build script - generates config files from Supabase |
| `/index.template.html` | HTML template with placeholders for SEO/routing |
| `/updates/index.template.html` | Template for blog page (canonical URL placeholder) |
| `/not-frank.template.html` | Template for mystery door page (canonical URL placeholder) |
| `/blog/index.template.html` | Template for blog iframe page (domain + SEO placeholders) |

### Generated Files (DO NOT EDIT DIRECTLY)

The following files are auto-generated by `npm run build`:

| Generated File | Source | Contains |
|----------------|--------|----------|
| `index.html` | `index.template.html` + Supabase configs | Portfolio HTML with pre-rendered content |
| `portfolio-config.js` | Supabase `portfolio_config` | SEO, hero, about, jobs, skills, social links |
| `rsvp-config.js` | Supabase `rsvp_config` | RSVP page content, FAQ, flight details, messages |
| `device-config.js` | Supabase `iframe_urls` | Device fingerprints, redirect URLs |
| `domain-routing-config.js` | Supabase `domain_routing_config` | Domain constants and emails for routing logic |
| `trip-updates-config.js` | `/rsvp/updates/*.md` | Trip update posts (date, title, content, images) |
| `sitemap.xml` | Supabase `domain_routing_config` | All domain URLs for crawlers (archivability) |
| `robots.txt` | Supabase `domain_routing_config` | Crawler permissions (archivability) |
| `updates/feed.xml` | Supabase `seahawks_posts` | RSS feed for blog (archivability) |
| `blog/seo-config.js` | Supabase `domain_routing_config` | SEO config with domain URLs for schema.org |
| `updates/index.html` | `updates/index.template.html` + config | Blog page with canonical URL from config |
| `not-frank.html` | `not-frank.template.html` + config | Mystery door page with canonical URL from config |
| `blog/index.html` | `blog/index.template.html` + config | Blog iframe page with pre-filled SEO (archivability) |
| `supabase/functions/_shared/domain-config.ts` | Supabase `domain_routing_config` | TypeScript constants for edge functions |

**To update these:**
1. For Supabase configs: Edit in `app_settings` table (or via `/admin/` for portfolio)
2. For trip updates: Create/edit markdown files in `/rsvp/updates/`
3. Run `npm run build`
4. Commit the regenerated files

**Trip Updates Markdown Format:**
```yaml
---
date: 2026-01-20
title: "Update Title"
images:  # optional
  - src: /assets/images/photo.jpg
    caption: "Photo caption"  # optional
---

Markdown content here. Supports **bold**, *italic*, [links](url), etc.
```

**DO NOT** edit these files directly - changes will be overwritten on next build.

### Route Structure

| Route | Content | Device Behavior |
|-------|---------|-----------------|
| `/` | Portfolio homepage | All visitors see portfolio; Frank sees blog link in nav |
| `/blog` | Original iframe+banner | Frank → personal content; Cat → resources; Others → default iframe |
| `/rsvp/` | Private invitation page | Frank → RSVP form; Others → generic 404 |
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

### Portfolio Admin Dashboard (`/admin/`)

Mobile-first admin for editing portfolio_config (iPhone SE 375px baseline).

**Phases:**
- Phase 1: Setup & Auth (#332) ✅
- Phase 2: Contact Viewer (#339) ✅
- Phase 3: Config Editor Simple Fields (#340) ✅
- Phase 4: Config Editor Arrays (#341) ✅
- Phase 5: Live Preview & UX Redesign (#348, #359) ✅
- Phase 6: Inline Editing on Portfolio (#349) - Day 2

**Tab Structure (4 tabs with SVG icons):**
| Tab | Purpose | Header Buttons |
|-----|---------|----------------|
| Mail | Contact form submissions | None |
| Edit | Portfolio config editing | Undo, Preview, Publish |
| Search | SEO and social settings | Preview, Publish |
| Analytics | Visitor stats (7 days) | None |

**Key Files:**
| File | Purpose |
|------|---------|
| `admin/app.js` | Tab navigation, header button states |
| `admin/auth.js` | Device detection, password auth |
| `admin/contacts.js` | Contact form viewer (CRUD) |
| `admin/config-editor.js` | Simple text field editing, localStorage draft |
| `admin/array-editor.js` | Array CRUD (jobs, skills, social, etc.) |
| `admin/analytics.js` | Visitor chart, referrals, search terms |
| `admin/deploy.js` | Publish flow: draft → Supabase → Vercel |
| `admin/preview.js` | Live preview iframe with PostMessage |
| `admin/constants.js` | All user-facing strings, timing values |
| `admin/styles.css` | Mobile-first styles (44px touch targets) |

**Architecture - localStorage Draft Pattern:**
- Edits save to localStorage only (draft) - NOT to Supabase
- `trackChange(path)` records which fields changed for publish summary
- Publish button: commits draft to Supabase, triggers Vercel deploy hook
- Undo button: clears localStorage draft, reloads from Supabase
- Draft persists across browser sessions until published/undone

**Mobile UX Patterns:**
- 44px minimum touch targets (`var(--touch-min)`)
- Gold accent (`#D5C994`) on active tabs
- Debounced saves (1.5s for text, 300ms for preview)
- Tap header to expand (no tiny edit buttons)
- Single-item focus (collapse others when one expands)
- Scroll into view on expand

---

## Database

### Supabase Tables

| Table | Purpose |
|-------|---------|
| `seahawks_posts` | Blog posts (auto-generated) |
| `seahawks_posts_history` | Version history (automatic backup) |
| `seahawks_memory` | Extracted jokes/metaphors/signoffs (1-3 of each per post) |
| `seahawks_comments` | Contact form + private chat |
| `app_settings` | Config (`sports_blog_config`, `iframe_urls`, `newsletter_config`, `portfolio_config`) |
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
| `rsvp_responses` | RSVP responses from Frank (yes/need_time + preferred date) |

### Schema Reference

Source of truth: `setup.sql` at project root (all tables, RLS policies, cron jobs).

### Database Operations

**Migrations:**

```bash
npx supabase link --project-ref qgyxffmvtnjgwdnrpvaz  # First time only
npx supabase db push                                   # Push migrations
npx supabase migration repair --status reverted <ids> # Fix version errors
```

Migration files: `supabase/migrations/YYYYMMDD_description.sql`

**After applying:** Update `setup.sql` (source of truth), delete the migration file, commit.

**Raw SQL (cron jobs, schema changes):** No `supabase db query` command exists. Use migrations.

---

## Edge Functions

### Function Reference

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
| `reply-portfolio-contact` | Manual (admin) | Reply to portfolio contact submissions |
| `notify-rsvp` | API call | RSVP email notifications + database storage |

### Deployment

```bash
npx supabase functions deploy <function-name>       # Deploy single function
npx supabase functions deploy                        # Deploy all functions
npx supabase functions logs <function-name>          # View logs

# Webhook/public functions need --no-verify-jwt
npx supabase functions deploy newsletter-webhook --no-verify-jwt
npx supabase functions deploy track-open --no-verify-jwt
npx supabase functions deploy notify-comment --no-verify-jwt
npx supabase functions deploy notify-rsvp --no-verify-jwt
```

Functions are in `supabase/functions/`. Each function needs its own directory with `index.ts`.

### Required Secrets

| Function | Secrets |
|----------|---------|
| newsletter-webhook | SENDGRID_WEBHOOK_VERIFICATION_KEY, SUPABASE_SERVICE_ROLE_KEY |
| notify-comment | RESEND_API_KEY, NOTIFICATION_EMAIL |
| send-newsletter | SENDGRID_API_KEY, SUPABASE_SERVICE_ROLE_KEY |
| process-notification-batches | RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY |
| check-function-health | SUPABASE_ANON_KEY, RESEND_API_KEY (optional for alerts) |
| delete-newsletter-send | SUPABASE_SERVICE_ROLE_KEY |
| notify-portfolio-contact | RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY |
| reply-portfolio-contact | RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY |
| notify-rsvp | RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY |

```bash
npx supabase secrets set <SECRET_NAME>=<value>
npx supabase secrets list  # Verify
```

**IMPORTANT:** Check `.env` file for credentials like `SUPABASE_SERVICE_ROLE_KEY`.

### Health Checks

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

### Logging & Tracking

- Edge functions may log email addresses for debugging (acceptable risk)
- Webhook signature verification must fail closed (reject if key not configured)
- Tracking pixel URL format: `https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/track-open?s={send_id}&e={base64_email}`

---

## Development

### Commands

```bash
npm run build             # Generate index.html from config + template
npm test                  # Unit tests (excludes integration)
npm run test:integration  # Integration tests (real API calls)
npm run test:all          # Run all tests
npm run test:watch        # Watch mode
```

### Build Workflow

After editing `portfolio_config` in Supabase or `js/domain-routing.js` (redirects):

```bash
npm run build   # Regenerates portfolio-config.js and index.html
```

The build script:
1. Fetches `portfolio_config` from Supabase `app_settings` table
2. Generates `portfolio-config.js` (do not edit directly - edit in Supabase)
3. Extracts domain routes from `js/domain-routing.js`
4. Generates `index.html` from `index.template.html`

### Code Style

**Variable Naming Convention:**

| Type | Convention | Example |
|------|------------|---------|
| Constants (module-level) | `UPPER_SNAKE_CASE` | `FRANK_PRIMARY`, `ADMIN_EMAIL`, `MAX_RETRIES` |
| Variables | `camelCase` | `redirectUrl`, `mockIframe`, `deviceInfo` |
| Functions | `camelCase` | `getConditionalIframeUrl()`, `loadIframeUrls()` |
| Classes | `PascalCase` | `BannerQuotes`, `DeviceOverride` |
| Private/internal | `_camelCase` | `_internalState`, `_privateMethod()` |
| Boolean variables | `is/has/can` prefix | `isFrank`, `hasOverride`, `canRedirect` |
| DOM element refs | descriptive + `Element/El` | `bannerElement`, `modalEl` |
| Config imports | Match config key pattern | `FRANK_PRIMARY` from `frank_primary_domain` |

**Config Shorthand Pattern:**
When importing from generated configs, use consistent shorthand:

```javascript
// From DOMAIN_ROUTING_CONFIG
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.frank_primary_domain;
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.seahawks_domain;
const CAT_REDIRECT = DOMAIN_ROUTING_CONFIG.cat_redirect_domain;
const SUMMER_SAVE = DOMAIN_ROUTING_CONFIG.summer_save_file_domain;
const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.admin_email;
const NOREPLY_EMAIL = DOMAIN_ROUTING_CONFIG.noreply_email;

// From DEVICE_CONFIG
const FRANK_DEVICES = DEVICE_CONFIG.frank_devices;
const CAT_DEVICES = DEVICE_CONFIG.cat_devices;
```

**JavaScript/ES6:**
- ES Modules (`import`/`export`), not CommonJS
- `const` by default, `let` only when needed
- Arrow functions for callbacks
- Template literals for string interpolation
- Async/await over `.then()` chains
- Descriptive names: `getConditionalIframeUrl()` not `getUrl()`
- **No hardcoded strings** - Use config files for domains, emails, URLs
- **UTC for date math** - Use `new Date('2026-02-03T00:00:00Z')` not `T00:00:00` to avoid timezone drift

**File Organization:**
- One module per file, exports related functionality
- Utility objects group related functions (see `shared/utils.js` pattern)
- JSDoc comments for public functions

**HTML/CSS:**
- Semantic HTML (`<article>`, `<section>`, etc.)
- Classes over IDs for styling; IDs for JavaScript hooks
- **Mobile-first** - primarily iOS devices

**Don'ts:**
- Don't add frameworks without asking (vanilla JS preferred)
- **No placeholders** - No stubs, "coming soon", or incomplete implementations without permission
- **No hardcoded domains/emails** - Always use `DOMAIN_ROUTING_CONFIG` values
- **Never edit generated files directly** - Files like `index.html`, `portfolio-config.js`, `sitemap.xml`, `robots.txt`, `updates/feed.xml`, etc. are auto-generated by `npm run build`. Update source configs (Supabase or markdown files), then rebuild. Direct edits are overwritten. See "Generated Files" section for full list.

---

## Testing

### Core Principles

**The "Broken Implementation" Test:** Would this test fail if I broke the function? NO → skip it. YES → write it.

**What to Test:** Pure functions with real inputs/outputs, DOM manipulation with content assertions, conditional logic branching.

**What NOT to Test:** Supabase CRUD (use integration tests), mock responses (you're testing the mock), that functions exist.

### Running Tests

```bash
npm test                  # Unit tests
npm run test:integration  # Integration tests (run before committing Supabase changes)
npm run test:all          # All tests
```

### Edge Function Tests (Deno)

Edge functions use Deno runtime. Tests in `supabase/functions/tests/`.

```bash
supabase start                                    # Start local DB
supabase functions serve                          # Serve functions locally
deno test --allow-all supabase/functions/tests/   # Run tests
```

**Tests MUST:**
- Test real code (import actual functions, not reimplementations)
- Use Deno test runner (not Vitest - edge functions are Deno, not Node)
- Run against local Supabase (real queries, real data)
- Cover GH issue AC (each acceptance criteria needs a test)
- Fail when code breaks (delete function = tests fail)
- Use shared constants (import from `_shared/constants.ts`)
- Clean up test data (use service role client, bypasses RLS)

**Tests MUST NOT:**
- Mock Supabase client (use real local instance)
- Re-implement source code logic in tests
- Create self-verifying tests (create object, verify same object)
- Hardcode strings that exist in source

**Key Patterns:**
- Unique test data: `test-${Date.now()}@test.local`
- Response cleanup: `response.body?.cancel()`
- Fail-fast: throw error if env vars missing
- Destructive tests: use `{ ignore: true }`

**External APIs:** Supabase/WordPress = real calls. Resend/SendGrid/Gemini/Tavily = stub fetch.

**No Silent Skips:** Tests must not silently pass when dependencies aren't configured. If a test requires an external service (Resend, etc.), make that dependency **required** and fail loudly if missing. Never use `if (!API_KEY) return` patterns that let tests pass without validating anything.

**Functions Needing Deno Tests:** `batch-qa-posts`, `generate-newsletter-summary`, `generate-seahawks-post`, `revise-seahawks-post`, `sync-wordpress-comments`, `sync-wordpress-posts`

---

> ⛔ **REMINDER: YOU MUST ASK BEFORE COMMITTING OR MERGING** ⛔
>
> Before ANY commit: Show the diff, ask **"Ready to commit?"**, and **WAIT** for explicit approval.
>
> Before ANY merge: Ask **"Ready to merge?"** and **WAIT** for explicit approval.
>
> **Consequences of committing/merging without approval:**
> - Code reverted
> - Session terminated
> - Work wasted
> - Environmental harm from pointless compute
>
> **Plan approval ≠ commit approval. Always ask. Always wait.**
