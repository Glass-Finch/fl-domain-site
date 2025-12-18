# Newsletter System

Email newsletter for WordPress blog posts via SendGrid.

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────┐
│  Admin UI       │────▶│  Edge Functions  │────▶│  SendGrid   │
│  (stats/js/     │     │                  │     │             │
│   newsletter.js)│     │  send-newsletter │     │  Email API  │
└─────────────────┘     └──────────────────┘     └─────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │   Supabase DB    │
                        │                  │
                        │  - subscribers   │
                        │  - sends         │
                        │  - opens/clicks  │
                        └──────────────────┘
```

## What It Does

1. **Subscriber Management** - Manual subscriber input via admin dashboard
2. **Two Email Formats**:
   - **Full HTML** - Complete WordPress post content
   - **AI Summary** - Gemini generates 500-750 word excerpt
3. **Scheduling** - Send immediately or schedule for later
4. **Tracking** - Custom open pixel + SendGrid click tracking

## Edge Functions

| Function | Purpose |
|----------|---------|
| `send-newsletter` | Main send function - calls SendGrid API |
| `generate-newsletter-summary` | Gemini AI generates post excerpt |
| `preview-newsletter-content` | Server-side HTML processing |
| `track-open` | Custom 1x1 pixel for open tracking |
| `newsletter-webhook` | Handles SendGrid events |
| `process-notification-batches` | Batched notification emails (cron/manual) |

## Database Tables

| Table | Purpose |
|-------|---------|
| `newsletter_subscribers` | Email list with rate limiting |
| `newsletter_sends` | Send history with stats |
| `newsletter_summaries` | Cached AI summaries |
| `newsletter_opens` | Individual open events |
| `newsletter_clicks` | Individual click events |
| `notification_queue` | Queued events for batch notifications |

## Config

Stored in `app_settings` key `newsletter_config`:

```json
{
  "from_name": "Serenity Falloughs",
  "from_email": "restore@summersavefile.com",
  "reply_to": "vault@summersavefile.com",
  "test_email": "test@example.com",
  "subject_prefix": "Chapter Unlocked:",
  "summary_min_words": 500,
  "summary_max_words": 750,
  "rate_limit_minutes": 60
}
```

## Open Tracking

SendGrid's open tracking was unreliable, so we use a custom tracking pixel:

1. Each email includes a unique tracking pixel URL
2. URL contains `send_id` + encoded `email`
3. `track-open` function logs the open and queues notification
4. `process-notification-batches` sends aggregated emails hourly (or via "Process Now" button)
5. Pixel returns 1x1 transparent GIF

**Limitations:**
- Gmail caches images (repeated opens not tracked)
- Apple Mail may pre-load (false positives)
- ~40-60% accuracy typical

## Sender Identity

| Field | Value |
|-------|-------|
| From Name | Serenity Falloughs |
| From Email | restore@summersavefile.com |
| Reply To | vault@summersavefile.com |

## Required Secrets

```
SENDGRID_API_KEY                   # Email sending
SENDGRID_WEBHOOK_VERIFICATION_KEY  # Webhook signature verification (required)
RESEND_API_KEY                     # Open notifications
GOOGLE_API_KEY                     # AI summaries (Gemini)
NOTIFICATION_EMAIL                 # Email recipient for alerts
```
