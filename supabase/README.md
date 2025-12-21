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

## Database Schema

### Tables

**seahawks_posts** - Blog posts
```sql
id, title, slug, preview, content, featured_media, embedded_media[],
published_at, created_at, source_urls[], generation_metadata
```

**seahawks_memory** - Tracks jokes/metaphors/sign-offs to avoid repetition
```sql
id, type ('joke'|'metaphor'|'signoff'), content, post_id, created_at
```

**app_settings** - Configuration storage
```sql
setting_key, setting_value (JSONB)
```

**newsletter_subscribers** - Email list
```sql
id, email, name, added_at, is_active, last_email_sent_at
```

**newsletter_sends** - Send history
```sql
id, post_id, format, subject, recipient_count, scheduled_for, sent_at,
status, opens, clicks, sendgrid_batch_id, html_content, recipients, created_at
```

**newsletter_summaries** - Cached AI summaries
```sql
id, post_id, summary_text, generated_at
```

**newsletter_opens** / **newsletter_clicks** - Tracking events
```sql
id, email, send_id, opened_at/clicked_at, user_agent, ip_address, sg_event_id, sg_timestamp
```

**notification_queue** - Queued events for batch notifications
```sql
id, event_type ('open'|'click'), email, send_id, url, created_at
```

### SQL Files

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

## Configuration

Model configuration is stored in `app_settings` under key `sports_blog_config`:

```json
{
  "seahawks": {
    "generation": {
      "models": {
        "topicSelection": "claude-sonnet-4-5-20250929",
        "draft": "gemini-2.5-pro",
        "editor": "claude-sonnet-4-5-20250929",
        "qa": "gemini-2.5-pro",
        "gifQuery": "claude-sonnet-4-5-20250929",
        "imageCaption": "gemini-2.5-pro"
      }
    }
  }
}
```

## Required Secrets

Set via `supabase secrets set`:

```
# AI & Content Generation
ANTHROPIC_API_KEY
GOOGLE_API_KEY
TAVILY_API_KEY
GIPHY_API_KEY

# Newsletter
SENDGRID_API_KEY
SENDGRID_WEBHOOK_VERIFICATION_KEY  # Required - webhook signature verification
RESEND_API_KEY                     # For open notifications
NOTIFICATION_EMAIL                 # Email recipient for alerts
```

## Deployment

```bash
# Deploy blog functions
supabase functions deploy generate-seahawks-post --no-verify-jwt
supabase functions deploy batch-qa-posts --no-verify-jwt

# Deploy newsletter functions
supabase functions deploy send-newsletter
supabase functions deploy generate-newsletter-summary
supabase functions deploy preview-newsletter-content
supabase functions deploy track-open --no-verify-jwt
supabase functions deploy newsletter-webhook --no-verify-jwt

# Run SQL (via dashboard or psql) in order:
# 1. schema/seahawks-schema.sql (creates tables)
# 2. schema/seahawks-comments-schema.sql
# 3. schema/seahawks-category-tracking.sql
# 4. config/sports-blog-config.sql (sets config)
# 5. cron/seahawks-cron.sql (optional - for scheduling)
```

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

## Local Development

```bash
# Serve locally (requires Docker)
supabase start
supabase functions serve

# View logs
supabase functions logs generate-seahawks-post
```
