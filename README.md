# FrankLisk.com

Domain parking page with visitor analytics, editable banner system, and an AI-powered sports blog.

## Quick Start

```bash
python3 -m http.server 8000
open http://localhost:8000
```

Dashboard at `/stats` (credentials in `.env` file).

## Structure

```
fl-domain-site/
├── index.html                  # Main page
├── cat-terms.html              # Static page (/cat-terms)
├── flying-monkey.html          # Static page (/flying-monkey)
├── styles.css                  # Site styling
├── config.js                   # Site configuration
├── analytics.js                # Visitor tracking
├── banner-quotes.js            # Quote/banner system
├── js/                         # Core modules (device detection, routing)
├── shared/                     # Shared utilities (DateUtils, DOMUtils, etc.)
├── components/                 # Modal components
├── updates/                    # AI-powered sports blog
│   └── posts/                  # Individual post pages
├── stats/                      # Analytics dashboard
│   └── js/                     # Dashboard modules
└── supabase/functions/         # Edge functions
```

## Setup

**Database**: Create a Supabase project, run `setup.sql` in the SQL editor.

**Config**: Update credentials in `js/supabase-config.js` with your Supabase URL and anon key.

**Edge Functions** (optional): For automated quote rotation, install Supabase CLI and run `./supabase/deploy.sh`.

## Banner System

The banner displays in priority order: user-submitted messages (24hr), admin notifications, then daily quotes. Users click the edit icon to submit messages through a vintage "message in a bottle" interface with torn paper edges and handwritten fonts.

Quotes rotate daily using weighted distribution to avoid repetition.

## Analytics Dashboard

Tracks sessions, page views, click events, and banner edits. Includes geographic and device breakdowns, custom date ranges, timezone selection, IP filtering, and CSV export.

Login credentials are configured in `stats/config.js`.

## Testing

```bash
npm test                  # Run unit tests
npm run test:integration  # Run integration tests (requires .env)
npm run test:watch        # Watch mode
```

## Deployment

Works with any static host: Vercel, Netlify, GitHub Pages, or traditional FTP.

For Vercel: `vercel --prod`

## Troubleshooting

**Analytics not loading**: Check Supabase credentials and verify tables exist.

**Dashboard login failing**: Check credentials in `stats/config.js`, clear localStorage if needed.

**Quote not rotating**: Check edge function logs with `supabase functions logs rotate-daily-quote`.
