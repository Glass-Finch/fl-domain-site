# Newsletter System

Email newsletter platform for sending blog posts to subscribers via SendGrid with AI summaries, open/click tracking, and batch notifications.

## Quick Reference

### Sending a Newsletter

1. Go to `/stats/` → Newsletter tab
2. Click **Preview** on a post
3. Edit subject, tagline, intro text
4. Choose format: **Full** (entire post) or **Summary** (AI excerpt)
5. Optional: Set schedule for future send
6. Click **Send Test** to verify, then **Send to All**

### Edge Functions

| Function | Purpose |
|----------|---------|
| `send-newsletter` | Send post to subscribers via SendGrid |
| `generate-newsletter-summary` | AI excerpt (Gemini 3.5 Pro, 500-750 words) |
| `preview-newsletter-content` | Generate preview HTML |
| `track-open` | Custom tracking pixel endpoint |
| `newsletter-webhook` | SendGrid click/bounce events |
| `process-notification-batches` | Hourly digest of opens/clicks to admin |
| `delete-newsletter-send` | Atomic deletion of send + related records |

### Database Tables

| Table | Purpose |
|-------|---------|
| `newsletter_subscribers` | Email list (active/inactive status) |
| `newsletter_sends` | Send history with status, recipients, metrics |
| `newsletter_summaries` | Cached AI summaries per post |
| `newsletter_opens` | Individual open events |
| `newsletter_clicks` | Individual click events |
| `notification_queue` | Pending events for batch digest |

## Features

### Tracking

- **Opens**: Custom pixel (more reliable than SendGrid's)
- **Clicks**: SendGrid webhook with ECDSA signature verification
- **Dashboard**: Real-time updates via Supabase realtime subscription
- **Activity Log**: Filterable, sortable, exportable to CSV

### Scheduling

- Set future send time in dashboard
- SendGrid handles actual delivery at scheduled time
- Dashboard polls every 2 minutes to update status to "sent"
- See #347 for planned webhook-based status updates

### Rate Limiting

- Max 1 email per subscriber per hour (configurable)
- Applied at send time, not queueing
- Test sends bypass rate limiting

### Email Template

```
┌─────────────────────────────────────┐
│  [Banner Image - optional]          │
├─────────────────────────────────────┤
│  Notification Tagline (teal)        │
├─────────────────────────────────────┤
│  Intro Text (gray)                  │
├─────────────────────────────────────┤
│  Post Content or Summary            │
│                                     │
│  [Read More Button]                 │
├─────────────────────────────────────┤
│  Footer (address, unsubscribe)      │
│  [Tracking Pixel]                   │
└─────────────────────────────────────┘
```

## Configuration

Settings stored in `app_settings` table, key `newsletter_config`:

| Setting | Purpose |
|---------|---------|
| `from_name`, `from_email` | Sender identity |
| `reply_to` | Reply-to address |
| `subject_prefix` | Prepended to all subjects |
| `notification_tagline` | Teal header section text |
| `default_intro_text` | Gray intro section text |
| `summary_min_words`, `summary_max_words` | AI summary length |
| `test_email` | Test send recipient |
| `notification_email` | Batch digest recipient |
| `rate_limit_minutes` | Min time between emails (default: 60) |

## Deployment

### Deploy Functions

```bash
# Standard functions
npx supabase functions deploy send-newsletter
npx supabase functions deploy generate-newsletter-summary
npx supabase functions deploy preview-newsletter-content
npx supabase functions deploy process-notification-batches
npx supabase functions deploy delete-newsletter-send

# Webhook functions (no JWT verification)
npx supabase functions deploy track-open --no-verify-jwt
npx supabase functions deploy newsletter-webhook --no-verify-jwt
```

### Required Secrets

```bash
npx supabase secrets set SENDGRID_API_KEY=xxx
npx supabase secrets set SENDGRID_WEBHOOK_VERIFICATION_KEY=xxx
npx supabase secrets set GOOGLE_API_KEY=xxx
npx supabase secrets set RESEND_API_KEY=xxx
```

### SendGrid Webhook Setup

URL: `https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/newsletter-webhook`

Enable events: Click, Delivered, Bounce, Unsubscribe

## Dashboard Features

### Subscribers Section
- Add/remove subscribers
- View subscriber count
- Soft delete (is_active = false)

### Posts Section
- 20 most recent posts
- "Sent" badge shows last send date
- Preview button opens send modal

### Send History Section
- 10 most recent sends
- Expand for recipient details + open status
- Delete button (atomic deletion)

### Activity Log
- Filter by: event type (opens/clicks), date range, email
- Sort by: type, email, timestamp
- Export all filtered results to CSV
- Real-time updates

## Testing

```bash
# Start local Supabase
supabase start
supabase functions serve

# Run Deno tests
deno test --allow-all supabase/functions/tests/newsletter-webhook_test.ts
deno test --allow-all supabase/functions/tests/preview-newsletter-content_test.ts
```

## Cron Jobs

| Job | Schedule | Purpose |
|-----|----------|---------|
| `process-notification-batches` | Every hour | Send digest of opens/clicks to admin |

## Related Issues

- #346 - Scheduled sends auto-update (polling solution)
- #347 - SendGrid Delivered webhook for real-time status
