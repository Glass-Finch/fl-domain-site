<p align="center">
  <img src="assets/images/portfolio/2025-12-17_frank-portrait-background.png" alt="Frank at sunset, the portrait on franklisk.com" width="480">
</p>

<h1 align="center">The Frank Network</h1>

<p align="center">
  <strong>One person. A whole constellation of live websites. One small codebase. Nothing in the middle.</strong>
</p>

<p align="center">
  <a href="https://franklisk.com/?device=frank"><strong>franklisk.com</strong></a> &nbsp;·&nbsp;
  <a href="https://fucktheseahawks.com/?device=frank">fucktheseahawks.com</a> &nbsp;·&nbsp;
  <a href="https://summersavefile.com/?device=frank">summersavefile.com</a> &nbsp;·&nbsp;
  <a href="https://rsvp.franklisk.com/?device=frank">the Vashon Island party</a>
</p>

<p align="center">
  <img alt="Tests" src="https://img.shields.io/badge/tests-649-5fe3d6?style=flat-square">
  <img alt="Edge functions" src="https://img.shields.io/badge/edge_functions-20-a78bfa?style=flat-square">
  <img alt="Platform in the middle" src="https://img.shields.io/badge/platform_in_the_middle-none-ff6fb5?style=flat-square">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-ffd86b?style=flat-square">
</p>

<p align="center"><em>Every link above carries <code>?device=frank</code> so you get the full view, the one he sees.</em></p>

---

This is what it looks like when one engineer decides to own our whole corner of the internet instead of renting it. Several live domains, each answering with the right page for the address you typed, every one of them driven from a single source of truth, all of it tested to the teeth, and not one platform, CMS or landlord deciding what any of it says or who gets to see it. A portfolio, a blog that writes itself, a newsletter, an admin console, and an analytics dashboard, all shipping from one small codebase that a single person built and runs.

Most companies need a team and a six-figure stack to run this much surface area. This is one woman and a Supabase project.

## What it runs

- **A portfolio** (franklisk.com), with a live admin dashboard that edits every field, banner and setting without anyone touching code.
- **A blog that writes itself** (fucktheseahawks.com): an eight-step AI pipeline posts new content every six hours, remembers its own jokes so it never repeats them, and hard-rejects anything that breaks voice. More on that below, because it is the best part.
- **A newsletter** (summersavefile.com), with AI-written summaries, open and click tracking, and real delivery.
- **An analytics dashboard** that tracks sessions, clicks and patterns across every domain at once.
- **A private RSVP page** (the Vashon Island Pajama Party) and a handful of alias domains, all routed from the same config.

<table>
  <tr>
    <td><a href="https://franklisk.com/?device=frank"><img src="docs/site/frank-lisk.webp" alt="Frank Lisk: the portfolio" width="380"></a></td>
    <td><a href="https://fucktheseahawks.com/?device=frank"><img src="docs/site/fuck-the-seahawks.webp" alt="Fuck the Seahawks: a post on the blog" width="380"></a></td>
  </tr>
  <tr>
    <td><a href="https://summersavefile.com/?device=frank"><img src="docs/site/summer-save-file.webp" alt="Summer Save File: its pixel-art banner" width="380"></a></td>
    <td><a href="https://franklisk.com/notfrank/?device=frank"><img src="docs/site/not-frank-lisk.webp" alt="Not Frank Lisk: a closed wooden door in the dark" width="380"></a></td>
  </tr>
</table>

<p align="center">
  <img src="assets/images/rsvp/Vashon-Island-Slumber-Party-Card.png" alt="The Vashon Island Pajama Party invite, drawn as a trading card" width="300">
</p>

## The headline act: a blog that runs itself

<p align="center">
  <img src="seahawks/images/FuckTheSeahawks-1.png" alt="Fuck the Seahawks" width="440">
</p>

fucktheseahawks.com is not a blog someone updates. It is a blog that updates itself, in a specific voice, on a six-hour cron, through a pipeline that would not embarrass a newsroom:

1. **Topic selection** (Claude picks what to write about)
2. **News fetch** (Tavily pulls the real story)
3. **Draft** (a first pass in the house voice)
4. **Editorial review** (a second model edits it)
5. **QA with memory** (jokes, metaphors and sign-offs are stored so the next post never repeats them)
6. **Code validation** (hard-rejects forbidden names, stage directions and format breaks)
7. **GIF selection** (optional, via GIPHY)
8. **Save**

Seven of those steps are quality control. That is the difference between an AI content farm and a thing with a point of view. There is a public persona the world reads and a second, device-aware mode the same router serves, previewable with `?device=frank`.

## Device-aware routing

The site knows which device is asking and serves the page that device should see, by a fingerprint of iOS version and screen resolution that holds steady across WiFi, cellular and VPN, so it does not fall over the moment someone changes networks. Different visitors, different pages, one build. Test modes (`?device=...`) let a developer preview each path locally.

## Single source of truth

Everything flows from Supabase. Config, domains, SEO, routing, banners, blog posts, newsletter: it all lives in the database, and `build.js` generates the static config and pages from it. Nothing is hardcoded in two places to drift apart. Change a value once, rebuild, ship. This is the discipline that lets one person run this many moving parts without it collapsing.

## Message in a Bottle

The thin strip across the top of every site is a banner with a stack of moods. On an ordinary day it rotates one literary quote from a hand-picked list, a new one each day, chosen by a weighted shuffle in the `rotate-daily-quote` function so the same line never comes back too soon. Tap the pencil and you can leave a **Message in a Bottle**: a note that rides the banner for everyone and then disappears after 24 hours. Pin a longer-lived notification over the top when something needs to stay put, and it steps aside on its own when it is taken down. Three layers, one strip, decided in priority order by a single database view. Safety-grade plumbing, run for the fun of it.

## It says as little as possible about where a real person is

A deliberate privacy stance, not an afterthought. The location block, place keywords, address markup, service area and the "where is he located" FAQ were all stripped from the SEO config and the templates. `dropLocation()` in `build.js` blanks any stored location at build time and scrubs place names from titles, keywords and descriptions, so a stale value in the database never reaches a page. Cities inside dated work and education history stay, because every one of them has an end date. Owning your corner of the internet includes choosing what it refuses to say about you.

## Architecture

Host-based rewrites in `vercel.json` route each domain to its folder. Everything static is generated from Supabase by `build.js`; the dynamic work runs in 20 edge functions.

```text
┌─────────────────────────────────────────────────────────────────┐
│                       Vercel (static host)                       │
│   portfolio · seahawks blog · newsletter · admin · analytics     │
│                   routed by Host header + device                 │
└───────────────────────────────┬─────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────┐
│                            Supabase                              │
│   source of truth for all config · 20 edge functions ·          │
│   AI blog pipeline (cron) · newsletter · analytics · quotes      │
└──────────────────────────────────────────────────────────────────┘
```

## Edge functions (the dynamic layer)

- **`generate-seahawks-post`**: Trigger: Cron (6h) · Purpose: The eight-step AI blog pipeline
- **`revise-seahawks-post`**: Trigger: API · Purpose: Writer / Editor / QA pipeline controls
- **`rotate-daily-quote`**: Trigger: Cron (hourly) · Purpose: Banner quote rotation
- **`send-newsletter`**: Trigger: API · Purpose: Newsletter delivery via SendGrid
- **`generate-newsletter-summary`**: Trigger: API · Purpose: AI excerpt generation
- **`newsletter-webhook` / `track-open`**: Trigger: Events · Purpose: Click, bounce and open tracking
- **`notify-comment` / `notify-portfolio-contact` / `notify-rsvp`**: Trigger: Webhook/API · Purpose: Email notifications
- **`sync-wordpress-posts` / `sync-wordpress-comments`**: Trigger: Manual · Purpose: Import from external WordPress
- **`check-function-health`**: Trigger: API · Purpose: Health checks

Plus batch QA, notification batching, mirror-domain sync and more: 20 in all, documented in `supabase/README.md`.

## Quick start

```bash
npm install
python3 -m http.server 8000     # serve the static build locally
```

Full setup (Supabase project, SQL schema order, edge function deploy, admin auth) is in [`CLAUDE.md`](CLAUDE.md), which is the technical bible for this repo.

## Testing

```bash
npm test                  # unit tests
npm run test:integration  # real Supabase calls
npm run test:smoke        # post-deploy smoke tests across all domains
npm run test:all
```

**649 tests.** Unit tests on every PR, integration on merge to main, smoke tests auto-run after each production deploy and email on failure. CI in `.github/workflows/ci.yml`.

## For developers

[`CLAUDE.md`](CLAUDE.md) is the full technical reference: code style, testing rules, database operations, edge function deployment, the commit workflow, and the single-source-of-truth pattern. Read it before you touch a generated file.

## Licence

**MIT.**

## What this site collects

Most Glass Finch tools collect nothing at all. This one is the exception, and it says so. The Frank Network recognises a device by its iOS version, screen size and browser so it can show the right page, and it runs its own analytics: sessions, clicks and patterns across every domain, plus opens and clicks on the newsletter. Nothing is sold and nothing goes to an ad network. The code is open so that anyone can read exactly what is counted and how.

## Who makes this

We are **Maki Lisk** (King Maki Lisk), a software and data engineer who came up through Apprenti at Microsoft and went on to Northwestern Mutual. We are also an author, an artist, a mother of eight, a sound healer and frequency advisor, and a write-in candidate for president. We design, build and run every piece of this network ourselves.

Glass Finch Development Studios and Cerebral Magic are ours too. Who we are, and how everything we build fits together, is told once, on [the King Maki Lisk README](https://github.com/makijurowski/KingMakiLisk#the-family).

<!-- The same footer closes every README we have. -->
---

**Use it.** Tap a picture to see it full size, or a name to open the site.

<table>
  <tr>
    <td align="center"><a href="https://maki-lisk.vercel.app/img/sites/starwoven.webp"><img src="https://maki-lisk.vercel.app/img/sites/starwoven.webp" alt="Starwoven, a picture of the site" width="220"></a><br><a href="https://starwoven.app"><strong>Starwoven</strong></a></td>
    <td align="center"><a href="https://maki-lisk.vercel.app/img/sites/deception-pass.webp"><img src="https://maki-lisk.vercel.app/img/sites/deception-pass.webp" alt="Deception Pass, a picture of the site" width="220"></a><br><a href="https://deception-pass.vercel.app"><strong>Deception Pass</strong></a></td>
    <td align="center"><a href="https://maki-lisk.vercel.app/img/sites/transtrackr.webp"><img src="https://maki-lisk.vercel.app/img/sites/transtrackr.webp" alt="TransTrackr, a picture of the site" width="220"></a><br><a href="https://transtrackr.vercel.app"><strong>TransTrackr</strong></a></td>
  </tr>
  <tr>
    <td align="center"><a href="https://maki-lisk.vercel.app/img/sites/transcribe-me.webp"><img src="https://maki-lisk.vercel.app/img/sites/transcribe-me.webp" alt="TranscribeMe, a picture of the site" width="220"></a><br><a href="https://transcribe-me-site.vercel.app"><strong>TranscribeMe</strong></a></td>
    <td align="center"><a href="https://maki-lisk.vercel.app/img/sites/audio-queendom.webp"><img src="https://maki-lisk.vercel.app/img/sites/audio-queendom.webp" alt="Audio Queendom, a picture of the site" width="220"></a><br><a href="https://fl-server-site.vercel.app"><strong>Audio Queendom</strong></a></td>
    <td align="center"><a href="https://maki-lisk.vercel.app/img/sites/trials-of-the-fairies.webp"><img src="https://maki-lisk.vercel.app/img/sites/trials-of-the-fairies.webp" alt="Trials of the Fairies, a picture of the site" width="220"></a><br><a href="https://yugioh.shubadub.com"><strong>Trials of the Fairies</strong></a></td>
  </tr>
</table>

**Read it:** [King Maki Lisk](https://maki-lisk.vercel.app) | [The Book of Maki](https://maki-lisk.vercel.app/#read) | [Short stories](https://maki-lisk.vercel.app/stories/) | [The Mother on Paper](https://maki-lisk.vercel.app/receipts/the-mother-on-paper.html) | [The Giving Ledger](https://maki-lisk.vercel.app/giving/) | [Letters from a Ghost](https://lettersfromaghost.com)

**Watch it:** [Hotel Deadland](https://maki-lisk.vercel.app/hotel-deadland/) | [YouTube](https://www.youtube.com/@MakiLisk77) | [TikTok](https://www.tiktok.com/@makijane0)

**Find us:** [LinkedIn](https://www.linkedin.com/in/makijurowski) | [Instagram](https://www.instagram.com/makimotherfuckinglisk) | [Reddit](https://www.reddit.com/user/Qthulu) | [makijurowski](https://github.com/makijurowski) | [Glass Finch](https://github.com/Glass-Finch)
