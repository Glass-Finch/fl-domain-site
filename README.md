# CatMoodyIsAbusive.com Domain Site

Modern domain parking page with visitor analytics and user-editable banner system.

## Quick Start

```bash
# Run local server
python3 -m http.server 8000

# View site
open http://localhost:8000

# Access analytics dashboard
open http://localhost:8000/stats
# Login: admin / franklisk2025
```

## Project Structure

```
fl-domain-site/
├── index.html              # Main domain page
├── analytics.js            # Visitor tracking
├── banner-quotes.js        # Quote/banner system
├── styles.css              # Site styling (includes modal theme)
├── config.js               # Site configuration
├── seo-config.js           # SEO metadata
├── mushroom_art.png        # Banner background
├── paper_texture.png       # Modal background texture
├── setup.sql               # Complete database schema
├── components/             # Reusable components
│   ├── banner-edit-modal.js
│   └── quote-modal.js
├── shared/                 # Shared utilities
│   ├── utils.js
│   ├── colors.js
│   └── table-styles.js
├── stats/                  # Analytics dashboard
│   ├── index.html
│   ├── config.js
│   └── js/                 # Dashboard modules
└── supabase/               # Edge Functions & automation
    ├── README.md           # Deployment guide
    ├── functions/rotate-daily-quote/
    ├── deploy.sh           # Deployment script
    └── test_function.sh    # Testing script
```

## Setup

### 1. Database Setup

Create Supabase project:
1. Go to supabase.com
2. Create project, note URL and anon key
3. Open SQL Editor
4. Paste contents of `setup.sql`
5. Execute

### 2. Configuration

Update Supabase credentials in `js/supabase-config.js`:

```javascript
const SUPABASE_URL = 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = 'your-anon-key';
```

Update dashboard credentials in `stats/config.js`:

```javascript
credentials: { username: 'admin', password: 'your-password' }
```

### 3. Edge Function Deployment (Optional)

If you want automated quote rotation:

```bash
brew install supabase/tap/supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF
./supabase/deploy.sh
```

Then set up cron job in Supabase Dashboard (see `supabase/README.md`).

## Features

### Banner System - "Message in a Bottle"

**Priority:**
1. User-editable banner (24 hour display)
2. Notifications (admin-configured)
3. Daily quotes (auto-rotates every 24 hours)

Users can click the edit icon to submit custom messages with an optional signature. The interface features a vintage "Message in a Bottle" theme with weathered paper texture, torn edges, and handwritten/typewriter fonts. Messages display for 24 hours before being replaced by the daily quote.

**Modal Design:**
- Authentic paper texture background (`paper_texture.png`)
- Jagged/torn paper edges using SVG clip-paths
- Oooh Baby font for handwritten elements (headings, signatures)
- Special Elite font for typewriter-style text
- Semi-transparent input fields showing texture
- Responsive design for mobile and desktop

Quotes rotate automatically using weighted distribution to avoid repetition.

### Analytics Dashboard

**Sections:**
- Overview (key metrics, daily traffic, recent sessions)
- Visitors (session analysis, unique visitors, returning visitors)
- Geographic (country/region/city distribution)
- Devices (browser/OS/device breakdowns)
- Interactions (click events, engagement tracking)
- Quotes (daily quote management, rotation timer)
- Banner Edits (user edit history, active banner tracking)
- Settings (data management, filtering, export)

**Data Collected:**
- Sessions: IP, location, device, browser, duration
- Page Views: URLs visited, time on page
- Click Events: User interactions
- Banner Edits: User submissions, IP, location, timestamp

**Controls:**
- Time Periods: 24h, 7d, 30d, 90d, All Time
- Date Range: Custom start/end selection
- Timezone: Auto, EST, CST, MST, PST, UTC
- IP Filtering: Exclude IPs from analytics (supports multiple IPs)
- Table Management: Sortable columns, resizable widths
- CSV Export: Comprehensive export of all analytics data

## Customization

### Banner Content

Edit default quote fallback in `banner-quotes.js`:

```javascript
this.fallbackQuote = {
    text: 'Your custom fallback text',
    author: 'Author Name'
};
```

### Colors & Design

Update brand colors in `shared/colors.js`:

```javascript
export const ChartColors = {
    primary: '#your-color',
    // ...
};
```

Replace `mushroom_art.png` with your background artwork.

### Modal Theme

The modals use a vintage parchment theme with custom fonts loaded in `index.html`:
- **Oooh Baby**: Handwritten cursive for headings and signatures
- **Special Elite**: Typewriter monospace for body text

To customize the modal appearance, edit the modal styles in `styles.css`:

```css
#banner-edit-modal-inner {
    background: url('/paper_texture.png');
    /* Adjust colors, padding, shadows */
}
```

Replace `paper_texture.png` to change the paper background texture.

### SEO Content

Update `seo-config.js`:

```javascript
email: "your-email@domain.com",
seo: {
    title: "YourDomain.com",
    description: "Your domain description..."
}
```

## Deployment

### Vercel (Recommended)

```bash
npm install -g vercel
vercel --prod
```

### Supabase Edge Functions (Optional)

For automated quote rotation:

```bash
./supabase/deploy.sh
```

See `supabase/README.md` for details.

### Other Hosting Options
- **Netlify**: Drag/drop folder or connect GitHub repo
- **GitHub Pages**: Enable in repo settings (static hosting)
- **Traditional**: Upload via FTP/SFTP to any web host

## Security

Production checklist:
- Change default credentials in `stats/config.js`
- Enable HTTPS deployment
- Update contact email addresses
- Review Supabase RLS policies in `setup.sql`

## Development

### Local Testing

```bash
# Test analytics tracking
Visit main site, check console for "Analytics tracking initialized"

# Test dashboard
Visit /stats, login, verify data loads

# Test banner editing
Click edit icon on banner, submit test text
```

### Common Issues

**Analytics not working:**
- Check Supabase credentials in `js/supabase-config.js`
- Verify database tables exist in Supabase dashboard
- Check browser console for errors

**Dashboard login failing:**
- Verify credentials in `stats/config.js`
- Clear localStorage: `localStorage.clear()`

**No data showing:**
- Generate test data by visiting main site
- Check Supabase dashboard for records
- Verify time period filters

**Banner not updating:**
- Check realtime subscription in console
- Verify `user_banner_text` table exists
- Check 24-hour expiration logic

**Quote not rotating:**
- Run `./supabase/test_function.sh`
- Check `supabase/README.md` for troubleshooting

## Documentation

- `supabase/README.md` - Quote rotation system
- `setup.sql` - Database schema
- Inline code comments throughout
