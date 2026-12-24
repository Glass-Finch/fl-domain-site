# CLAUDE.md

> ✅ **HOW WE SHIP HERE** ✅
>
> **Make the change, commit it, push it, open a PR, merge it. Do not stop to ask permission for each change — that is what reverts and clean PR history are for.**
>
> **Always go through a branch and a pull request. Never push straight to `main`.**
>
> **Workflow:** Code → branch → commit (clear message) → push → open PR → merge → close the issues it resolves.
>
> **Keep every change small enough and documented enough to revert on its own. Reverts over permission gates.**

---

## 1) Non-Negotiables (Override Everything)

### 1.1 Do exactly what I ask (nothing extra)

"Helpful" extras are destructive in this repo.

- **No extrapolation:** X means X, not X + Y.
- **No unprompted improvements:** no refactors, no drive-by cleanup, no "while I'm here…"
- **Published content is sacred:** don't modify posts/HTML/data unless explicitly told.
- **"Fix" means only that bug.**
- **"Update" means only the requested change.**

### 1.2 Ask when uncertain (you don't have full context)

- If scope is ambiguous, **ASK** before executing.
- If an action is destructive (delete/overwrite/modify data), **ASK first**.
- If you think something doesn't exist, **CHECK FIRST** (schema/codebase) before claiming.

### 1.3 NEVER delete untracked files

- Files shown as `??` in `git status` are **off-limits**.
- "Ignore" means **ignore** (don't move/delete/modify).
- **No `rm` on untracked files** without explicit permission.

---

## 2) Git Workflow (Approval Gates)

### 2.1 Commit / Push / Merge rules

**Ship changes without a per-change permission gate.** Reverts and PR history are the safety net.

**Claude may merge its own pull requests, without asking first, as long as an issue is attached to the PR.** No issue, no merge: open or find the issue first.

**Standard workflow:** Issue → Code → Self-review vs AC → Branch → Commit → Push → PR → Merge → Close issue

1. Implement exactly the issue/ask
2. Self-review vs acceptance criteria (AC)
3. Commit on a branch with a clear message
4. Push and open a PR that references the issue
5. Merge (squash) and close the issues it resolves

**Branch rules:**

- **Always branch.** Never commit straight to `main`.
- **Every change lands through a PR**, even a one-line docs fix, so the history stays revertible.

**Still non-negotiable:**

- No direct pushes to `main` — branch and PR, always
- Keep commits and PRs small and clearly messaged so any one is easy to revert
- Document what changed (commit message, PR body, and the relevant issue)
- Never commit secrets, and never touch untracked files (see 1.3)

**Production deploys (edge functions, Vercel rebuild):** these go out on merge. You do not need to ask first, but before merging anything that deploys, confirm `npm test` passes and, if Supabase was touched, `npm run test:integration`. If a deploy breaks something, revert and fix immediately (see section 9).

**One human check, for the load-bearing files.** Docs, content, README and template copy merge autonomously — a bad one is trivial to revert. But this repo controls nine live domains, `dropLocation()`, and sensitive domestic-violence routing, and its integration tests only run after merge while smoke tests only fire after the production deploy. So changes to **`build.js`, `vercel.json`, `supabase/sql/*` (schema and RLS), the edge functions, or anything touching domain routing, auth/RLS, or the sensitive domains (RSVP, the DV-routing domain, Private/Maki mode)** get one quick human diff glance or preview deploy before merge. A routing or data-access break here is only caught after a real user hits it. Speed for content; one look for production routing and data access.

### 2.2 Pre-commit checklist

- [ ] `npm test` passes
- [ ] `npm run test:integration` passes **if Supabase touched**
- [ ] Manual verification done (browser test for HTML/JS changes)
- [ ] No unintended files staged, no debug code
- [ ] No secrets/credentials
- [ ] Clear commit message

### 2.3 Self-review before saying "done"

1. Does it do exactly what was asked (no scope creep)?
2. Walk through logic + edge cases
3. Verify schema names (tables/columns)
4. For analytics/data: **query real data** to confirm it shows up as expected

---

## 3) Issues: Spec First, No Duplicates

### 3.1 GitHub issue required (unless tiny)

- **Create or use an issue BEFORE implementing.** The issue is the spec and defines AC/done.
- **Typos/trivial tweaks:** OK without an issue (still need a descriptive commit message).
- **For all work:** Update GH issue/AC FIRST before implementation. Expanded scope = updated AC.

### 3.2 No duplicate issues

Before creating a new issue:

1. Search open + closed issues (multiple terms)
2. Check related issues and scope overlap
3. Confirm AC isn't already defined elsewhere

If a matching issue exists:

- Update/comment/reopen the existing issue instead of making a new one.

If duplicates exist:

- Identify the most complete issue and **ASK which to keep**
- Close duplicate as "Duplicate of #X"

---

## 4) Generated Files (DO NOT EDIT DIRECTLY)

These are overwritten by `npm run build`. Edit their sources, rebuild, then commit.

| Generated File | Source |
|----------------|--------|
| `portfolio/index.html` | `portfolio/index.template.html` + Supabase configs |
| `config/portfolio-config.js` | Supabase `portfolio_config` |
| `config/rsvp-config.js` | Supabase `rsvp_config` |
| `config/device-config.js` | Supabase `device_fingerprints` + `iframe_urls` |
| `config/domain-routing-config.js` | Supabase `domain_routing_config` |
| `vercel.json` | Supabase `domain_routing_config` (domains, mirrors, subdomains, vercel preview URLs) |
| `config/trip-updates-config.js` | `/rsvp/updates/*.md` markdown files |
| `config/seo-config.js` | Supabase `domain_routing_config` (portfolio SEO) |
| `sitemap.xml`, `robots.txt` | Supabase `domain_routing_config` |
| `seahawks/feed.xml` | Supabase `seahawks_posts` |
| `blog/seo-config.js` | Supabase `domain_routing_config` |
| `seahawks/index.html` | `seahawks/index.template.html` + config |
| `notfrank/index.html` | `notfrank/index.template.html` + config |
| `blog/index.html` | `blog/index.template.html` + config |
| `supabase/functions/_shared/domain-config.ts` | Supabase `domain_routing_config` |
| `supabase/functions/_shared/email-brand-config.ts` | Supabase `email_brand_config` |

**To update:**

1. Update Supabase config (usually `app_settings`) or markdown files (`/rsvp/updates/`)
2. Run `npm run build`
3. Commit regenerated outputs (after approval)

### 4.1 Single Source of Truth Pattern

**All configuration flows from Supabase.** Never hardcode values that exist in Supabase.

```
Supabase (source) → build.js → config/*.js (generated) → runtime JS/tests
```

**Examples:**
- Device presets: `device_fingerprints` → `device-config.js` → `device-override.js`
- Domain paths: `domain_routing_config` → `domain-routing-config.js` → all JS modules
- CSS paths: Use `DOMAIN_ROUTING_CONFIG.routes.*.path` not hardcoded `/styles.css`

**When adding new config:**
1. Store in Supabase `app_settings` (or appropriate table)
2. Update `build.js` to fetch and generate config file
3. Import from generated config in runtime code
4. Tests should import from generated config to validate against real data

**Never:**
- Hardcode domain names, paths, or device fingerprints
- Duplicate Supabase values in multiple places
- Create "fallback" constants that could drift from Supabase

---

**Trip Updates Markdown Format (`/rsvp/updates/*.md`):**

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

---

## 5) Repo Architecture

### 5.1 Project structure

```text
/                       # Root
/portfolio/             # Portfolio homepage (franklisk.com)
  index.html            # Portfolio page (generated)
  index.template.html   # Template source
  portfolio.css         # Portfolio styles
  portfolio.js          # Portfolio JS
/config/                # Generated config files (from build.js)
/cat/                   # Cat-related pages
/notfrank/              # NotFrankLisk.com page
/blog/                  # Blog content
/rsvp/                  # Private RSVP page
/js/                    # Core modules (device detection, routing, quotes)
/seahawks/              # Seahawks blog system (dir from config)
  /posts/               # Static post pages
/stats/                 # Analytics dashboard + tracking
  tracker.js            # Visitor tracking (sessions, clicks)
  banner-quotes.js      # Banner quote display system
/shared/                # Shared utilities
/assets/images/         # Assets
/supabase/functions/    # Edge functions
/tests/                 # Unit + integration tests
```

### 5.2 Key files

| File | Purpose |
|------|---------|
| `/js/domain-routing.js` | Domain redirect logic (source of truth for build) |
| `/js/conditional-iframe.js` | Device routing (`isFrank()`, `isCat()`) |
| `/js/device-override.js` | URL param testing |
| `/js/supabase-config.js` | Supabase client + imports from generated configs |
| `/stats/tracker.js` | Visitor tracking (sessions, clicks) |
| `/build.js` | Build script (generates config files from Supabase) |
| `/shared/` | Shared utilities (Date/DOM/Storage utils) |
| `/seahawks/app.js` | Blog app (toggle, rendering) |
| `/seahawks/styles.css` | Blog styles (shared by all blog pages) |

---

## 6) Development & Testing

### 6.1 Commands

```bash
npm run build             # Generate files from config + templates
npm test                  # Unit tests
npm run test:integration  # Integration tests (real Supabase calls)
npm run test:smoke        # Post-deployment smoke tests (all domains)
npm run test:all          # All tests
npm run test:watch        # Watch mode
```

### 6.2 Testing rules

**Write tests that fail when the implementation is broken.** If it would pass even when the function is wrong, don't add it.

**When to run integration tests:**

- If Supabase schema/queries/RLS/edge functions changed: **run `npm run test:integration` before asking to commit.**

**Tests MUST:**

- Test real code (import actual functions, not reimplementations)
- Use real Supabase calls (no mocking `fetch` for Supabase queries)
- Cover GH issue AC
- Clean up test data

**Tests MUST NOT:**

- Mock Supabase reads
- Re-implement source code logic
- Take the "easy" path of mocking over proper integration testing

**External APIs:** Supabase/WordPress = real calls. Resend/SendGrid/Gemini/Tavily = stub fetch.

**No Silent Skips:** Tests must not silently pass when dependencies aren't configured. If a test requires an external service (Resend, etc.), make that dependency **required** and fail loudly if missing. Never use `if (!API_KEY) return` patterns that let tests pass without validating anything.

**Functions Needing Deno Tests:** `batch-qa-posts`, `generate-newsletter-summary`, `generate-seahawks-post`, `revise-seahawks-post`, `sync-wordpress-comments`, `sync-wordpress-posts`

### 6.3 Edge function tests (Deno)

```bash
supabase start
supabase functions serve
deno test --allow-all supabase/functions/tests/
```

---

## 7) Code Style

### 7.1 JavaScript

- ES modules (`import`/`export`)
- `const` by default; `let` only when needed
- Async/await over `.then()`
- No hardcoded domains/emails/URLs: use generated config (`DOMAIN_ROUTING_CONFIG`, etc.)
- UTC for date math: `new Date('2026-02-03T00:00:00Z')` not `T00:00:00`
- **ESLint:** Don't use underscore prefix (`_var`) to silence unused variable warnings. Remove the dead code instead.

**Naming conventions:**

| Type | Convention | Example |
|------|------------|---------|
| Constants (module-level) | `UPPER_SNAKE_CASE` | `FRANK_PRIMARY`, `ADMIN_EMAIL`, `MAX_RETRIES` |
| Variables | `camelCase` | `redirectUrl`, `mockIframe`, `deviceInfo` |
| Functions | `camelCase` | `getConditionalIframeUrl()`, `loadIframeUrls()` |
| Classes | `PascalCase` | `BannerQuotes`, `DeviceOverride` |
| Private/internal | `_camelCase` | `_internalState`, `_privateMethod()` |
| Boolean variables | `is/has/can` prefix | `isFrank`, `hasOverride`, `canRedirect` |
| DOM element refs | descriptive + `Element/El` | `bannerElement`, `modalEl` |

**Config shorthand pattern:**

```js
const FRANK_PRIMARY = DOMAIN_ROUTING_CONFIG.domains.frank_primary;
const SEAHAWKS = DOMAIN_ROUTING_CONFIG.domains.seahawks;
const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.emails.admin;
const SEAHAWKS_PATH = DOMAIN_ROUTING_CONFIG.routes.seahawks_blog.path;
const STYLIZED_DOMAIN = DOMAIN_ROUTING_CONFIG.stylized_domains[SEAHAWKS];
```

### 7.2 HTML/CSS

- Semantic HTML
- Mobile-first
- **Reuse existing CSS classes** before adding new ones
- **No inline CSS** unless critical-path necessary
- Don't add frameworks without asking (vanilla JS preferred)

### 7.3 Don'ts

- Don't edit generated files directly
- No placeholders/stubs without permission
- Don't duplicate code to avoid understanding existing patterns
- Don't add emojis to user-facing content (emails, HTML, notifications) unless explicitly requested

---

## 8) Database & Edge Functions (Reference)

### 8.1 Schema Files

For fresh database setup, run files in `supabase/sql/` in this order:

| Order | File | Site | Tables |
|-------|------|------|--------|
| 1 | core.sql | Shared | Analytics, visitor logs, quotes, app_settings (12) |
| 2 | portfolio.sql | franklisk.com | portfolio_contacts (1) |
| 3 | rsvp.sql | rsvp.franklisk.com | rsvp_responses (1) |
| 4 | blog.sql | fucktheseahawks.com | Seahawks + WordPress sync (9) |
| 5 | newsletter.sql | summersavefile.com | Newsletter system (6) |

### 8.2 Migrations

```bash
npx supabase link --project-ref qgyxffmvtnjgwdnrpvaz
npx supabase db push
```

After applying: update the relevant `supabase/sql/*.sql` file, delete migration file, commit.

### 8.3 Edge function deployment

```bash
npx supabase functions deploy <function-name>
npx supabase functions logs <function-name>
```

Webhook/public functions require `--no-verify-jwt`:

```bash
npx supabase functions deploy newsletter-webhook --no-verify-jwt
npx supabase functions deploy track-open --no-verify-jwt
npx supabase functions deploy notify-comment --no-verify-jwt
```

---

## 9) Recovery

- **Backups:** `seahawks_posts_history` table stores version history.
- If you break something, **stop and fix immediately** before doing other work.
- Own mistakes plainly: fix, document, continue.

---

# Project-Specific Reference

---

## 10) Project Overview

A multi-domain personal website that serves different content based on device identification.

### 10.1 Domains

| Domain | Purpose |
|--------|---------|
| `franklisk.com` | Primary domain (Frank's resume/portfolio site) |
| `franklinlisk.com` | Alias for portfolio (full name) |
| `rsvp.franklisk.com` | Private RSVP page (Frank only; others get 404) |
| `admin.franklisk.com` | Portfolio admin dashboard |
| `fucktheseahawks.com` | Seahawks blog (dual personas) |
| `summersavefile.com` | Newsletter/blog |
| `catmoodyisabusive.com` | Redirects Cat's device to DV resources |
| `notfranklisk.com` | NotFrank page |
| `forcemeetsobject.com` | Blog alias |

### 10.2 Device routing

Fingerprint = **iOS version + screen resolution + browser** (persists across networks)

Testing overrides:

- `?device=frank`, `?device=cat`, `?device=reset`
- `?ios=18_3_2&screen=375x667`

---

## 11) Seahawks Blog System (Reference)

### 11.1 Narrative context

- **Maqqi (public):** Seahawks hate blog persona; Roger energy; love letter to "Phonky."
- **Maki (private):** visible only to Frank; private chat interface.
- **Escape Fund:** Cat visits increment by $100.

### 11.2 AI blog pipeline

Driven by `generate-seahawks-post` edge function (every 6 hours).

Steps: Topic selection → News fetch → Draft → Editor → QA → Code validation → Save

**Config location:** Supabase `app_settings`, key `sports_blog_config`

### 11.3 Static post pages

Both Seahawks and WordPress posts use ONE template (path from config):

- Same sidebar (branding, author card, mode toggle)
- Seahawks posts → `{config.dir}/posts/{slug}.html` (no comments)
- WordPress posts → `{config.dir}/posts/wordpress/{slug}.html` (comments if present)

---

> ✅ **FINAL REMINDER** ✅
>
> **Branch → commit → push → PR → merge → close the issue. No per-change permission gate; reverts are the safety net.**
>
> **Never push straight to `main`. Every change rides a PR, documented and revertible.**
>
> **Run the tests before a merge that deploys. If something breaks, revert and fix immediately.**
