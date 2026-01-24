# Multi-Domain Personal Website

A sophisticated multi-domain web application featuring device-based access control, AI-powered content generation, and comprehensive analytics. The system enables secure, private communication channels while maintaining public-facing content—designed for scenarios requiring protection from digital surveillance and coercive monitoring.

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
| **FrankLisk.com** | Primary personal site |
| **rsvp.franklisk.com** | Private RSVP page (Frank only) |
| **FuckTheSeahawks.com** | Public blog with hidden private messaging layer |
| **CatMoodyIsAbusive.com** | Conditional redirect system based on visitor identity |

## Architecture

```text
┌─────────────────────────────────────────────────────────────────┐
│                         Vercel (Static Host)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │  index.html  │  │   /updates/  │  │       /stats/        │  │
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

### Dual-Layer Content System (`/updates/`)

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

See [`updates/README.md`](updates/README.md) for detailed blog documentation.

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
├── index.html              # Portfolio homepage
├── portfolio.js            # Portfolio JavaScript (menu, form, device detection)
├── sitemap.xml             # ⚠️ AUTO-GENERATED from domain config (for archivability)
├── robots.txt              # ⚠️ AUTO-GENERATED from domain config (for archivability)
├── portfolio.css           # Portfolio styles (hero layers, nav drawer)
├── build.js                # Build script - generates config files from Supabase
├── index.template.html     # HTML template with placeholders for SEO/routing
├── favicon.ico             # FL tag logo favicon
├── analytics.js            # Visitor tracking (sessions, clicks)
├── banner-quotes.js        # Banner quote system
├── config.js               # Root-level configuration
├── vercel.json             # Vercel deployment config
├── supabase/sql/           # Database schema files (see supabase/sql/*.sql)
├── CLAUDE.md               # Technical reference for AI assistance
│
├── config/                 # ⚠️ AUTO-GENERATED config files (from build.js)
│   ├── portfolio-config.js     # from Supabase portfolio_config
│   ├── rsvp-config.js          # from Supabase rsvp_config
│   ├── device-config.js        # from Supabase iframe_urls
│   ├── domain-routing-config.js # from Supabase domain_routing_config
│   └── trip-updates-config.js  # from /rsvp/updates/*.md
│
├── cat/                    # Cat-related pages
│   ├── cat-terms.html          # (served at /cat-terms via rewrite)
│   └── flying-monkey.html      # (served at /flying-monkey via rewrite)
│
├── notfrank/               # NotFrankLisk.com page
│   ├── index.html              # ⚠️ AUTO-GENERATED (served at /not-frank via rewrite)
│   ├── index.template.html     # Template source
│   └── styles.css              # Page styles
│
├── blog/                   # Letters from a Ghost (WordPress iframe, moved from root)
│   ├── index.html          # Banner quotes + conditional iframe
│   └── seo-config.js       # Blog-specific SEO (canonical: /blog)
│
├── assets/images/          # Portfolio SVG/PNG assets
│   ├── frank-portrait-transparent.svg
│   ├── sun.png
│   ├── hills.svg
│   ├── mountain_clouds.svg
│   └── fl-tag-*.png        # FL tag logos (black/cream)
│
├── js/                     # Core modules
│   ├── conditional-iframe.js   # Device routing (isFrank, isCat)
│   ├── device-detector.js      # Fingerprint generation
│   ├── device-override.js      # URL param testing utilities
│   ├── domain-routing.js       # Domain redirect logic (source of truth for build)
│   ├── escape-fund.js          # Escape fund tracking
│   ├── quotes.js               # Quote management
│   └── supabase-config.js      # Database configuration
│
├── components/             # Shared UI components
│   ├── banner-edit-modal.js    # Banner editing modal
│   └── quote-modal.js          # Quote display modal
│
├── shared/                 # Shared utilities
│   ├── utils.js            # DateUtils, DOMUtils, StorageUtils
│   ├── colors.js           # Color utilities
│   └── table-styles.js     # Table styling utilities
│
├── rsvp/                   # Private RSVP page (Frank only, 404 for others)
│   ├── index.html          # Invitation page with device detection
│   ├── rsvp-utils.js       # Date calculation utilities
│   ├── rsvp.css            # Page styles
│   └── updates/            # Trip update markdown files → generates trip-updates-config.js
│
├── updates/                # Blog system (see updates/README.md)
│   ├── index.html          # Blog listing
│   ├── feed.xml            # ⚠️ AUTO-GENERATED RSS feed (for archivability)
│   ├── app.js              # Dual-mode application
│   ├── config.js           # Persona configuration
│   ├── utils.js            # Blog-specific utilities
│   ├── styles.css          # Blog styles
│   ├── posts/              # Individual post pages
│   └── images/             # Blog images (avatars, backgrounds)
│
├── stats/                  # Analytics dashboard
│   ├── index.html          # Dashboard UI
│   ├── config.js           # Dashboard configuration
│   ├── css/dashboard.css   # Dashboard styles
│   └── js/
│       ├── utils.js            # Shared state, query helpers
│       ├── auth.js             # Dashboard authentication
│       ├── navigation.js       # Tab/section navigation
│       ├── tables.js           # Data table rendering
│       ├── football-blog.js    # Blog post management
│       ├── newsletter.js       # Newsletter tab (subscribers, sends, tracking)
│       ├── quotes.js           # Quote management
│       └── visitor-logs/       # Session analysis, click events
│
├── supabase/
│   ├── functions/          # Edge functions (see supabase/README.md)
│   │   ├── _shared/                  # Shared utilities (email, cors, constants)
│   │   ├── batch-qa-posts/           # Manual QA processing
│   │   ├── check-function-health/    # Health check monitoring (cron)
│   │   ├── delete-newsletter-send/   # Atomic newsletter deletion
│   │   ├── generate-newsletter-summary/  # AI excerpt generation
│   │   ├── generate-seahawks-post/   # AI blog generation (cron, 6hr)
│   │   ├── newsletter-webhook/       # SendGrid click/bounce tracking
│   │   ├── notify-comment/           # Email notifications (webhook)
│   │   ├── notify-portfolio-contact/ # Portfolio contact emails (webhook)
│   │   ├── notify-rsvp/              # RSVP email notifications (API call)
│   │   ├── reply-portfolio-contact/  # Reply to portfolio contacts
│   │   ├── preview-newsletter-content/   # HTML processing for email
│   │   ├── process-notification-batches/ # Batch notification emails
│   │   ├── revise-seahawks-post/     # Pipeline controls (Writer/Editor/QA)
│   │   ├── rotate-daily-quote/       # Quote rotation (cron, hourly)
│   │   ├── send-newsletter/          # SendGrid email sending
│   │   ├── sync-wordpress-comments/  # WordPress comment scraping
│   │   ├── sync-wordpress-posts/     # WordPress RSS sync
│   │   └── track-open/               # Custom open tracking pixel
│   └── migrations/         # Database migrations
│
├── tests/                  # Test suite
│   ├── setup.js            # Test configuration
│   ├── integration/        # Integration tests (real API calls)
│   ├── rsvp/               # RSVP page tests (device detection)
│   ├── stats/              # Dashboard tests
│   └── updates/            # Blog tests
│
└── .github/workflows/      # CI/CD
    └── ci.yml              # Automated testing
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
npm run test:all          # All tests
npm run test:watch        # Watch mode
```

**CI/CD:** GitHub Actions runs unit tests on all PRs, integration tests on merge to main.

## Deployment

Deployed on Vercel with automatic deploys from `main` branch.

```bash
vercel --prod
```

## Environment Variables

Required in `.env`:

```text
# API Keys
ANTHROPIC_API_KEY=         # Claude API for AI generation
TAVILY_API_KEY=            # News search for blog topics
GIPHY_API_KEY=             # Reaction GIFs (optional)
RESEND_API_KEY=            # Email notifications
SENDGRID_API_KEY=          # Newsletter sending via SendGrid
SENDGRID_WEBHOOK_VERIFICATION_KEY=  # Webhook signature verification (required)
GOOGLE_API_KEY=            # Gemini 3.5 Pro for newsletter summaries

# Supabase
SUPABASE_URL=              # Project URL
SUPABASE_ANON_KEY=         # Public key (frontend)
SUPABASE_SERVICE_ROLE_KEY= # Service key (edge functions only)

# Notifications
NOTIFICATION_EMAIL=        # Email recipient for alerts
```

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

## For Developers

See [`CLAUDE.md`](CLAUDE.md) for technical reference:
- Code style guidelines
- Testing rules and patterns
- Database operations (migrations, raw SQL)
- Edge function deployment and secrets
- Commit workflow requirements
