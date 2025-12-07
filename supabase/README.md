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

### SQL Files

```
supabase/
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
ANTHROPIC_API_KEY
GOOGLE_API_KEY
TAVILY_API_KEY
GIPHY_API_KEY
```

## Deployment

```bash
# Deploy functions
supabase functions deploy generate-seahawks-post --no-verify-jwt
supabase functions deploy batch-qa-posts --no-verify-jwt

# Run SQL (via dashboard or psql) in order:
# 1. schema/seahawks-schema.sql (creates tables)
# 2. schema/seahawks-comments-schema.sql
# 3. schema/seahawks-category-tracking.sql
# 4. config/sports-blog-config.sql (sets config)
# 5. cron/seahawks-cron.sql (optional - for scheduling)
```

## Local Development

```bash
# Serve locally (requires Docker)
supabase start
supabase functions serve

# View logs
supabase functions logs generate-seahawks-post
```
