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
├── portfolio-config.js     # Centralized portfolio config strings
├── portfolio.css           # Portfolio styles (hero layers, nav drawer)
├── favicon.ico             # FL tag logo favicon
├── cat-terms.html          # Static page (served at /cat-terms)
├── flying-monkey.html      # Static page (served at /flying-monkey)
├── analytics.js            # Visitor tracking (sessions, clicks)
├── banner-quotes.js        # Banner quote system
├── config.js               # Root-level configuration
├── seo-config.js           # SEO settings
├── robots.txt              # Search engine directives
├── sitemap.xml             # Site map
├── vercel.json             # Vercel deployment config
├── setup.sql               # Database schema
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
├── updates/                # Blog system (see updates/README.md)
│   ├── index.html          # Blog listing
│   ├── app.js              # Dual-mode application
│   ├── config.js           # Persona configuration
│   ├── utils.js            # Blog-specific utilities
│   ├── styles.css          # Blog styles
│   ├── posts/              # Individual post pages
│   │   ├── index.html      # Post detail page
│   │   └── post.js         # Post rendering logic
│   ├── images/             # Blog images (avatars, backgrounds)
│   └── docs/               # Blog documentation
│
├── stats/                  # Analytics dashboard
│   ├── index.html          # Dashboard UI (170KB, comprehensive)
│   ├── config.js           # Dashboard configuration
│   ├── css/
│   │   └── dashboard.css   # Dashboard styles
│   ├── components/
│   │   ├── date-controls.js    # Date range picker
│   │   └── maps.js             # Geographic visualization
│   └── js/
│       ├── utils.js            # Shared state, query helpers
│       ├── auth.js             # Dashboard authentication
│       ├── navigation.js       # Tab/section navigation
│       ├── tables.js           # Data table rendering
│       ├── table-utils.js      # Table utilities
│       ├── charts.js           # Chart visualizations
│       ├── analytics.js        # Analytics processing
│       ├── football-blog.js    # Blog post management
│       ├── newsletter.js       # Newsletter tab (subscribers, sends, tracking)
│       ├── escape-fund-ui.js   # Escape fund display
│       ├── quotes.js           # Quote management (40KB)
│       ├── banner-edits.js     # Banner edit history
│       ├── cat-activity.js     # Cat device tracking
│       ├── device-utils.js     # Device identification
│       ├── auto-label-devices.js   # Auto device labeling
│       ├── iframe-redirects.js # Iframe redirect management
│       ├── iframe-settings.js  # Iframe configuration
│       ├── visitor-logs.js     # Main visitor logs (47KB)
│       ├── services/
│       │   ├── state-manager.js    # Application state
│       │   └── timezone-utils.js   # Timezone handling
│       └── visitor-logs/
│           ├── blog-content.js     # Blog content analysis
│           ├── blog-view.js        # Blog view rendering
│           ├── click-events-analysis.js  # Click event processing
│           ├── click-events-ui.js  # Click event display
│           ├── csv-export.js       # CSV export functionality
│           ├── csv-upload.js       # CSV import functionality
│           ├── paste-upload.js     # Paste import functionality
│           ├── device-matching.js  # Device fingerprint matching
│           ├── session-detection.js    # Session identification
│           ├── session-ui.js       # Session UI entry point
│           ├── summary-charts.js   # Summary visualizations
│           ├── upload-shared.js    # Shared upload utilities
│           ├── wordpress-sync.js   # WordPress sync UI
│           └── session-ui/
│               ├── index.js            # Session UI module
│               ├── events-table.js     # Events table rendering
│               ├── session-navigator.js    # Session navigation
│               ├── session-helpers.js  # Session utilities
│               └── visibility.js       # Visibility controls
│
├── supabase/
│   ├── functions/          # Edge functions
│   │   ├── _shared/                  # Shared utilities (email, cors, constants)
│   │   ├── generate-seahawks-post/   # AI blog generation (cron, 6hr)
│   │   ├── revise-seahawks-post/     # Pipeline controls (Writer/Editor/QA)
│   │   ├── rotate-daily-quote/       # Quote rotation (cron, hourly)
│   │   ├── notify-comment/           # Email notifications (webhook)
│   │   ├── batch-qa-posts/           # Manual QA processing
│   │   ├── sync-wordpress-posts/     # WordPress RSS sync (manual)
│   │   ├── sync-wordpress-comments/  # WordPress comment scraping (manual)
│   │   ├── send-newsletter/          # SendGrid email sending
│   │   ├── generate-newsletter-summary/  # AI excerpt generation
│   │   ├── preview-newsletter-content/   # HTML processing for email
│   │   ├── newsletter-webhook/       # SendGrid click/bounce tracking
│   │   ├── track-open/               # Custom open tracking pixel
│   │   └── process-notification-batches/ # Batch notification emails (cron, hourly)
│   └── migrations/         # Database migrations
│
├── tests/                  # Test suite
│   ├── setup.js            # Test configuration
│   ├── banner-quotes.test.js
│   ├── device-detector.test.js
│   ├── device-override.test.js
│   ├── escape-fund.test.js
│   ├── quotes.test.js
│   ├── routing.test.js
│   ├── integration/        # Integration tests (real API calls)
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

1. **Database**: Create Supabase project, run `setup.sql`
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

For detailed column specifications, see [`docs/database-schema.md`](docs/database-schema.md).

```mermaid
erDiagram
    %% Analytics Domain
    visitor_sessions ||--o{ page_views : "has"
    visitor_sessions ||--o{ click_events : "has"

    %% Visitor Logs Domain
    visitor_log_snapshots ||--o{ visitor_log_events : "contains"
    visitor_sessions ||--o{ visitor_log_events : "matched to"

    %% WordPress Blog Domain
    blog_posts ||--o{ blog_comments : "has"
    blog_posts ||--o{ newsletter_sends : "subject of"
    blog_posts ||--o| newsletter_summaries : "has"

    %% Seahawks AI Blog Domain
    seahawks_posts ||--o{ seahawks_posts_history : "versions"
    seahawks_posts ||--o{ seahawks_memory : "extracts"

    %% Newsletter Domain
    newsletter_sends ||--o{ newsletter_opens : "tracks"
    newsletter_sends ||--o{ newsletter_clicks : "tracks"
    newsletter_sends ||--o{ notification_queue : "queues"
    newsletter_subscribers ||--o{ newsletter_opens : "from"
    newsletter_subscribers ||--o{ newsletter_clicks : "from"

    %% Quotes Domain
    quotes ||--o| quote_settings : "current"
    quotes ||--o{ quote_rotation_history : "logged"

    %% Table definitions with key columns
    visitor_sessions {
        uuid id PK
        text session_id UK
        text device_label
        text screen_resolution
        inet ip_address
    }

    page_views {
        uuid id PK
        text session_id FK
        text page_url
        timestamptz timestamp
    }

    click_events {
        uuid id PK
        text session_id FK
        text element_type
        text element_text
    }

    visitor_log_snapshots {
        uuid id PK
        text file_name
        int total_events
        text device_label
    }

    visitor_log_events {
        uuid id PK
        uuid snapshot_id FK
        text matched_session_id FK
        text landed_url
        text device_label
    }

    blog_posts {
        uuid id PK
        int post_id UK
        text title
        text content
        timestamptz published_at
    }

    blog_comments {
        uuid id PK
        int post_id FK
        text author_name
        bool is_maki
        bool is_frank
    }

    seahawks_posts {
        serial id PK
        text slug UK
        text title
        text content
        bool visible
        int version
    }

    seahawks_posts_history {
        serial id PK
        int post_id FK
        int version
        text title
        text content
    }

    seahawks_memory {
        serial id PK
        int post_id FK
        text type
        text content
    }

    seahawks_comments {
        uuid id PK
        text message
        bool is_frank
        bool self_destruct
        bool is_deleted
    }

    newsletter_subscribers {
        uuid id PK
        text email UK
        text name
        bool is_active
    }

    newsletter_sends {
        uuid id PK
        int post_id FK
        text format
        text status
        int opens
        int clicks
    }

    newsletter_summaries {
        uuid id PK
        int post_id FK
        text summary_text
    }

    newsletter_opens {
        uuid id PK
        uuid send_id FK
        text email
        text sg_event_id UK
    }

    newsletter_clicks {
        uuid id PK
        uuid send_id FK
        text email
        text url
        text sg_event_id UK
    }

    notification_queue {
        uuid id PK
        uuid send_id FK
        text event_type
        text email
    }

    quotes {
        uuid id PK
        text text
        text type
        bool active
    }

    quote_settings {
        int id PK
        uuid current_quote_id FK
    }

    quote_rotation_history {
        uuid id PK
        uuid quote_id FK
        timestamptz rotated_at
    }

    user_banner_text {
        uuid id PK
        text text
        text author
    }

    app_settings {
        uuid id PK
        text setting_key UK
        jsonb setting_value
    }

    escape_fund {
        uuid id PK
        int total_amount
        int cat_contribution
    }
```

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
