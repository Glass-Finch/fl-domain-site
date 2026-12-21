# Multi-Domain Personal Website

**One person, several addresses, one small codebase, and nothing in the middle.**

This is a personal website that answers on several domains at once and shows each visitor the right page for the address they typed. Content, banners and settings are changed from an admin page, with a database behind it and no platform deciding what it looks like or who sees it.

It is also built to say as little as possible about where a real person is.

## Who This Is For

- **A visitor on any of the domains,** who should get the right page for the address they typed, quickly, on any device.
- **The site owner,** who needs to change content, banners and settings from an admin page without touching code.
- **A developer building a personal multi-domain site,** who wants a tested example of one codebase serving several domains with a database behind it.

## Why Contribute

- **Accessibility and performance** fixes help every page at once, because every domain shares the same build.
- **Tests.** The build is covered by unit and integration tests; edge cases in the build step are the most valuable additions.
- **Privacy review.** The site is built to say as little about a real person's whereabouts as possible. If you find a page or a tag that leaks more than it should, that is the most useful report you can make.

## The Larger Idea

One person, several domains, one small codebase, and no platform in the middle. It is a working example of owning your own corner of the internet, including the choice of what it does not say about you.

## Key Capabilities

- **Device Fingerprinting**: Identifies visitors by iOS version + screen resolution, persisting across networks and IP changes
- **Conditional Content Delivery**: Different users see different content based on device recognition
- **Private Communication Channels**: Secure messaging that bypasses traditional surveillance methods
- **Decoy Content Layer**: Public-facing content masks private communication features
- **Real-time Analytics**: Track access patterns, detect surveillance attempts, log interactions
- **AI Blog Generation**: Auto-generated content every 6 hours with multi-step pipeline and code validation

## Domains

| Domain | Purpose |
|--------|---------|
| **FrankLisk.com** | Primary personal site (portfolio) |
| **FranklinLisk.com** | Alias for portfolio (full name) |
| **rsvp.franklisk.com** | Private RSVP page (Frank only) |
| **admin.franklisk.com** | Portfolio admin dashboard |
| **FuckTheSeahawks.com** | Public blog with hidden private messaging layer |
| **SummerSaveFile.com** | Newsletter/blog |
| **CatMoodyIsAbusive.com** | Conditional redirect system based on visitor identity |
| **NotFrankLisk.com** | NotFrank page |
| **ForceMeetsObject.com** | Blog alias |

## Architecture

All domain routing is handled by `vercel.json` host-based rewrites. Primary domains, subdomains, mirror domains (e.g., `moret1.online`), and Vercel preview URLs are all configured statically in vercel.json. The routing rules match the request's `Host` header and rewrite to the appropriate folder (e.g., `franklisk.com` → `/portfolio/`, `fucktheseahawks.com` → `/seahawks/`).

```text
┌─────────────────────────────────────────────────────────────────┐
│                         Vercel (Static Host)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │  index.html  │  │  /seahawks/  │  │       /stats/        │  │
│  │  Portfolio   │  │  Seahawks    │  │  Analytics Dashboard │  │
│  └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘  │
│         │                 │                      │               │
│         └────────────┬────┴──────────────────────┘               │
│                      │                                           │
│              ┌───────▼───────┐                                   │
│              │  Device Router │                                  │
│              │ (iOS + Screen) │                                  │
│              └───────┬───────┘                                   │
│                      │                                           │
└──────────────────────┼───────────────────────────────────────────┘
                       │
┌──────────────────────▼───────────────────────────────────────────┐
│                         Supabase                                  │
├───────────────────────────────────────────────────────────────────┤
│  Core Tables:                 │  Edge Functions:                  │
│  • visitor_sessions           │  • generate-seahawks-post (cron)  │
│  • click_events               │  • rotate-daily-quote (cron)      │
│  • page_views                 │  • notify-comment (webhook)       │
│  • escape_fund                │  • batch-qa-posts (manual)        │
│  • app_settings               │  • sync-wordpress-posts (manual)  │
│  • quotes                     │  • sync-wordpress-comments (man.) │
│  • quote_settings             │                                   │
│  • user_banner_text           │  Blog Tables (separate schema):   │
│  • quote_rotation_history     │  • seahawks_posts                 │
│  • visitor_log_snapshots      │  • seahawks_posts_history         │
│  • visitor_log_events         │  • seahawks_memory                │
│                               │  • seahawks_comments              │
└───────────────────────────────────────────────────────────────────┘
```

## Features

### Device-Based Access Control

The system identifies devices by iOS version and screen resolution rather than IP address, ensuring consistent recognition even when users switch networks. This approach:

- Persists identification across WiFi, cellular, and VPN connections
- Cannot be defeated by simple IP-based evasion techniques
- Enables allowlisting and blocklisting specific devices
- Supports test modes for development

```bash
?device=frank    # Test as allowed device
?device=cat      # Test as blocked device
?device=reset    # Clear override
```

### Dual-Layer Content System (Seahawks Blog)

The blog operates with two distinct modes:

**Public Mode (Maqqi)**: AI-generated content posted every 6 hours using a multi-step pipeline:
1. Topic selection via Claude
2. News fetching via Tavily API
3. Draft generation via Gemini
4. Editorial review
5. QA with memory extraction (jokes, metaphors, signoffs stored to prevent repetition)
6. Code validation (hard rejects forbidden names, stage directions, format violations)
7. Optional GIF selection via GIPHY
8. Save to database

**Private Mode (Maki)**: Accessible only to recognized devices. Provides secure messaging with edit/delete capabilities and time-based message expiration.

See [`seahawks/README.md`](seahawks/README.md) for detailed blog documentation.

### Analytics Dashboard (`/stats/`)

Comprehensive admin dashboard with:

- **Visitor Tracking**: Sessions with device fingerprinting, geographic/temporal patterns
- **Click Analysis**: Events grouped by session with detailed breakdowns
- **Blog Management**: Post visibility, editing, pipeline controls (Writer/Editor/QA), version history with diff and restore
- **Newsletter**: Subscriber management, send history, open/click tracking, AI summaries via Gemini
- **Escape Fund**: Track engagement metrics and Cat contributions
- **Quote Management**: Banner quotes, rotation history, user messages
- **WordPress Sync**: Import posts and comments from external WordPress sites
- **CSV Export/Import**: Bulk data operations for visitor logs

### Banner Communication System

Rotating banner with priority display: user messages (24hr TTL) → admin notifications → daily quotes. Provides an additional covert communication channel through seemingly innocuous quote displays.

### WordPress Integration

Edge functions for syncing content from external WordPress sites:
- `sync-wordpress-posts`: Imports RSS feed posts
- `sync-wordpress-comments`: Scrapes and imports comments

## Project Structure

```text
fl-domain-site/
├── build.js                # Build script - generates config files from Supabase
├── vercel.json             # Vercel deployment config (source of truth for domain routing)
├── vitest.config.js        # Test runner configuration
├── eslint.config.js        # ESLint configuration
├── sitemap.xml             # ⚠️ AUTO-GENERATED from domain config
├── robots.txt              # ⚠️ AUTO-GENERATED from domain config
├── CLAUDE.md               # Technical reference for AI assistance
│
├── admin/                  # Portfolio admin dashboard (admin.franklisk.com)
│   ├── index.html              # Dashboard UI (mobile-first)
│   ├── app.js                  # Tab routing & module init
│   ├── auth.js                 # Device detection + password auth
│   ├── config-editor.js        # Field editing with auto-save
│   ├── array-editor.js         # CRUD for arrays (jobs, skills, social)
│   ├── contacts.js             # Contact form viewer + reply
│   ├── preview.js              # Live preview with PostMessage
│   ├── deploy.js               # Vercel deploy hook integration
│   └── README.md               # Admin documentation
│
├── config/                 # ⚠️ AUTO-GENERATED config files (from build.js)
│   ├── portfolio-config.js     # from Supabase portfolio_config
│   ├── rsvp-config.js          # from Supabase rsvp_config
│   ├── device-config.js        # from Supabase iframe_urls
│   ├── domain-routing-config.js # from Supabase domain_routing_config
│   ├── seo-config.js           # from Supabase domain_routing_config
│   └── trip-updates-config.js  # from /rsvp/updates/*.md
│
├── js/                     # Core JavaScript modules
│   ├── conditional-iframe.js   # Device routing (isFrank, isCat)
│   ├── device-detector.js      # Fingerprint generation
│   ├── device-override.js      # URL param testing utilities
│   ├── domain-routing.js       # Domain redirect logic (source of truth)
│   ├── escape-fund.js          # Escape fund tracking
│   ├── quotes.js               # Quote management
│   └── supabase-config.js      # Supabase client + config imports
│
├── components/             # Shared UI components
│   ├── banner-edit-modal.js    # Banner editing modal
│   └── quote-modal.js          # Quote display modal
│
├── shared/                 # Shared utilities
│   ├── utils.js                # DateUtils, DOMUtils, StorageUtils
│   ├── colors.js               # Color utility constants
│   └── table-styles.js         # Table styling utilities
│
├── seahawks/              # Seahawks AI Blog (fucktheseahawks.com)
│   ├── index.html              # ⚠️ AUTO-GENERATED blog listing
│   ├── index.template.html     # Blog template source
│   ├── app.js                  # Dual-mode application (Maqqi/Maki)
│   ├── feed.xml                # ⚠️ AUTO-GENERATED RSS feed
│   ├── posts/                  # Individual post pages
│   └── README.md               # Blog documentation
│
├── stats/                  # Analytics dashboard + tracking (see stats/README.md)
│   ├── index.html              # Dashboard UI (207KB, single-page app)
│   ├── tracker.js              # Visitor tracking (sessions, clicks)
│   ├── banner-quotes.js        # Banner quote display system
│   ├── config.js               # Dashboard configuration
│   ├── css/                    # Dashboard styles
│   ├── js/                     # 38 modular JavaScript files
│   │   ├── utils.js            # Shared state, Supabase queries
│   │   ├── auth.js             # Supabase Auth with email allowlist
│   │   ├── tables.js           # Data table rendering
│   │   ├── football-blog.js    # Post CRUD, pipeline controls
│   │   ├── newsletter.js       # Subscribers, sends, tracking
│   │   ├── quotes.js           # Quote management
│   │   └── visitor-logs/       # Session analysis (18 files)
│   ├── README.md               # Dashboard module documentation
│   └── NEWSLETTER.md           # Newsletter system details
│
├── rsvp/                   # Private RSVP page (rsvp.franklisk.com)
│   ├── index.html              # ⚠️ AUTO-GENERATED invitation page
│   ├── index.template.html     # RSVP template source
│   ├── updates/                # Trip update markdown files
│   └── README.md               # RSVP documentation
│
├── blog/                   # WordPress iframe wrapper
│   ├── index.html              # ⚠️ AUTO-GENERATED
│   ├── index.template.html     # Template source
│   └── seo-config.js           # ⚠️ AUTO-GENERATED SEO config
│
├── cat/                    # Cat-related pages
│   ├── cat-terms.html          # (served at /cat-terms via rewrite)
│   └── flying-monkey.html      # (served at /flying-monkey via rewrite)
│
├── notfrank/               # NotFrankLisk.com page
│   ├── index.html              # ⚠️ AUTO-GENERATED
│   └── index.template.html     # Template source
│
├── portfolio/              # Portfolio homepage (franklisk.com)
│   ├── index.html              # ⚠️ AUTO-GENERATED
│   ├── index.template.html     # Portfolio template source
│   ├── portfolio.js            # Portfolio JavaScript (menu, form, device detection)
│   └── portfolio.css           # Portfolio styles (hero layers, nav drawer)
│
├── assets/images/          # Portfolio SVG/PNG assets
│
├── supabase/               # Backend infrastructure
│   ├── functions/              # 20 Edge functions (see supabase/README.md)
│   ├── sql/                    # Database schema files (5 files)
│   ├── migrations/             # Database migrations
│   └── README.md               # Edge function documentation
│
├── tests/                  # Test suite (649 tests)
│   ├── setup.js                # Test configuration
│   ├── vercel-rewrites.test.js # Vercel.json domain rewrite validation
│   ├── integration/            # Integration tests (real Supabase calls)
│   ├── admin/                  # Admin dashboard tests
│   ├── stats/                  # Dashboard tests
│   ├── supabase/               # Edge function tests
│   ├── seahawks/               # Blog tests
│   └── rsvp/                   # RSVP page tests
│
├── docs/                   # Documentation
│   └── database-schema.md      # Full database reference (20KB)
│
├── scripts/                # Utility scripts
│   ├── pre-commit              # Git pre-commit hook
│   └── regenerate-posts.js     # Post regeneration utility
│
└── .github/workflows/      # CI/CD
    └── ci.yml                  # Automated testing
```

## Quick Start

```bash
npm install
python3 -m http.server 8000
open http://localhost:8000
```

## Setup

1. **Database**: Create Supabase project, run SQL files in `supabase/sql/` (see order in CLAUDE.md)
2. **Config**: Update `js/supabase-config.js` with credentials
3. **Edge Functions**: `cd supabase && supabase functions deploy`
4. **Dashboard Auth**: Uses Supabase Auth with email allowlist (see `stats/js/auth.js`)

## Testing

```bash
npm test                  # Unit tests
npm run test:integration  # Integration tests (requires .env)
npm run test:smoke        # Post-deployment smoke tests (all domains)
npm run test:all          # All tests
npm run test:watch        # Watch mode
```

**CI/CD:**
- Unit tests run on all PRs
- Integration tests run on merge to main
- **Smoke tests auto-run after Vercel production deploy** (emails on failure)

## No Stated Location

The site does not state where its subject currently lives. The location block, place keywords, address markup,
service area and the "where is he located" FAQ entry were removed from the SEO config, the portfolio and the blog
templates in December 2026. Cities inside dated work and education history are kept, because every entry there has
an end date.

The admin settings in Supabase may still hold an old location value. `dropLocation()` in `build.js` blanks it and
strips place names from titles, keywords and descriptions at build time, so the stored value never reaches a page.
Leave that function in place unless the stored settings are cleaned too.

## Deployment

Deployed on Vercel with automatic deploys from `main` branch.

```bash
vercel --prod
```

## Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

| Variable | Purpose | Required |
|----------|---------|----------|
| `SUPABASE_URL` | Supabase project URL | Yes |
| `SUPABASE_ANON_KEY` | Public key (frontend) | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Service key (edge functions) | Yes |
| `ANTHROPIC_API_KEY` | Claude API for AI generation | Yes |
| `GOOGLE_API_KEY` | Gemini for newsletter summaries | Yes |
| `SENDGRID_API_KEY` | Newsletter email sending | Yes |
| `SENDGRID_WEBHOOK_VERIFICATION_KEY` | Webhook signature verification | Yes |
| `TAVILY_API_KEY` | News search for blog topics | Yes |
| `RESEND_API_KEY` | Open notification emails | Yes |
| `NOTIFICATION_EMAIL` | Email recipient for alerts | Yes |
| `GIPHY_API_KEY` | Reaction GIFs | Optional |

See `.env.example` for detailed setup instructions and links to get each API key.

## Database Schema

Schema source of truth: `supabase/sql/*.sql` files (run in order: core → portfolio → rsvp → blog → newsletter).

### Table Groups

| Domain | Tables |
|--------|--------|
| **Analytics** | `visitor_sessions`, `page_views`, `click_events` |
| **Visitor Logs** | `visitor_log_snapshots`, `visitor_log_events` |
| **WordPress Blog** | `blog_posts`, `blog_comments`, `author_name_mappings`, `scraping_jobs` |
| **Seahawks AI Blog** | `seahawks_posts`, `seahawks_posts_history`, `seahawks_memory`, `seahawks_comments` |
| **Newsletter** | `newsletter_subscribers`, `newsletter_sends`, `newsletter_summaries`, `newsletter_opens`, `newsletter_clicks`, `notification_queue` |
| **Quotes & Banners** | `quotes`, `quote_settings`, `quote_rotation_history`, `user_banner_text` |
| **Configuration** | `app_settings`, `escape_fund`, `frank_comments`, `data_source_updates` |
| **Portfolio** | `portfolio_contacts` |
| **RSVP** | `rsvp_responses` |

## Edge Functions

| Function | Trigger | Purpose |
|----------|---------|---------|
| `generate-seahawks-post` | Cron (6 hours) | AI blog post generation with multi-step pipeline |
| `revise-seahawks-post` | API call | Pipeline controls (Writer/Editor/QA) with feedback and chaining |
| `rotate-daily-quote` | Cron (hourly) | Quote rotation with 24hr cycle |
| `notify-comment` | DB webhook | Email notifications for new/edited comments |
| `batch-qa-posts` | Manual | Batch QA review of generated posts |
| `sync-wordpress-posts` | Manual | Import posts from WordPress RSS feed |
| `sync-wordpress-comments` | Manual | Scrape and import WordPress comments |
| `send-newsletter` | API call | Send newsletters via SendGrid |
| `generate-newsletter-summary` | API call | Gemini 3.5 Pro AI excerpt generation |
| `preview-newsletter-content` | API call | Server-side HTML processing for email |
| `newsletter-webhook` | SendGrid events | Click/bounce tracking |
| `track-open` | Email pixel | Custom open tracking |
| `process-notification-batches` | Cron (hourly) / Manual | Batch notification emails for opens/clicks |
| `notify-portfolio-contact` | DB webhook | Portfolio contact form email notifications |
| `notify-rsvp` | API call | RSVP email notifications (stores response, sends email) |
| `reply-portfolio-contact` | API call | Reply to portfolio contact form submissions |
| `delete-newsletter-send` | API call | Delete newsletter send records |
| `check-function-health` | API call | Health check endpoint for edge functions |
| `newsletter` | API call | Newsletter management wrapper |
| `notify-domain` | DB trigger / API | Sync mirror domains to Vercel Edge Config |

## For Developers

See [`CLAUDE.md`](CLAUDE.md) for technical reference:
- Code style guidelines
- Testing rules and patterns
- Database operations (migrations, raw SQL)
- Edge function deployment and secrets
- Commit workflow requirements

## Who makes this

**Maki Lisk** (King Maki Lisk) is a software and data engineer who came up through Apprenti at Microsoft and went on to Northwestern Mutual. She is also an author, an artist, a mother of eight, and a write-in candidate for president. She designs and directs everything in this repository.

**Glass Finch Development Studios** is her open-source studio. It builds privacy and safety tools for people who need them and gives them away under the MIT licence.

**Cerebral Magic** is the company she founded in 2026. It is the home of her healing, coaching and creative work: [CerebralMagic.co](https://cerebralmagic.co).

Everything she makes is in one place at [king-maki-lisk.vercel.app](https://king-maki-lisk.vercel.app).
