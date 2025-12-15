# Seahawks Blog

AI-powered sports blog written by "Maqqi" (Roger the Alien disguised as a woman blogger, Seahawks-hating Atlanta Falcons superfan). Posts generate automatically every 6 hours using a multi-model pipeline: Gemini for drafting/QA, Claude for editing/topic selection, Tavily for news, and GIPHY for reaction GIFs.

## Dual-Mode System

The blog supports two modes, switchable via a hidden toggle (only visible to Frank):

### Maqqi Mode (Default)
- Public-facing sports blog with auto-generated Seahawks hate posts
- Contact form submits to database (one-way communication)
- Author displays as "Maqqi" with alien persona

### Maki Mode (Frank Only)
- Private view with different persona (Maki)
- Shows private comments/chat between Frank and Maki
- Comments can be created, edited, and deleted
- Self-destruct option for ephemeral messages (auto-expire in 24h)
- Different author photo, tagline, and sidebar background

## Device Detection

Toggle visibility is controlled by device fingerprinting (iOS version matching):
- **Configs stored in**: Supabase `app_settings` table (key: `iframe_urls`)
- **Fallback defaults**: `js/supabase-config.js` → `DEVICE_DEFAULTS`
- **Matching logic**: iOS version only (screen optional for stricter matching)
- Uses shared `isFrank()` / `isCat()` functions from `js/conditional-iframe.js`

## Files

```
updates/
├── index.html          # Homepage with posts and comment section
├── app.js              # Main application (CRUD, modes, UI)
├── utils.js            # Shared helpers (device detection, location)
├── config.js           # Supabase credentials, mode configs, UI strings
├── styles.css          # Dark theme, responsive, mode-specific styles
├── images/
│   ├── maqqi.png       # Maqqi Mode avatar
│   ├── maki.png        # Maki Mode avatar
│   ├── sidebar-bg.png  # Maki Mode sidebar
│   └── sidebar-bg-all.png # Maqqi Mode sidebar
└── README.md
```

## Database Tables

### `seahawks_posts`
Auto-generated blog posts with title, slug, preview, HTML content, featured image, embedded media, source URLs, and generation metadata.

### `seahawks_comments`
Dual-purpose: contact form (Maqqi Mode) and private chat (Maki Mode).

Columns:
- `name`, `email`, `message` - User input
- `is_frank` - True if submitted from Maki Mode
- `self_destruct` / `self_destructed` / `visible_until` - Ephemeral message tracking
- `original_message` / `edited_at` - Edit history preservation
- `is_deleted` - Soft delete flag (data retained)
- Device info: `user_agent`, `browser`, `os`, `device_type`, `screen_resolution`, `language`
- Location: `ip_address`, `country`, `region`, `city`
- Tracking: `referrer`, `page_url`, `local_time`, `timezone`

### `seahawks_memory`
Extracted content from posts to prevent repetition:
- `type` - 'joke', 'metaphor', or 'signoff'
- `content` - The extracted text
- `post_id` - Source post reference
- `created_at` - When extracted

QA step extracts 1-3 jokes, 1-3 metaphors, and the sign-off from each post. Editor receives recent memory to avoid reuse.

### `app_settings`
Configuration stored with key `sports_blog_config` containing:
- `site`: Name, URL, tagline
- `persona`: Maqqi's character (name, bio, tone, voiceInstructions, topicMix, qaRubric, gifInstructions)
- `generation`: Model settings (models per stage, tokens, temperature, timing)
- `display`: UI settings (posts per page)

**Schema**: `/supabase/sports-blog-config.sql`
**Fallback**: `js/supabase-config.js` → `SPORTS_BLOG_DEFAULTS`

## Comment CRUD Operations

| Operation | Function | Details |
|-----------|----------|---------|
| **Create** | `submitComment()` | Insert via form, triggers email notification |
| **Read** | `loadComments()` | Fetch visible (non-deleted) comments for Maki Mode |
| **Update** | `saveEdit()` | Preserves original in `original_message`, sets `edited_at` |
| **Delete** | `deleteComment()` | Soft delete (`is_deleted = true`), data retained |

All operations require `is_frank = true` for UPDATE (RLS policy enforced).

## Email Notifications

Edge function `notify-comment` sends mobile-friendly HTML emails on:
- **INSERT**: New comment/contact form submission
- **UPDATE**: Comment edited (shows old vs new message)

Skips notification for soft deletes and non-message field updates.

## Running Locally

```bash
cd /path/to/fl-domain-site
python3 -m http.server 8000
open http://localhost:8000/updates/
```

## Deployment

### Deploy edge functions:

```bash
supabase functions deploy generate-seahawks-post
supabase functions deploy notify-comment
```

### Required secrets (`supabase secrets set`):

| Secret | Purpose |
|--------|---------|
| `ANTHROPIC_API_KEY` | Claude API (editor, topic selection) |
| `GOOGLE_API_KEY` | Gemini API (draft, QA, image captions) |
| `TAVILY_API_KEY` | News search for post topics |
| `GIPHY_API_KEY` | Reaction GIFs (optional) |
| `RESEND_API_KEY` | Email notifications |
| `NOTIFICATION_EMAIL` | Email recipient (default: makijurowski@gmail.com) |

### Set up database webhook:

1. Supabase Dashboard > Database > Webhooks
2. Create webhook:
   - Name: `notify-comment`
   - Table: `seahawks_comments`
   - Events: `INSERT`, `UPDATE`
   - Type: Supabase Edge Function
   - Function: `notify-comment`

## Admin Dashboard (`/stats/`)

The blog admin interface at `/stats/` provides:

### Blog Post Management
- View/edit post title, preview, and content
- Toggle post visibility (published/pending)
- Delete posts with confirmation

### Pipeline Controls
- **Writer** - Revise content with AI writer (Gemini)
- **Editor** - Polish with AI editor (Claude/Gemini)
- **QA** - Run quality check against rubric
- Optional feedback to guide AI revisions
- Step chaining (e.g., Writer → Editor → QA)
- Toast notifications for background processing

### Version Management
- Version dropdown shows all historical versions with timestamps
- Side-by-side diff comparing old vs current (title, preview, content)
- Deletions shown in red, additions in green
- Duplicate/unchanged versions grayed out with "(Duplicate)" label
- Restore to any previous version (creates new version, preserves history)

## Admin Commands

Generate a post manually:

```sql
SELECT net.http_post(
    url := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/generate-seahawks-post?force=true',
    headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key')
    ),
    body := '{}'::jsonb
);
```

View recent posts:

```sql
SELECT id, title, slug, published_at FROM seahawks_posts ORDER BY published_at DESC LIMIT 10;
```

View comments (including deleted):

```sql
SELECT id, name, message, is_deleted, edited_at FROM seahawks_comments ORDER BY created_at DESC;
```

## The Maqqi Story

### The Characters
- **Maqqi (39/ancient alien)**: Roger the Alien as a woman blogger. Layers: Roger → Maqqi → "Perfect Maqqi" (pick-me mode). Stuck in Seattle writing the hate blog to earn money to rescue Phonky.
- **Phonky (28)**: Met Maqqi spring (both homeless), fell in love summer, got scared fall and ran back to Iowa to his ex Kitty. Thinks he doesn't deserve Maqqi.
- **Kitty (34)**: Phonky's abusive ex in Iowa. Bad news. We obscure details in posts.

### The Timeline
Spring → homeless, met | Summer → better together, love | Fall → he ran to Iowa | Now → Maqqi in Seattle, saving money

### The Meta
- Public blog = projection of what Phonky thinks he wants
- Maki mode = secret backdoor to real Maqqi (love letter)
- The slippage between "Perfect Maqqi" and chaos goblin IS the bit

### The Voice
Real Housewives star who got really into the NFL and started a hate blog. Reacts to news rather than recapping it. Tangents and personal asides welcome. Varied humor: non-sequiturs, understatement, absurdism, not just outrage.

**Topic Mix (loose vibes, not quotas):**
- ~60% Anti-Seahawks (core identity)
- ~15% Pro-Falcons / other teams / general NFL chaos
- ~10% Pop culture / politics / whatever big shit is happening
- ~10% Maqqi's love story with Phonky (meta-narrative, Iowa dreams)
- ~5% Shit on Seattle as a city / talk up Iowa

## Troubleshooting

**Posts not loading**: Check browser console, verify Supabase anon key in `config.js`.

**Comments not loading**: Ensure RLS policies are set up (see `seahawks-comments-schema.sql`).

**Generation failing**: Check edge function logs with `supabase functions logs generate-seahawks-post --follow`.

**Notification emails not sending**: Check `supabase functions logs notify-comment --follow`, verify RESEND_API_KEY.

**Toggle not showing for Frank**: iOS version may have changed. Update `frank_devices` in Supabase `app_settings` (key: `iframe_urls`) or fallback in `js/supabase-config.js` → `DEVICE_DEFAULTS`.
