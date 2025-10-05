# FrankLisk.com Domain Site

Modern domain parking page with comprehensive visitor analytics and professional TailAdmin-inspired dashboard.

## 🚀 Quick Start

```bash
# 1. Run local server
python3 -m http.server 8000

# 2. View site
open http://localhost:8000

# 3. Access analytics dashboard  
open http://localhost:8000/stats
# Login: admin / franklisk2025
```

## 📁 Project Structure

```
fl-domain-site/
├── index.html              # Main domain page
├── analytics.js             # Visitor tracking system  
├── styles.css              # Site styling
├── config.js               # Site configuration
├── seo-config.js           # SEO metadata
├── mushroom_art.png        # Banner background
├── setup-analytics.sql     # Database schema
└── stats/
    ├── index.html          # Analytics dashboard
    └── config.js           # Dashboard config
```

## ⚙️ Setup

### 1. Database Setup

**Create Supabase Project:**
1. Go to [supabase.com](https://supabase.com)
2. Create project → Note URL and anon key
3. SQL Editor → Paste `setup-analytics.sql` → Execute

### 2. Configuration  

**Update credentials in 2 files:**

`analytics.js` (lines 6-7):
```javascript
this.supabaseUrl = 'https://your-project.supabase.co';
this.supabaseKey = 'your-anon-key';
```

`stats/config.js`:
```javascript
credentials: { username: 'admin', password: 'your-password' },
supabase: { url: 'your-url', key: 'your-key' }
```

## 🎨 Customization

### Banner Content
```html
<!-- index.html:69 - Change banner text -->
<a href="mailto:your-email@domain.com">Contact <span class="font-bold">your-email@domain.com</span> to claim this domain</a>
```

### Colors & Design
```css
/* styles.css - Update brand colors */
.disclaimer-backdrop {
    background: linear-gradient(135deg, your-color-1, your-color-2);
}

/* Replace mushroom_art.png with your artwork */
.mushroom-bg {
    background-image: url('your-artwork.png');
}
```

### SEO Content
```javascript
// seo-config.js - Update for your domain
email: "your-email@domain.com",
seo: {
    title: "YourDomain.com",
    description: "Your domain description..."
}
```

## 📊 Analytics Features

### Dashboard Sections
- **Overview**: Key metrics, daily traffic, recent sessions
- **Visitors**: Visitor analysis and session details  
- **Geographic**: Country/location distribution
- **Devices**: Browser and device breakdowns
- **Interactions**: Click events and user engagement
- **Settings**: Dashboard configuration and data management

### Data Collected
- **Sessions**: IP, location, device, browser, duration
- **Page Views**: URLs visited, time on page
- **Click Events**: User interactions and conversions
- **Geographic**: Country, region, city (via IP)

### Controls
- **Time Periods**: 24h, 7d, 30d, 90d, All Time
- **Date Range**: Custom start/end date selection
- **Timezone**: Auto, EST, CST, MST, PST, UTC
- **Data Management**: Export, reset, filtering

## 🚀 Deployment

### Vercel (Recommended)
```bash
npm install -g vercel
vercel --prod
```

### Other Options
- **Netlify**: Drag/drop folder
- **GitHub Pages**: Enable in repo settings
- **Traditional**: Upload via FTP/SFTP

## 🔒 Security

### Production Checklist
```bash
✅ Change default credentials (stats/config.js)
✅ Enable HTTPS deployment
✅ Update contact email addresses
✅ Enable Supabase RLS (setup-analytics.sql)
```

## 🛠 Development

### Local Testing
```bash
# Test analytics tracking
Visit main site → Check console for "Analytics tracking initialized"

# Test dashboard
Visit /stats → Login → Verify data loads

# Test responsiveness  
Resize browser → Check mobile layouts
```

### Common Issues

**Analytics not working?**
- Check Supabase credentials in `analytics.js`
- Verify database tables exist
- Check browser console for errors

**Dashboard login failing?**
- Verify credentials in `stats/config.js`  
- Clear localStorage: `localStorage.clear()`

**No data showing?**
- Generate test data by visiting main site
- Check Supabase dashboard for records
- Verify time period filters

## 📞 Support

- **Domain inquiries**: admin@franklisk.com
- **Technical issues**: Create GitHub issue
- **Documentation**: See inline code comments

---

**Built with modern web technologies for domain parking and analytics**