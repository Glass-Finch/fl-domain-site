# Multi-Domain Personal Website

A sophisticated multi-domain web application featuring device-based access control, AI-powered content generation, and comprehensive analytics. The system enables secure, private communication channels while maintaining public-facing content—designed for scenarios requiring protection from digital surveillance and coercive monitoring.

## Key Capabilities

- **Device Fingerprinting**: Identifies visitors by iOS version + screen resolution, persisting across networks and IP changes
- **Conditional Content Delivery**: Different users see different content based on device recognition
- **Private Communication Channels**: Secure messaging that bypasses traditional surveillance methods
- **Decoy Content Layer**: Public-facing content masks private communication features
- **Real-time Analytics**: Track access patterns, detect surveillance attempts, log interactions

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
│  │  Main Page   │  │  Blog System │  │  Analytics Dashboard │  │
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
│  Tables:                    │  Edge Functions:                    │
│  • seahawks_posts           │  • generate-seahawks-post (cron)    │
│  • seahawks_posts_history   │  • rotate-daily-quote (cron)        │
│  • seahawks_memory          │  • notify-comment (webhook)         │
│  • seahawks_comments        │  • batch-qa-posts (manual)          │
│  • visitor_sessions         │                                     │
│  • click_events             │                                     │
│  • escape_fund              │                                     │
│  • app_settings             │                                     │
│  • quotes                   │                                     │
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

**Public Mode**: AI-generated content posted every 6 hours, integrating news via Tavily API and media via GIPHY. Presents as a standard blog to outside observers.

**Private Mode**: Accessible only to recognized devices. Provides secure messaging with features including edit/delete capabilities and time-based message expiration.

### Analytics & Monitoring (`/stats/`)

Comprehensive dashboard for tracking:

- Visitor sessions with device fingerprinting
- Geographic and temporal access patterns
- Click event analysis grouped by session
- Surveillance attempt detection
- Export capabilities for evidence collection

### Banner Communication System

Rotating banner with priority display: user messages (24hr TTL) → admin notifications → daily quotes. Provides an additional covert communication channel through seemingly innocuous quote displays.

## Project Structure

```text
fl-domain-site/
├── index.html              # Main page with conditional routing
├── cat-terms.html          # Static page (served at /cat-terms)
├── flying-monkey.html      # Static page (served at /flying-monkey)
├── analytics.js            # Visitor tracking
├── banner-quotes.js        # Banner quote system
│
├── js/                     # Core modules
│   ├── conditional-iframe.js   # Device routing logic
│   ├── device-detector.js      # Fingerprint generation
│   ├── device-override.js      # Testing utilities
│   ├── escape-fund.js          # Engagement tracking
│   └── supabase-config.js      # Database configuration
│
├── updates/                # Blog system
│   ├── index.html          # Blog listing
│   ├── app.js              # Dual-mode application
│   ├── config.js           # Persona configuration
│   └── posts/              # Individual post pages
│       ├── index.html      # Post detail page
│       └── post.js         # Post rendering logic
│
├── stats/                  # Analytics dashboard
│   ├── index.html          # Dashboard UI
│   └── js/
│       ├── utils.js            # Shared state, query helpers
│       ├── football-blog.js    # Blog post management
│       ├── escape-fund-ui.js   # Escape fund display
│       └── visitor-logs/       # Session analysis modules
│
├── shared/                 # Shared utilities
│   └── utils.js            # DateUtils, DOMUtils, StorageUtils
│
├── supabase/
│   ├── functions/          # Edge functions
│   │   ├── generate-seahawks-post/   # AI blog generation (cron)
│   │   ├── rotate-daily-quote/       # Quote rotation (cron)
│   │   ├── notify-comment/           # Email notifications (webhook)
│   │   └── batch-qa-posts/           # Manual QA processing
│   └── migrations/         # Database migrations
│
├── tests/                  # Test suite
│   ├── integration/        # API integration tests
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
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=
TAVILY_API_KEY=
GIPHY_API_KEY=
```
