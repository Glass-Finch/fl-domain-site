# Portfolio Admin Dashboard

Admin dashboard for Frank to manage his portfolio website (franklisk.com) without developer assistance.

## Access

- **URL:** `admin.franklisk.com`
- **Auth:** Device detection (Frank's iPhone SE) or admin password

## User Stories

**As Frank, I want to:**
- Access the admin from my phone without having to enter a password or login
- Use a case-insensitive password with a password hint on failure
- Stay logged in so I don't have to re-authenticate every time
- Manage contact form submissions in one place without checking email
- Reply to contact form submissions directly
- Delete messages without permanently losing them
- Change where contact form submissions get sent
- Edit my Home section (name, headline, tagline) easily
- Update footer info (location, copyright) in one place
- Edit SEO settings so I can control how search engines see my page
- Have my changes saved on my device so I don't lose work
- Have changes auto-save with a save button that gives feedback
- Toggle sections on/off and hide them from the menu
- Make my site invisible to web search and AI crawlers when I want
- Reorder navigation items by dragging instead of deleting and re-adding
- Easily add/edit/remove items in my resume sections
- See a preview of what I'm editing so I know which section changes
- Read plain English descriptions of settings that aren't straightforward
- Not deal with technical fields like anchor tags or href values
- Toggle between editing and previewing the full site as I make changes
- See changes reflected in real-time as I type
- Understand what technical fields mean via inline helper text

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
- Live preview with real-time updates via PostMessage

## Files

| File | Purpose |
|------|---------|
| `index.html` | Dashboard shell, tab structure |
| `styles.css` | Mobile-first styles (iPhone SE) |
| `auth.js` | Device detection + password auth |
| `app.js` | Tab rendering, module initialization |
| `config-editor.js` | Simple field editing with auto-save |
| `array-editor.js` | Array CRUD (jobs, skills, social, etc.) |
| `contacts.js` | Contact form viewer + reply |
| `preview.js` | Live preview with PostMessage |
| `deploy.js` | Publish button + Vercel deploy hook |
| `constants.js` | UI strings and configuration |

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
- [ ] WYSIWYG live preview (Phase 6)
