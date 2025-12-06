# Seahawks Blog - Admin Guide

A sharp, stat-driven blog for everyone who loves beating Seattle.

## Quick Commands

All SQL commands run in **Supabase SQL Editor**:
https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/sql/new

---

### Generate a New Post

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

**Note:** The `?force=true` bypasses the minimum hours between posts check.

---

### Delete All Posts

```sql
DELETE FROM seahawks_posts;
```

---

### Delete a Specific Post

```sql
DELETE FROM seahawks_posts WHERE slug = 'your-post-slug';
```

---

### View Recent Posts

```sql
SELECT id, title, slug, published_at
FROM seahawks_posts
ORDER BY published_at DESC
LIMIT 10;
```

---

### View Full Post Content

```sql
SELECT title, preview, content, featured_media
FROM seahawks_posts
WHERE slug = 'your-post-slug';
```

---

### Update Blog Config (Persona/Generation Settings)

View current config:
```sql
SELECT setting_value FROM app_settings WHERE setting_key = 'sports_blog_config';
```

To update, run the full INSERT statement from `/supabase/sports-blog-config.sql`.

---

### Deploy Edge Function

After modifying `/supabase/functions/generate-seahawks-post/index.ts`:

```bash
supabase functions deploy generate-seahawks-post
```

---

## File Locations

| File | Purpose |
|------|---------|
| `/seahawks/index.html` | Blog homepage |
| `/seahawks/post.html` | Individual post page |
| `/seahawks/app.js` | Frontend application logic |
| `/seahawks/config.js` | Frontend config (Supabase creds, display settings) |
| `/seahawks/styles.css` | Blog styling |
| `/supabase/functions/generate-seahawks-post/index.ts` | Post generation edge function |
| `/supabase/sports-blog-config.sql` | SQL to update persona/generation config |
| `/js/supabase-config.js` | Master config with `SPORTS_BLOG_DEFAULTS` |

---

## Generation Settings

Current settings (in `app_settings` table):

| Setting | Value | Description |
|---------|-------|-------------|
| `model` | claude-sonnet-4-20250514 | Claude model for generation |
| `maxTokens` | 6000 | Max output length |
| `temperature` | 0.85 | Creativity (0-1, higher = more varied) |
| `minHoursBetweenPosts` | 6 | Cooldown between auto-generated posts |
| `tavilyMaxResults` | 5 | News articles to fetch per search |

---

## Troubleshooting

### Posts not showing on frontend
1. Check browser console for errors
2. Verify Supabase anon key in `/seahawks/config.js`
3. Test API directly: `SELECT * FROM seahawks_posts LIMIT 1;`

### Post generation failing
1. Check edge function logs in Supabase dashboard
2. Verify API keys are set: `ANTHROPIC_API_KEY`, `TAVILY_API_KEY`, `GIPHY_API_KEY`
3. Try with `?force=true` to bypass timing checks

### Config changes not taking effect
1. Run the SQL from `/supabase/sports-blog-config.sql`
2. Redeploy edge function: `supabase functions deploy generate-seahawks-post`
3. Hard refresh frontend (Cmd+Shift+R)

---

## Persona: Ricky

The blog is written by **Régis "Ricky" Valcourt-Lombardini XIV** — basically Roger the Alien from American Dad as an Atlanta Falcons superfan with a vendetta against Seattle.

Full persona instructions are in the `voiceInstructions` field in `app_settings`.

---

## Style Guide - The Ricky Vibe

### The Energy
Ricky is Roger the Alien doing a flamboyant sports pundit. He's theatrical, petty, and genuinely knowledgeable about football. He has OPINIONS and he's not here to be fair.

Think: if a Real Housewives star got really into the NFL and started a hate blog.

### This Sounds Wrong
- Professional sports journalism ("The Seahawks face challenges...")
- Balanced analysis ("To be fair, Seattle has some strengths...")
- Generic takes anyone could write
- Explaining your own jokes
- AI filler phrases ("It's worth noting", "Let's dive in", "In conclusion")
- Literal GIFs that illustrate the topic

### This Sounds Right
- Personal vendettas with specific players/coaches
- Absurd tangents that somehow connect back to football
- Hyper-specific insults (not just "bad" - describe WHY and make it weird)
- Theatrical reactions to mundane news
- The occasional unhinged aside that makes you wonder if this is satire

### GIFs (20% of posts)
GIFs are Ricky's reaction, not an illustration. Think meme energy.
- Good: dramatic gasps, sipping tea, villain laughs, hair flips
- Bad: football highlights, Seattle skyline, team logos

### Topic Mix
- 60% Seahawks criticism/analysis
- 20% Atlanta Falcons love (Ricky's true team)
- 20% General NFC West / NFL drama from an anti-Seattle angle
