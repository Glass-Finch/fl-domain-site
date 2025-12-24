# Portfolio Admin Dashboard

Admin dashboard for Frank to manage his portfolio website (franklisk.com) without developer assistance.

## Access

- **URL:** `admin.franklisk.com`
- **Auth:** Device detection (Frank's iPhone SE) or admin password

## Features

### Contact Submissions
- View all contact form submissions
- Mark as read/unread
- Delete submissions
- Filter by status (all/unread/read/deleted)

### Content Editing
- **Hero:** Name, headline, subtitle, tagline, CTA button
- **About:** Full name, title, location
- **Work Experience:** Add/edit/remove jobs
- **Education:** Add/edit/remove entries
- **Projects:** Add/edit/remove projects
- **Skills:** Add/edit/remove skills list
- **Languages:** Add/edit/remove languages
- **Social Links:** Add/edit/remove with icon picker
- **Navigation:** Main nav and private links
- **SEO:** Title, description, keywords, OG tags
- **Footer:** Location, copyright text and URL

### Publishing
- Auto-save on edit (1.5s delay)
- Publish button triggers Vercel rebuild
- Preview button opens franklisk.com

## Files

| File | Purpose |
|------|---------|
| `index.html` | Dashboard shell, tab structure |
| `styles.css` | Mobile-first styles (iPhone SE) |
| `auth.js` | Device detection + password auth |
| `app.js` | Tab rendering, config editing, publishing |

## Setup Requirements

### 1. DNS Configuration
Add CNAME record: `admin` -> `cname.vercel-dns.com`

### 2. Vercel Dashboard
Project Settings -> Domains -> Add `admin.franklisk.com`

### 3. Supabase Settings

**Admin Password** (`app_settings` key: `admin_password`):
```json
{
  "password": "your-admin-password"
}
```

**Deploy Hook** (`app_settings` key: `deploy_hook`):
```json
{
  "url": "https://api.vercel.com/v1/integrations/deploy/..."
}
```

Get your deploy hook URL from:
Vercel Dashboard -> Project -> Settings -> Git -> Deploy Hooks

## Design Constraints

- **Mobile-first:** iPhone SE (375x667px)
- **Touch targets:** 44x44px minimum
- **Input fonts:** 16px minimum (prevents iOS zoom)
- **Single column:** No horizontal scroll

## Testing

Add `?preview=iphone-se` to URL to simulate iPhone SE viewport.

## Dependencies

- `/js/supabase-config.js` - Supabase client
- `/js/conditional-iframe.js` - Device detection (`isFrank()`)
- Supabase CDN for client library

## Future Improvements

- [ ] Image/media library uploads
- [ ] Version history with restore
- [ ] WYSIWYG live preview
- [ ] Reply to contact submissions
- [ ] Drag-to-reorder for arrays
