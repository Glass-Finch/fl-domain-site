# RSVP Page

Private invitation page at `rsvp.franklisk.com` for Frank to RSVP to a Vashon Island trip.

## Overview

- **URL**: `rsvp.franklisk.com` (rewrites to `/rsvp/` via vercel.json)
- **Access**: Frank only (device detection via `isFrank()`)
- **Fallback**: Generic 404 page for non-Frank visitors

## Features

### Device-Gated Access
Uses the same device fingerprinting as the rest of the site. Non-Frank visitors see a generic "Page Not Found" message with no indication the RSVP page exists.

### Flight Details Post-it
Sticky note overlay with flight information:
- Date: Feb 3, 2026
- Flight 1: Cedar Rapids to Denver (UA514)
- Flight 2: Denver to Seattle (UA1865)
- Handwritten style using Caveat font

### RSVP Options
1. **"I'm Ready, Mr. Miyagi!"** - Accepts the invitation
2. **"I Need More Time..."** - Opens date picker for February 2026

### Dynamic Confirmation Messages
- **Yes**: "You pressed the button. No take-backs..."
- **Need Time**: Calculates difference from Feb 3rd and shows "I've waited 5 months—what's [X more days/weeks]?"

### Email Notifications
Triggers `notify-rsvp` edge function which:
- Stores response in `rsvp_responses` table
- Sends styled email notification via Resend API
- Email uses cozy teal aesthetic matching the page

## Database

### Table: `rsvp_responses`
```sql
CREATE TABLE rsvp_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    response TEXT NOT NULL CHECK (response IN ('yes', 'need_time')),
    preferred_date DATE,
    device_fingerprint TEXT,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Edge Function

### `notify-rsvp`
- **Trigger**: Direct POST from RSVP page
- **Deployment**: `npx supabase functions deploy notify-rsvp --no-verify-jwt`
- **Health check**: `GET /functions/v1/notify-rsvp/health`

## Analytics Events

| Event | Details |
|-------|---------|
| `rsvp_page_view` | Page loaded, includes `is_frank` flag |
| `rsvp_button_click` | Button clicked: `yes`, `need_time`, `never_mind`, `submit_date` |
| `rsvp_submitted` | Successfully submitted: `response`, `preferred_date` |
| `rsvp_error` | Submission failed: `response`, `error` |

## Styling

- **Background**: Light teal (`#e8f4f3`)
- **Post-it**: Pastel yellow (`#fff9c4`) with Caveat handwriting font
- **Date picker**: Dark gray (`#4a4a4a`) with light button
- **Buttons**: Teal primary, outlined secondary

## Configuration

RSVP content is stored in Supabase `app_settings` table with key `rsvp_config`:

```javascript
// Config includes:
{
    eventDate: '2026-02-03',     // Original ticket date
    maxDate: '2026-02-28',       // Last selectable date
    minNoticeDays: 2,            // 48hr minimum notice
    deadline: 'January 22nd',   // Display text
    faqHeader: 'Pajama Party Q&A',
    strings: { ... },           // UI strings (buttons, labels)
    postit: { ... },            // Flight details
    messages: { ... },          // Confirmation messages
    faq: [ ... ]                // Q&A content
}
```

**To update config:**
1. Edit `rsvp_config` in Supabase `app_settings` table
2. Run `npm run build` (generates `/rsvp-config.js`)
3. Commit the regenerated file

The page loads instantly with defaults, then fetches fresh config from Supabase in the background.

## Files

| File | Purpose |
|------|---------|
| `/rsvp/index.html` | Main RSVP page with async config loading |
| `/rsvp/rsvp-utils.js` | Pure utility functions (accept config parameter) |
| `/rsvp/rsvp.css` | Page styles |
| `/rsvp-config.js` | ⚠️ AUTO-GENERATED from Supabase `rsvp_config` |
| `supabase/functions/notify-rsvp/index.ts` | Email notification function |
| `supabase/migrations/*_rsvp_responses.sql` | Database migration |
