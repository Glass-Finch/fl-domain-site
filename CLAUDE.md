# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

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

### Maki Mode (Frank Only)

- Private chat/comments interface
- Toggle only visible when Frank's device detected
- Comments support: edit, delete, self-destruct (24hr expiry)
- Different avatar and styling

## Key Supabase Tables

| Table | Purpose |
|-------|---------|
| `seahawks_posts` | Blog posts (auto-generated) |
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
