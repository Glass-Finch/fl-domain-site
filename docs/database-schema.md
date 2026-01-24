# Database Schema Reference

Complete column-level documentation for all Supabase tables.

## Table of Contents

- [Analytics](#analytics)
- [Visitor Logs](#visitor-logs)
- [WordPress Blog](#wordpress-blog)
- [Seahawks AI Blog](#seahawks-ai-blog)
- [Newsletter](#newsletter)
- [Quotes & Banners](#quotes--banners)
- [Configuration](#configuration)
- [Views](#views)
- [Functions](#functions)

---

## Analytics

### visitor_sessions

Tracks visitor sessions with device fingerprinting and geolocation.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `session_id` | TEXT | Unique session identifier |
| `ip_address` | INET | IPv4/IPv6 address |
| `user_agent` | TEXT | Full user agent string |
| `device_type` | TEXT | `mobile`, `tablet`, or `desktop` |
| `browser` | TEXT | Browser name/version |
| `operating_system` | TEXT | OS name |
| `screen_resolution` | TEXT | e.g., "375x667" |
| `language` | TEXT | Browser language |
| `timezone` | TEXT | e.g., "America/Los_Angeles" |
| `country` | TEXT | Geo: country |
| `region` | TEXT | Geo: state/region |
| `city` | TEXT | Geo: city |
| `referrer` | TEXT | Traffic source |
| `landing_page` | TEXT | First page visited |
| `is_returning_visitor` | BOOLEAN | Repeat visitor flag |
| `connection_label` | TEXT | `home`, `work`, or `mobile` |
| `device_label` | TEXT | Manual label (e.g., "Frank") |
| `session_start` | TIMESTAMPTZ | Session start time |
| `session_end` | TIMESTAMPTZ | Session end time |
| `total_time_seconds` | INTEGER | Session duration |
| `page_views` | INTEGER | Pages viewed in session |
| `created_at` | TIMESTAMPTZ | Record creation |
| `updated_at` | TIMESTAMPTZ | Last update |

### page_views

Individual page view events within sessions.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `session_id` | TEXT | FK → visitor_sessions.session_id |
| `page_url` | TEXT | URL visited |
| `page_title` | TEXT | Page title |
| `timestamp` | TIMESTAMPTZ | When viewed |
| `time_on_page` | INTEGER | Seconds on page |
| `created_at` | TIMESTAMPTZ | Record creation |

### click_events

Click and interaction tracking.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `session_id` | TEXT | FK → visitor_sessions.session_id |
| `element_type` | TEXT | Type of element clicked |
| `element_text` | TEXT | Text content of element |
| `element_url` | TEXT | URL if applicable |
| `click_position` | JSONB | {x, y} coordinates |
| `timestamp` | TIMESTAMPTZ | When clicked |
| `created_at` | TIMESTAMPTZ | Record creation |

---

## Visitor Logs

### visitor_log_snapshots

Metadata for uploaded CSV visitor logs.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `snapshot_name` | TEXT | Optional display name |
| `file_name` | TEXT | Original filename |
| `uploaded_at` | TIMESTAMPTZ | Upload time |
| `latest_activity_timestamp` | TIMESTAMPTZ | Most recent event |
| `date_range_start` | DATE | Earliest event date |
| `date_range_end` | DATE | Latest event date |
| `total_events` | INTEGER | Total rows in CSV |
| `events_added` | INTEGER | New events imported |
| `events_skipped` | INTEGER | Duplicates skipped |
| `unique_pages` | INTEGER | Distinct URLs |
| `session_count` | INTEGER | Sessions detected |
| `device_label` | TEXT | Optional device tag |
| `created_at` | TIMESTAMPTZ | Record creation |

### visitor_log_events

Individual page visit events from CSV imports.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `snapshot_id` | UUID | FK → visitor_log_snapshots.id |
| `matched_session_id` | TEXT | Session ID(s) from device matching (no FK, may contain comma-separated IDs for overlaps) |
| `timestamp` | TIMESTAMPTZ | Event timestamp |
| `referral_url` | TEXT | Traffic source |
| `landed_title` | TEXT | Page title |
| `landed_url` | TEXT | Page URL |
| `date` | DATE | Event date |
| `session_number` | INTEGER | Computed session ID |
| `device_label` | TEXT | Device tag (Frank, Cat, etc.) |
| `created_at` | TIMESTAMPTZ | Record creation |

**Unique constraint:** `(snapshot_id, timestamp, landed_url)`

**FK constraint:** `fk_visitor_log_events_session` → `visitor_sessions(session_id)` ON DELETE SET NULL

---

## WordPress Blog

### blog_posts

Posts imported from WordPress RSS feed.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `post_id` | INTEGER | WordPress post ID (unique) |
| `title` | TEXT | Post title |
| `url` | TEXT | Original URL |
| `author` | TEXT | Author name |
| `published_at` | TIMESTAMPTZ | Publish date |
| `content` | TEXT | Full HTML content |
| `excerpt` | TEXT | Post excerpt |
| `categories` | TEXT[] | Category array |
| `comment_count` | INTEGER | Number of comments |
| `featured_image_url` | TEXT | Hero image URL |
| `created_at` | TIMESTAMPTZ | Record creation |
| `updated_at` | TIMESTAMPTZ | Last update |

### blog_comments

Comments scraped from WordPress posts.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `comment_id` | INTEGER | WordPress comment ID |
| `post_id` | INTEGER | FK → blog_posts.post_id |
| `post_url` | TEXT | Post URL |
| `author_name` | TEXT | Commenter name |
| `comment_text` | TEXT | Comment content |
| `comment_date` | TIMESTAMPTZ | When posted |
| `parent_comment_id` | INTEGER | Reply parent |
| `is_maki` | BOOLEAN | Identified as Maki |
| `is_frank` | BOOLEAN | Identified as Frank |
| `scraped_at` | TIMESTAMPTZ | When scraped |
| `updated_at` | TIMESTAMPTZ | Last update |

**Unique constraint:** `(comment_id, post_url)`

### author_name_mappings

Maps author names to known identities.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `author_name` | TEXT | Name to match (unique) |
| `person_type` | TEXT | `maki`, `frank`, or `other` |
| `notes` | TEXT | Optional notes |
| `created_at` | TIMESTAMPTZ | Record creation |

### scraping_jobs

Tracks WordPress scraping job progress.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `job_type` | TEXT | `wordpress_posts` or `wordpress_comments` |
| `status` | TEXT | `pending`, `processing`, `completed`, `failed` |
| `total_items` | INTEGER | Total to process |
| `processed_items` | INTEGER | Processed count |
| `successful_items` | INTEGER | Success count |
| `failed_items` | INTEGER | Failure count |
| `error_message` | TEXT | Error details |
| `started_at` | TIMESTAMPTZ | Job start |
| `completed_at` | TIMESTAMPTZ | Job completion |

---

## Seahawks AI Blog

### seahawks_posts

Auto-generated blog posts from AI pipeline.

| Column | Type | Description |
|--------|------|-------------|
| `id` | SERIAL | Primary key |
| `title` | TEXT | Post title |
| `slug` | TEXT | URL slug (unique) |
| `preview` | TEXT | Preview/excerpt text |
| `content` | TEXT | Full HTML content |
| `featured_media` | JSONB | {url, alt, caption} |
| `embedded_media` | JSONB[] | Array of media objects |
| `published_at` | TIMESTAMPTZ | Publish date |
| `created_at` | TIMESTAMPTZ | Record creation |
| `updated_at` | TIMESTAMPTZ | Last update |
| `source_urls` | TEXT[] | News article sources |
| `generation_metadata` | JSONB | Pipeline info, models used |
| `visible` | BOOLEAN | Published/hidden flag |
| `version` | INTEGER | Version number |

### seahawks_posts_history

Version history for posts (auto-populated by trigger).

| Column | Type | Description |
|--------|------|-------------|
| `id` | SERIAL | Primary key |
| `post_id` | INTEGER | FK → seahawks_posts.id |
| `version` | INTEGER | Version at time of archive |
| `title` | TEXT | Archived title |
| `content` | TEXT | Archived content |
| `preview` | TEXT | Archived preview |
| `source_urls` | JSONB | Archived sources |
| `generation_metadata` | JSONB | Archived metadata |
| `featured_media` | JSONB | Archived media |
| `embedded_media` | JSONB | Archived embedded media |
| `changed_at` | TIMESTAMPTZ | When archived |
| `changed_by` | TEXT | Who/what made change |

### seahawks_memory

Extracted content to prevent AI repetition.

| Column | Type | Description |
|--------|------|-------------|
| `id` | SERIAL | Primary key |
| `type` | TEXT | `joke`, `metaphor`, or `signoff` |
| `content` | TEXT | The extracted text |
| `post_id` | INTEGER | FK → seahawks_posts.id |
| `created_at` | TIMESTAMPTZ | When extracted |

### seahawks_comments

Contact form (public) + private chat (Frank only).

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `name` | TEXT | Commenter name |
| `email` | TEXT | Commenter email |
| `message` | TEXT | Comment text |
| `is_frank` | BOOLEAN | Submitted from Maki mode |
| `self_destruct` | BOOLEAN | Ephemeral message flag |
| `self_destructed` | BOOLEAN | Has been hidden |
| `visible_until` | TIMESTAMPTZ | Auto-hide timestamp |
| `created_at` | TIMESTAMPTZ | When posted |
| `local_time` | TEXT | User's local time string |
| `timezone` | TEXT | User's timezone |
| `user_agent` | TEXT | Full user agent |
| `browser` | TEXT | Parsed browser |
| `os` | TEXT | Operating system |
| `device_type` | TEXT | desktop/mobile/tablet |
| `screen_resolution` | TEXT | e.g., "1920x1080" |
| `language` | TEXT | Browser language |
| `ip_address` | INET | IPv4/IPv6 |
| `country` | TEXT | Geo: country |
| `region` | TEXT | Geo: state/region |
| `city` | TEXT | Geo: city |
| `is_read` | BOOLEAN | Read tracking |
| `referrer` | TEXT | Traffic source |
| `page_url` | TEXT | Which page |
| `original_message` | TEXT | Pre-edit message |
| `edited_at` | TIMESTAMPTZ | Last edit time |
| `is_deleted` | BOOLEAN | Soft delete flag |

---

## Newsletter

### newsletter_subscribers

Email list with rate limiting.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `email` | TEXT | Email address (unique) |
| `name` | TEXT | Subscriber name |
| `added_at` | TIMESTAMPTZ | When subscribed |
| `is_active` | BOOLEAN | Active status |
| `last_email_sent_at` | TIMESTAMPTZ | For rate limiting |

### newsletter_sends

Send history with tracking stats.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `post_id` | INTEGER | FK → blog_posts.post_id |
| `format` | TEXT | `full` or `summary` |
| `subject` | TEXT | Email subject |
| `recipient_count` | INTEGER | Number sent to |
| `scheduled_for` | TIMESTAMPTZ | Scheduled send time |
| `sent_at` | TIMESTAMPTZ | Actual send time |
| `status` | TEXT | `pending`, `scheduled`, `sent`, `failed` |
| `opens` | INTEGER | Open count |
| `clicks` | INTEGER | Click count |
| `sendgrid_batch_id` | TEXT | SendGrid batch ID |
| `html_content` | TEXT | Full HTML sent |
| `recipients` | JSONB | Array of recipient emails |
| `created_at` | TIMESTAMPTZ | Record creation |

### newsletter_summaries

Cached AI-generated summaries.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `post_id` | INTEGER | FK → blog_posts.post_id (unique) |
| `summary_text` | TEXT | Generated summary HTML |
| `generated_at` | TIMESTAMPTZ | When generated |

### newsletter_opens

Individual open events from custom tracking pixel.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `email` | TEXT | FK → newsletter_subscribers.email |
| `send_id` | UUID | FK → newsletter_sends.id |
| `opened_at` | TIMESTAMPTZ | When opened |
| `user_agent` | TEXT | Email client |
| `ip_address` | TEXT | Opener's IP |
| `sg_event_id` | TEXT | Deduplication key (unique) |
| `sg_timestamp` | TIMESTAMPTZ | Original event timestamp |

**FK constraint:** `fk_newsletter_opens_email` → `newsletter_subscribers(email)` ON DELETE CASCADE

### newsletter_clicks

Individual click events from SendGrid webhook.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `email` | TEXT | FK → newsletter_subscribers.email |
| `send_id` | UUID | FK → newsletter_sends.id |
| `url` | TEXT | Clicked URL |
| `clicked_at` | TIMESTAMPTZ | When clicked |
| `user_agent` | TEXT | Browser/client |
| `ip_address` | TEXT | Clicker's IP |
| `sg_event_id` | TEXT | Deduplication key (unique) |
| `sg_timestamp` | TIMESTAMPTZ | Original event timestamp |

**FK constraint:** `fk_newsletter_clicks_email` → `newsletter_subscribers(email)` ON DELETE CASCADE

### notification_queue

Queued events for batch notification emails.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `event_type` | TEXT | `open` or `click` |
| `email` | TEXT | Recipient email |
| `send_id` | UUID | FK → newsletter_sends.id |
| `url` | TEXT | For click events only |
| `event_time` | TIMESTAMPTZ | When event occurred |
| `created_at` | TIMESTAMPTZ | When queued |

---

## Quotes & Banners

### quotes

Banner quote library (supports template variables).

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `text` | TEXT | Quote text (supports `{{total_amount}}`, `{{cat_contribution}}`) |
| `author` | TEXT | Attribution |
| `type` | TEXT | `quote` or `notification` |
| `start_date` | DATE | Display start (optional) |
| `end_date` | DATE | Display end (optional) |
| `active` | BOOLEAN | Enabled flag |
| `created_at` | TIMESTAMPTZ | Record creation |
| `updated_at` | TIMESTAMPTZ | Last update |

### quote_settings

Current quote tracking (singleton table).

| Column | Type | Description |
|--------|------|-------------|
| `id` | INTEGER | Always 1 (constrained) |
| `current_quote_id` | UUID | FK → quotes.id |
| `last_updated` | TIMESTAMPTZ | Last rotation |

### quote_rotation_history

Quote rotation log.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `quote_id` | UUID | FK → quotes.id |
| `previous_quote_id` | UUID | FK → quotes.id (nullable) |
| `rotated_at` | TIMESTAMPTZ | When rotated |
| `rotated_by` | TEXT | `auto` or manual |

**FK constraint:** `fk_rotation_previous_quote` → `quotes(id)` ON DELETE SET NULL

### user_banner_text

User-edited banner messages (24hr TTL).

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `text` | TEXT | Message text |
| `author` | TEXT | Who wrote it |
| `ip_address` | TEXT | Submitter IP |
| `country` | TEXT | Geo: country |
| `region` | TEXT | Geo: state/region |
| `city` | TEXT | Geo: city |
| `created_at` | TIMESTAMPTZ | When created |

---

## Configuration

### app_settings

Key-value configuration storage.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `setting_key` | TEXT | Setting name (unique) |
| `setting_value` | JSONB | Setting data |
| `updated_at` | TIMESTAMPTZ | Last update |

**Known keys:**
- `iframe_urls` - Device routing URLs
- `sports_blog_config` - AI blog pipeline config
- `newsletter_config` - Newsletter sender settings

### escape_fund

Escape fund totals (singleton table).

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `total_amount` | INTEGER | Current total (cents) |
| `cat_contribution` | INTEGER | Cat's contribution |
| `last_updated` | TIMESTAMPTZ | Last update |
| `last_cat_session_id` | UUID | FK → visitor_sessions.id (nullable) |

**FK constraint:** `fk_escape_fund_session` → `visitor_sessions(id)` ON DELETE SET NULL

### frank_comments

Visitor time tracking comments.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `comment_timestamp` | TIMESTAMPTZ | When posted (unique) |
| `comment_text` | TEXT | Comment content |
| `post_url` | TEXT | Which post |
| `date` | DATE | Comment date |
| `created_at` | TIMESTAMPTZ | Record creation |
| `updated_at` | TIMESTAMPTZ | Last update |

### data_source_updates

Tracks data source freshness.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `source_name` | TEXT | `blog_posts`, `blog_comments`, `frank_comments`, `visitor_logs` |
| `last_updated` | TIMESTAMPTZ | Last sync |
| `status` | TEXT | Status message |
| `record_count` | INTEGER | Total records |
| `metadata` | JSONB | Additional info |
| `updated_at` | TIMESTAMPTZ | Last update |

---

## Views

| View | Purpose | File |
|------|---------|------|
| `current_banner_display` | Priority-ordered current banner (user edit > notification > quote) | core.sql |
| `user_banner_history` | All user banner edits with active status | core.sql |
| `daily_visitor_stats` | Daily visitor aggregates (30 days) | core.sql |
| `top_pages` | Most viewed pages (30 days) | core.sql |
| `visitor_geography` | Geographic distribution (30 days) | core.sql |
| `device_browser_stats` | Device/browser breakdown (30 days) | core.sql |
| `top_clicks` | Most clicked elements (30 days) | core.sql |
| `active_quotes` | Active quotes only | core.sql |
| `active_notifications` | Active notifications in date range | core.sql |
| `seahawks_category_distribution` | Blog category distribution vs targets | blog.sql |

---

## Functions

### Utility Functions

| Function | Purpose | File |
|----------|---------|------|
| `update_updated_at_column()` | Trigger: auto-update `updated_at` | core.sql |
| `deduplicate_snapshot_events(snapshot_id)` | Remove duplicate visitor log events | core.sql |
| `correct_click_event_timezones()` | Fix CT→PT timezone offsets | core.sql |
| `recalculate_session_times()` | Recalculate session end times | core.sql |

### Blog Functions

| Function | Purpose | File |
|----------|---------|------|
| `seahawks_posts_versioning()` | Trigger: auto-archive post versions | blog.sql |
| `set_comment_visibility()` | Trigger: set self-destruct timer | blog.sql |
| `mark_expired_comments()` | Mark expired self-destruct comments | blog.sql |
| `invoke_seahawks_post_generation()` | Cron wrapper: trigger AI post generation | blog.sql |
| `invoke_wordpress_sync()` | Cron wrapper: trigger WordPress sync | blog.sql |
| `pick_next_category()` | Select next blog category based on distribution | blog.sql |

### Newsletter Functions

| Function | Purpose | File |
|----------|---------|------|
| `increment_newsletter_opens(count)` | Increment opens on latest send | newsletter.sql |
| `increment_newsletter_clicks(count)` | Increment clicks on latest send | newsletter.sql |
| `delete_newsletter_send(send_id)` | Atomic deletion of send + associated records | newsletter.sql |
| `invoke_notification_batch_processor()` | Cron wrapper: trigger batch notification edge function | newsletter.sql |

---

## Cron Jobs (pg_cron)

| Job | Schedule | Function | File |
|-----|----------|----------|------|
| `generate-seahawks-post` | `10 2,8,14,20 * * *` (every 6h) | `invoke_seahawks_post_generation()` | blog.sql |
| `sync-wordpress-posts` | `0,20,40 * * * *` (every 20m) | `invoke_wordpress_sync()` | blog.sql |
| `process-notification-batches` | `0 * * * *` (hourly) | `invoke_notification_batch_processor()` | newsletter.sql |

---

## Schema Files

Schema files are located in `supabase/sql/` and must be run in order:

| Order | File | Site | Tables |
|-------|------|------|--------|
| 1 | `core.sql` | Shared | Analytics, visitor logs, quotes, app_settings (12) |
| 2 | `portfolio.sql` | franklisk.com | portfolio_contacts (1) |
| 3 | `rsvp.sql` | rsvp.franklisk.com | rsvp_responses (1) |
| 4 | `blog.sql` | fucktheseahawks.com | Seahawks + WordPress sync (9) |
| 5 | `newsletter.sql` | summersavefile.com | Newsletter system (6) |

**Total: 29 tables across 5 files**

Note: `supabase/migrations/*.sql` contains historical incremental changes.
