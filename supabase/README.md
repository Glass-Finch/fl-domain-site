# Supabase Edge Functions

## Overview

This directory contains Supabase Edge Functions and database schema files for automated content generation.

## Edge Functions

### generate-seahawks-post

AI-powered blog post generation pipeline.

**Pipeline stages:**
1. Topic selection (Claude) - generates search terms based on category
2. News search (Tavily) - fetches relevant articles
3. Draft (Gemini) - writes initial post
4. Editor (Claude) - polishes and formats
5. QA (Gemini) - validates against rules, extracts memory items
6. GIF selection (35% of posts)
7. Image caption generation

**Invoke:**
```bash
curl -X POST https://[project-ref].supabase.co/functions/v1/generate-seahawks-post?force=true \
  -H "Authorization: Bearer [service-role-key]" \
  -H "Content-Type: application/json"
```

**Parameters:**
- `?force=true` - bypass time-between-posts check
- `?backdate=2025-12-01` - set published_at date
- `?topic=some+topic` - force specific topic
- `?category=betting_odds` - force category

### batch-qa-posts

Runs QA on existing posts and optionally auto-revises failures.

**Invoke:**
```bash
curl -X POST https://[project-ref].supabase.co/functions/v1/batch-qa-posts \
  -H "Authorization: Bearer [service-role-key]" \
  -H "Content-Type: application/json" \
  -d '{"dry_run": true, "limit": 10}'
```

**Parameters:**
- `dry_run: boolean` - preview changes without saving (default: true)
- `post_ids: number[]` - specific posts to check
- `before_date: string` - check posts before this date
- `limit: number` - max posts to process (default: 10)

### rotate-daily-quote

Automated daily quote rotation for the main site.

### send-newsletter

Sends blog posts to subscribers via SendGrid.

**Invoke:**
```bash
curl -X POST https://[project-ref].supabase.co/functions/v1/send-newsletter \
  -H "Authorization: Bearer [anon-key]" \
  -H "Content-Type: application/json" \
  -d '{"post_id": 1, "format": "full", "subject": "Newsletter Subject"}'
```

**Parameters:**
- `post_id: number` - Blog post to send
- `format: 'full' | 'summary'` - Full HTML or AI summary
- `subject: string` - Email subject line
- `intro_text?: string` - Optional intro paragraph
- `test_only?: boolean` - Send to test email only
- `scheduled_for?: string` - ISO date for scheduled send

### generate-newsletter-summary

Generates AI excerpts for newsletter summaries using Gemini.

**Invoke:**
```bash
curl -X POST https://[project-ref].supabase.co/functions/v1/generate-newsletter-summary \
  -H "Authorization: Bearer [anon-key]" \
  -H "Content-Type: application/json" \
  -d '{"post_id": 1}'
```

### preview-newsletter-content

Server-side HTML processing for email preview.

### track-open

Custom tracking pixel for newsletter opens (replaces SendGrid open tracking).

### newsletter-webhook

Handles SendGrid events (clicks, bounces, unsubscribes).

### process-notification-batches

Sends batched notification emails for opens/clicks (runs hourly via pg_cron, or manually via "Process Now" button in admin dashboard).

### notify-domain

Syncs mirror domain configurations to Vercel Edge Config for <1ms routing. Called by fl-server-site after a domain is verified, or triggered by database triggers when `domains.vercel_verified` changes.

**Flow:**
1. Domain verified in Vercel → `vercel_verified=true` in `domains` table
2. Database trigger fires → calls `notify-domain` edge function
3. Function reads from `domains` table → syncs to Vercel Edge Config
4. Middleware uses Edge Config for instant domain lookups

**Invoke:**
```bash
curl -X POST https://[project-ref].supabase.co/functions/v1/notify-domain \
  -H "Authorization: Bearer [domain-notify-secret]" \
  -H "Content-Type: application/json" \
  -d '{"domain": "example.com"}'
```

**Parameters:**
- `domain: string` - Specific domain to sync, or `"all"` to sync all verified domains

**Required Secrets:**
- `DOMAIN_NOTIFY_SECRET` - Auth token for this function
- `VERCEL_TOKEN` - Vercel API token
- `EDGE_CONFIG_ID` - Vercel Edge Config ID

## Shared Modules

### Email Template System (`_shared/`)

Centralized email templating with brand-specific styling. All notification emails use this shared system.

**Files:**
- `email-brand-config.ts` - ⚠️ AUTO-GENERATED from Supabase `email_brand_config` (via `npm run build`)
- `email-template.ts` - Shared template builder (`buildEmailHtml()`, `escapeHtml()`, `formatDateTime()`)
- `constants.ts` - Shared constants (`EMAIL_LABELS`, `TEST_EMAIL`, `isTestRequest()`)

**Supported Brands:**

| Brand | Domain | Subject Prefix |
|-------|--------|----------------|
| `franklisk` | FrankLisk.com | `[FrankLisk.com]` |
| `seahawks` | FuckTheSeahawks.com | `[FuckTheSeahawks.com]` |
| `rsvp` | rsvp.franklisk.com | `[RSVP]` |
| `system` | System alerts | `[System]` |
| `summersavefile` | SummerSaveFile.com | `[SummerSaveFile.com]` |

**Usage:**
```typescript
import { buildEmailHtml, getFromHeader, getSubjectPrefix } from '../_shared/email-template.ts'

const html = buildEmailHtml({
    brand: 'franklisk',
    title: 'New Contact Form Submission',
    subtitle: 'FrankLisk.com',
    bodyHtml: '<p>Your content here</p>',
    preheaderText: 'Preview text for email clients'
})

const from = getFromHeader('franklisk')  // "Mail Bot <email@domain.com>"
const prefix = getSubjectPrefix('franklisk')  // "[FrankLisk.com]"
```

**Template Features:**
- Dark mode support (`@media (prefers-color-scheme: dark)`)
- Mobile responsive (`@media (max-width: 600px)`)
- Table-based layout for email client compatibility
- XSS prevention via `escapeHtml()`
- Optional banner image or text header

**To Update Brand Config:**
1. Edit `email_brand_config` in Supabase `app_settings`
2. Run `npm run build`
3. Commit regenerated `_shared/email-brand-config.ts`

## SQL Files

```
supabase/
├── migrations/
│   └── 20251215_newsletter_schema.sql  # Newsletter tables and functions
├── schema/
│   ├── seahawks-schema.sql         # Posts and memory tables
│   ├── seahawks-comments-schema.sql # Comments table
│   └── seahawks-category-tracking.sql # Category rotation logic
├── config/
│   └── sports-blog-config.sql       # Blog configuration (models, prompts)
└── cron/
    ├── seahawks-cron.sql            # Post generation scheduling
    └── wordpress-sync-cron.sql      # WordPress sync scheduling
```

## Secrets and Deployment

See [`CLAUDE.md`](../CLAUDE.md) for:
- Required secrets by function
- Deployment commands
- Health check verification

## Row Level Security (RLS)

All tables have RLS enabled with a 5-tier access model:

| Tier | Access | Tables |
|------|--------|--------|
| **1a** | Public read, authenticated write | newsletter_subscribers, newsletter_sends (dashboard management) |
| **1b** | Public read, edge function write | newsletter_opens, newsletter_clicks, notification_queue (tracking via service role) |
| **2** | Public read, anon insert/update | visitor_sessions, click_events |
| **3** | Anon read (filtered), authenticated all | seahawks_posts (visible=true), blog_posts, quotes (active=true) |
| **4** | Public read, authenticated write | seahawks_posts_history, seahawks_memory, blog_comments, quote_settings, newsletter_summaries, scraping_jobs, page_views, visitor_log_events, visitor_log_snapshots, quote_rotation_history, author_name_mappings, data_source_updates |
| **5** | Controlled anon access | seahawks_comments (public read, anon insert/update), escape_fund (public read, anon update), user_banner_text (public read, anon insert), app_settings (public read) |

**Dashboard access:** Uses anon key for reads. Supabase Auth login required for writes (email allowlist in `stats/js/auth.js`).

**Edge functions:** Use service role key which bypasses RLS.

## Newsletter System

**Open Tracking**: Custom tracking pixel (SendGrid was unreliable)
- Each email gets unique pixel URL with `send_id` + encoded `email`
- `track-open` logs the event, `process-notification-batches` sends aggregated notifications
- Limitations: Gmail caches images (misses repeats), Apple Mail may pre-load (false positives), ~40-60% accuracy

**Sender Identity**: `Serenity Falloughs <restore@summersavefile.com>`, reply-to: `vault@summersavefile.com`

## Local Development

```bash
supabase start           # Start local DB (requires Docker)
supabase functions serve # Serve functions locally
supabase functions logs generate-seahawks-post  # View logs
```
