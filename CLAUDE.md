# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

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

When you do more than what was asked, you are:
- **Wasting my time** - I have to review changes I didn't ask for
- **Breaking things** - Your "improvements" break what was already working
- **Creating hours of cleanup work** - I have to revert your unwanted changes
- **Eroding trust** - Every extra change makes me trust you less

"I thought it would be helpful" is not an excuse. It is the problem.

**If I wanted it done, I would have asked for it. I didn't ask. So don't do it.**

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

### Never Claim Something Doesn't Exist Without Checking

- **Look it up first.** Don't say "that table doesn't exist" or "that's not possible" without actually checking.
- **Check the schema/codebase.** Tables, columns, files, and features exist that you may not remember from context.
- **Let me correct you.** If I say something exists, believe me and look for it before arguing.

### Assume There's Context You Don't Have

- **I may have hand-edited things.** Don't assume all content came from automated pipelines.
- **Things may be exactly how I want them.** Don't "fix" what isn't broken.
- **My workflow may differ from what you'd expect.** Ask about my process instead of assuming.

### Code Reviews and Suggestions

- **Do not perform unsolicited code reviews.** Unless I ask "review this code" or "what do you think of this approach," don't offer critiques.
- **Do not suggest improvements I didn't ask for.** "While we're here, we could also..." = No.
- **Do not add comments, docstrings, or type annotations to code you didn't write or weren't asked to modify.**
- **If I want your opinion, I'll ask for it.**

### Recovery and Accountability

- **Know where backups live.** Key backup: `seahawks_posts_history` table has version history.
- **If you break something, fix it immediately.** Don't continue with other tasks.
- **Own mistakes directly.** No deflection, no excuses - just fix and learn.

---

## Code Style

Follow the existing patterns in this codebase:

### JavaScript/ES6

- **ES Modules:** Use `import`/`export`, not CommonJS
- **Const by default:** Use `const`, only use `let` when reassignment is needed
- **Arrow functions:** Preferred for callbacks and short functions
- **Template literals:** Use backticks for string interpolation
- **Async/await:** Preferred over `.then()` chains
- **Descriptive names:** `getConditionalIframeUrl()` not `getUrl()`

### File Organization

- **One module per file:** Each file exports related functionality
- **Utility objects:** Group related functions (see `shared/utils.js` pattern: `DateUtils`, `DOMUtils`, etc.)
- **JSDoc comments:** For public functions, include `@param` and `@returns`

### HTML/CSS

- **Semantic HTML:** Use appropriate elements (`<article>`, `<section>`, etc.)
- **Classes over IDs:** For styling; IDs for JavaScript hooks
- **Mobile-first:** This serves iOS devices primarily

### Testing

- **Vitest:** Test runner and assertion library
- **Describe/it blocks:** Group tests logically
- **Mock external dependencies:** Supabase, fetch, navigator, etc.
- **Test behavior, not implementation:** Focus on inputs → outputs

### What NOT to Do

- Don't add TypeScript (this is vanilla JS)
- Don't add a build step (files are served directly)
- Don't add frameworks (no React, Vue, etc.)
- Don't add linting/formatting tools unless asked
- Don't convert existing patterns to different patterns

---

## Before Committing: Required Checks

**Run these checks before every commit. Do not skip steps.**

### 1. Run Unit Tests

```bash
npm test
```

All tests must pass. If tests fail, fix them before committing.

### 2. Run Integration Tests (if you touched Supabase queries)

```bash
npm run test:integration
```

**Required when:** You changed column names, table names, query structure, or any Supabase-related code. Unit tests mock Supabase and will NOT catch incorrect column names.

### 3. Verify Your Changes Work

- **If you modified HTML/JS:** Open in browser and manually verify
- **If you modified edge functions:** Test locally or deploy and verify
- **If you modified database queries:** Run integration tests AND verify in Supabase dashboard

### 4. Check What You're Committing

```bash
git status
git diff
```

- **Only commit files you intentionally changed**
- **Do not commit `.env`, credentials, or secrets**
- **Review each file** - make sure no debug code, console.logs, or test data slipped in

### 5. Write a Clear Commit Message

- Summarize WHAT changed and WHY
- Use imperative mood: "Add feature" not "Added feature"
- Reference issue numbers if applicable

### Pre-Commit Checklist

Before running `git commit`, confirm:

- [ ] `npm test` passes
- [ ] `npm run test:integration` passes (if Supabase code changed)
- [ ] Changes manually verified in browser/dashboard
- [ ] No unintended files in staging
- [ ] No secrets or credentials being committed
- [ ] Commit message is clear and accurate

---

## Self-Review: Check Your Own Work

**You make mistakes. Review your own code before presenting it.**

### Before Saying "Done"

1. **Re-read what you wrote.** Does it actually do what was asked?
2. **Check for typos.** Variable names, function names, strings.
3. **Verify logic.** Walk through the code mentally - does it handle edge cases?
4. **Test it.** Run the tests. If no tests exist for this code, verify manually.
5. **Check for security issues.** XSS, injection, exposed secrets.

### Common Mistakes to Catch

- **Wrong column/table names** - Verify against actual schema
- **Incorrect assumptions** - Did you assume something exists that doesn't?
- **Scope creep** - Did you add things that weren't asked for?
- **Breaking existing functionality** - Did your change break something else?
- **Debug code left in** - console.logs, test data, commented code

### If You're Unsure

- **Ask before proceeding** - "I'm about to do X, is that what you want?"
- **Show your plan** - "Here's what I'm going to change: [list]. Does that look right?"
- **Admit uncertainty** - "I think this is the right approach but I'm not 100% sure"

### After Making a Mistake

1. **Stop immediately** - Don't continue with other work
2. **Assess the damage** - What was affected?
3. **Fix it** - Revert, restore, or repair
4. **Explain what happened** - Be direct, no excuses
5. **Learn from it** - What will you do differently next time?

---

## Project Overview

A multi-domain personal website serving different content based on device identification:

- **FrankLisk.com** - Primary domain (Frank's personal site)
- **FuckTheSeahawks.com** - AI-powered Seahawks hate blog with dual personas
- **catmoodyisabusive.com** - Redirects Cat's device to domestic violence resources

## The Narrative (Important Context)

This isn't just a website - it has a character-driven story:

**Maqqi** is the public persona - a 39-year-old mom of four stuck on an island near Seattle, running a Seahawks hate blog. She's secretly Roger the Alien from American Dad in disguise (chaos goblin energy, theatrical, dramatic victimization). The blog is actually a love letter to "Phonky" (her soulmate in Iowa) hiding in plain sight.

**Maki** is the private persona - only visible to Frank. Used for private communication/chat.

The **Escape Fund** tracks "money saved to rescue Phonky from Iowa." Cat's visits increment the fund by $100 (gamified engagement).

## Device Routing System

Devices are identified by **iOS version + screen resolution** (not IP), so recognition persists across networks:

| Device | iOS Version | Screen | Behavior |
|--------|-------------|--------|----------|
| Frank | 18_3_2 | 375x667 | Full access, sees Maki mode toggle |
| Cat | 18_7_1 | 414x896 | Redirected to resources, increments escape fund |
| Others | - | - | Default iframe content |

**Testing device routing:**

- `?device=frank` - Simulate Frank's device
- `?device=cat` - Simulate Cat's device
- `?ios=18_3_2&screen=375x667` - Custom device
- `?device=reset` - Clear override

## The Blog System (`/updates/`)

### Maqqi Mode (Public)

- Auto-generated posts every 6 hours via edge function
- AI pipeline: Claude/Gemini for writing, Tavily for news, GIPHY for reactions
- Character: Roger's chaos energy through Maqqi's blogger persona
- Sign-off always includes heart symbol

## AI Post Generation Pipeline

The blog uses a multi-step AI pipeline (`generate-seahawks-post` edge function):

### Pipeline Steps

1. **Topic Selection** (Claude Sonnet 4.5) - Generates search terms based on category rotation
2. **News Fetch** (Tavily) - Gathers recent news as triggers
3. **Draft** (Gemini 3 Pro) - Roger writes the post freely
4. **Editor** (Claude Sonnet 4.5) - Light polish, can bounce back if not Roger-enough
5. **QA** (Gemini 3 Pro) - Strict ruleset check, can make minor edits
6. **GIF Selection** (35% of posts) - Reaction GIF based on post mood
7. **Save** - Stores to `seahawks_posts` with metadata

### The Roger-First Principle (80/20 Rule)

Posts should be **80% Roger energy, 20% Maqqi details**.

- **Roger energy:** theatrical chaos, past lives, dramatic victimization, absurdist tangents
- **Maqqi details:** island, kids, wine, PTA - sprinkled in, not the frame

Posts should be Roger having feelings, with news/sports as the trigger.
**NOT:** Sports analysis with Roger's voice pasted on.

The draft step sets the frame. If the draft is news-first, no amount of editing will fix it.

### Episodic Structure (like American Dad)

Each post is **self-contained** - works on its own, tells its own story.
Overarching storylines are slowly worked in over time, not forced.
A reader can enjoy any single post without context.

### Narrative Threads (surface occasionally, naturally)

- **Primary:** The boy in Iowa (Phonky), the blog as love letter hiding in plain sight
- **Secondary:** Roger's past lives leaking through
- **Tertiary:** The Escape Fund race - Maqqi saving to get to Iowa, Phonky saving to get to Seattle. Who gets there first? Reveals itself over time.

### Config Location

All prompts stored in: `app_settings` table, key `sports_blog_config`

### Maki Mode (Frank Only)

- Private chat/comments interface
- Toggle only visible when Frank's device detected
- Comments support: edit, delete, self-destruct (24hr expiry)
- Different avatar and styling

## Key Supabase Tables

| Table | Purpose |
|-------|---------|
| `seahawks_posts` | Blog posts (auto-generated) |
| `seahawks_posts_history` | Version history for posts (automatic backup on changes) |
| `seahawks_memory` | Extracted jokes/metaphors/signoffs to prevent repetition |
| `seahawks_comments` | Contact form (Maqqi) + private chat (Maki) |
| `app_settings` | Config storage (key: `sports_blog_config`, `iframe_urls`) |
| `escape_fund` | Tracks fund totals and Cat contributions |
| `visitor_sessions` | Analytics sessions |
| `click_events` | Click tracking |
| `quotes` | Banner quote library |

**Column naming:** The `app_settings` table uses `setting_key` and `setting_value` columns (not `key`/`value`).

## Edge Functions (`/supabase/functions/`)

| Function | Trigger | Purpose |
|----------|---------|---------|
| `generate-seahawks-post` | Every 6 hours | AI blog post generation |
| `rotate-daily-quote` | Hourly | Quote rotation (24hr cycle) |
| `notify-comment` | DB webhook | Email notifications for comments |
| `batch-qa-posts` | Manual | QA review of generated posts |

## Analytics Dashboard (`/stats/`)

Protected admin dashboard with:

- Visitor session tracking (device, location, referrer)
- Click event analysis with session grouping
- Blog post management (visibility, editing)
- Escape fund display
- Quote management

### Event Types in Analytics

Events tracked and displayed in "Interactions > By Session":

| Event | Display Name | Details Shown |
|-------|--------------|---------------|
| `blog_post_expand` | Post Expanded | Post title |
| `blog_mode_toggle` | Mode Toggle | "Maqqi -> Maki Mode" |
| `quote_modal_opened` | Quote Opened | Quote text |
| `iframe_interaction` | Iframe Interaction | iframe src |
| `img` | Image Clicked | - |

## Common Commands

```bash
npm test                  # Run unit tests (excludes integration)
npm run test:integration  # Run integration tests (real API calls)
npm run test:all          # Run all tests
npm run test:watch        # Watch mode
```

## Architecture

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

## Testing Rules

### The "Broken Implementation" Test

Before writing any test, ask: **"If I completely broke this function's implementation, would this test fail?"**

- If NO -> Don't write the test
- If YES -> Write the test

### What to Test

- Pure functions with real inputs/outputs
- DOM manipulation with assertions on actual content
- Conditional logic branching
- Error handling that affects behavior

### What NOT to Test

- Supabase CRUD operations (use integration tests instead)
- Mock responses (you're testing the mock, not the code)
- That functions exist or have certain properties

### Integration Tests Are Critical

**IMPORTANT:** Always run `npm run test:integration` before committing changes that touch Supabase queries (column names, table names, query structure). Unit tests mock Supabase and won't catch incorrect column names.

## Key Files Reference

| File | Purpose |
|------|---------|
| `/js/conditional-iframe.js` | Device routing logic (`isFrank()`, `isCat()`) |
| `/js/device-override.js` | URL param testing (`?device=frank`) |
| `/js/escape-fund.js` | Escape fund tracking and display |
| `/updates/app.js` | Blog app (mode toggle, post rendering) |
| `/updates/config.js` | Blog configuration (personas, strings) |
| `/stats/js/football-blog.js` | Admin post management |
| `/stats/js/visitor-logs/click-events-analysis.js` | Event name mappings |
| `/analytics.js` | Visitor tracking (sessions, clicks) |
