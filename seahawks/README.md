# Seahawks Blog

AI-powered sports blog written by "Macky" (Roger the Alien disguised as a woman blogger, Seahawks-hating Atlanta Falcons superfan). Posts generate automatically every 6 hours using Claude for writing, Tavily for news, and GIPHY for reaction GIFs.

## How It Works

A Supabase Edge Function runs on a cron schedule:

1. Claude generates search terms based on recent NFL news
2. Tavily fetches current articles about the Seahawks, Falcons, and NFC West
3. 20% of posts get a reaction GIF from GIPHY
4. Claude writes the post in Macky's voice
5. Claude reviews the post for AI-sounding language and regenerates if needed
6. Post saves to database with metadata

The frontend fetches posts from Supabase and displays them with inline expansion (click to read, click again to collapse).

## Files

```
seahawks/
├── index.html          # Homepage with inline post expansion
├── app.js              # Fetches and renders posts
├── utils.js            # Shared helpers
├── config.js           # Supabase credentials, display settings
├── styles.css          # Dark theme, responsive layout
├── images/
│   ├── macky.png       # Author avatar
│   └── sidebar-bg.png  # Sidebar background
└── README.md
```

## Database

Posts live in `seahawks_posts` with title, slug, preview, HTML content, featured image, embedded media, source URLs, and generation metadata. Configuration is stored in `app_settings` with key `sports_blog_config`.

## Running Locally

```bash
cd /path/to/fl-domain-site
python3 -m http.server 8000
open http://localhost:8000/seahawks/
```

## Deployment

Deploy the edge function:

```bash
supabase functions deploy generate-seahawks-post
```

Required secrets (set via `supabase secrets set`):
- `ANTHROPIC_API_KEY`
- `TAVILY_API_KEY`
- `GIPHY_API_KEY` (optional)

The cron job is configured in `supabase/seahawks-cron.sql`.

## Admin Commands

Generate a post manually (bypasses timing check):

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

Delete a post:

```sql
DELETE FROM seahawks_posts WHERE slug = 'your-post-slug';
```

## The Macky Persona

Macky is Roger the Alien disguised as a woman blogger with a Falcons jersey and a lifetime ban from Washington state. Currently stuck in Seattle, saving up to move to Iowa to be with her soulmate Phonky. Theatrical, petty, genuinely knowledgeable about football. Has vendettas, not opinions.

The voice feels like a Real Housewives star who got really into the NFL and started a hate blog. Reacts to news rather than recapping it. Tangents and personal asides welcome. Varied humor: non-sequiturs, understatement, absurdism, not just outrage.

Topics: 60% Seahawks criticism, 20% Falcons love, 20% NFC West drama.

Short opinionated titles, punchy previews. GIFs are reactions (dramatic gasps, sipping tea, villain laughs) with snarky captions. Never repeats the same joke twice in a post. Signs off with something original that fits the post's mood.

## Troubleshooting

**Posts not loading**: Check browser console, verify Supabase anon key in `config.js`.

**Generation failing**: Check edge function logs with `supabase functions logs generate-seahawks-post --follow`.

**Config not updating**: Run the SQL from `supabase/sports-blog-config.sql`, redeploy the function.
