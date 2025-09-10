# FrankLisk.com Domain Site

A modern domain parking page with integrated visitor analytics, featuring custom mushroom art design and comprehensive real-time tracking capabilities.

## 🚀 Quick Start

### Prerequisites
- Modern web browser
- Local web server (Python, Node.js, or PHP)
- Supabase account (free tier sufficient)

### 5-Minute Setup
1. Clone/download this repository
2. Run `python3 -m http.server 8000` in the project directory
3. Visit `http://localhost:8000` to see the site
4. Visit `http://localhost:8000/stats` for analytics dashboard
5. Login with: `admin` / `franklisk2025`

## 📊 Features Overview

### 🎨 **Main Domain Site**
- **Responsive Design**: Mobile-first with custom mushroom artwork banner
- **SEO Optimized**: Dynamic meta tags, structured data for search engines
- **Contact Integration**: Direct email contact with customizable admin email
- **Professional Layout**: Semi-transparent panels, gradient styling, Poppins font

### 📈 **Analytics System**  
- **Real-time Tracking**: Visitor sessions, page views, click events
- **Device Detection**: Browser, OS, screen resolution, device type
- **Geographic Tracking**: IP-based location (country, region, city)
- **Behavioral Analysis**: Time on site, returning visitors, interaction tracking

### 📋 **Analytics Dashboard**
- **Password Protected**: Configurable username/password authentication
- **Comprehensive Metrics**: 20+ data points with visualizations
- **Mobile Responsive**: Optimized for all device sizes
- **Live Updates**: Auto-refresh every 5 minutes with status indicators

## 🛠 Setup Instructions

### 1. Database Setup (Required for Analytics)

**Create Supabase Project:**
1. Go to [supabase.com](https://supabase.com) and create free account
2. Create new project and note your:
   - Project URL (looks like: `https://xxx.supabase.co`)
   - Anon public key (starts with `eyJhbGciOi...`)

**Run Database Schema:**
1. Open Supabase dashboard → SQL Editor
2. Copy entire contents of `setup-analytics.sql`
3. Paste and execute to create all tables and indexes

**Verify Setup:**
```sql
-- Run these queries to confirm setup worked
SELECT COUNT(*) as total_sessions FROM visitor_sessions;
SELECT COUNT(*) as total_page_views FROM page_views;  
SELECT COUNT(*) as total_clicks FROM click_events;
```

### 2. Configuration

**Update Analytics Tracking** (`analytics.js` lines 6-7):
```javascript
this.supabaseUrl = 'https://your-project.supabase.co';
this.supabaseKey = 'your-anon-key-here';
```

**Update Dashboard Config** (`stats/config.js`):
```javascript
const DASHBOARD_CONFIG = {
    credentials: {
        username: 'your_username',    // Change from 'admin'
        password: 'your_password'     // Change from 'franklisk2025'
    },
    supabase: {
        url: 'https://your-project.supabase.co',
        key: 'your-anon-key-here'
    }
    // ... other settings
};
```

### 3. Content Customization

**Main Site Content** (`index.html`):
- Banner text: Line 65 - "Reserved for Owner – Reach Out to Reclaim"
- Contact email: Line 66 - `admin@franklisk.com`
- Browser title: Controlled by `seo-config.js`

**SEO Configuration** (`seo-config.js`):
```javascript
// Update contact email
email: "your-email@yourdomain.com",

// Update page title
seo: {
    title: "YourDomain.com",
    // ... other SEO settings
}
```

**Banner Artwork** (`mushroom_art.png`):
- Replace with your own artwork (maintain white/light background)
- Recommended: Horizontal line art that tiles well
- Current size optimization: 180% of banner height

## 📁 Project Structure

```
fl-domain-site/
├── 🌐 MAIN SITE
│   ├── index.html              # Main domain parking page
│   ├── styles.css              # Site styling (banner, responsiveness)
│   ├── config.js               # Site configuration settings
│   ├── seo-config.js           # SEO metadata and structured data
│   ├── analytics.js             # Visitor tracking system
│   └── mushroom_art.png        # Banner background artwork
│
├── 📊 ANALYTICS DASHBOARD  
│   └── stats/
│       ├── index.html          # Complete dashboard (HTML+CSS+JS embedded)
│       └── config.js           # Dashboard credentials and settings
│
├── 🗄️ DATABASE
│   └── setup-analytics.sql     # Supabase schema (tables, indexes, views)
│
└── 📄 SEO & CONFIG
    ├── sitemap.xml             # Search engine sitemap
    ├── robots.txt              # Crawling instructions
    ├── vercel.json             # Vercel deployment config
    └── README.md               # This documentation
```

## 🔧 Local Development

### Running the Site

**Option 1: Python (Recommended)**
```bash
cd fl-domain-site
python3 -m http.server 8000
# Visit: http://localhost:8000
```

**Option 2: Node.js**
```bash
cd fl-domain-site  
npx serve .
# Visit: http://localhost:3000
```

**Option 3: PHP**
```bash
cd fl-domain-site
php -S localhost:8000
# Visit: http://localhost:8000
```

**Option 4: Live Server (VS Code)**
- Install "Live Server" extension
- Right-click `index.html` → "Open with Live Server"

### Accessing Analytics
- **Main Site**: `http://localhost:8000`
- **Analytics Dashboard**: `http://localhost:8000/stats`
- **Default Login**: `admin` / `franklisk2025`

## 📊 Analytics Data Collected

### 📱 **Device & Technical Data**
```javascript
{
  device_type: 'mobile|desktop|tablet',
  browser: 'Chrome|Firefox|Safari|Edge',
  operating_system: 'Windows|macOS|Linux|Android|iOS',
  screen_resolution: '1920x1080',
  language: 'en-US',
  timezone: 'America/New_York'
}
```

### 🌍 **Geographic Data** (via ipapi.co)
```javascript
{
  ip_address: '192.168.1.1',
  country: 'United States', 
  region: 'Iowa',
  city: 'Cedar Rapids'
}
```

### 👥 **Session & Behavioral Data**
```javascript
{
  session_id: 'unique_identifier',
  is_returning_visitor: true|false,
  referrer: 'https://google.com',
  landing_page: 'https://franklisk.com',
  session_start: '2025-09-10T14:30:00Z',
  session_end: '2025-09-10T14:45:00Z', 
  total_time_seconds: 900,
  page_views: 3
}
```

### 🖱️ **Interaction Data**
```javascript
{
  element_type: 'button|link|custom_event',
  element_text: 'Contact Admin',
  element_url: 'mailto:admin@franklisk.com',
  click_position: {x: 150, y: 200},
  timestamp: '2025-09-10T14:35:00Z'
}
```

## 📈 Dashboard Features

### 📊 **Key Metrics Cards**
- **Total Visitors**: All-time count with growth indicators
- **Today's Visitors**: Daily count with yesterday comparison  
- **Average Session**: Time spent on site in minutes
- **Page Views**: Total page view count

### 💡 **Quick Insights**
- **Visitor Types**: New vs returning with visual progress bar
- **Peak Hours**: Most active time periods  
- **Contact Engagement**: Email contact conversion rates

### 📈 **Interactive Charts** 
- **Daily Visitors**: 14-day trend line with area fill
- **Device Distribution**: Mobile/Desktop/Tablet doughnut chart
- **Geographic Analysis**: Top countries bar chart
- **Browser Usage**: Browser distribution pie chart

### 📋 **Detailed Tables**
- **Recent Sessions**: Live visitor activity with IP addresses
- **Page Analytics**: Most viewed pages with engagement metrics
- **User Interactions**: Click events and conversion tracking

## 🔒 Security & Privacy

### 🛡️ **Security Features**
- **Password Protection**: Dashboard requires authentication
- **Configurable Credentials**: Easy to change username/password
- **Session Management**: Automatic logout and session cleanup
- **Error Handling**: Graceful failure without exposing internals

### 🌐 **Privacy Considerations**
```javascript
// Current data collection:
✅ IP addresses (for analytics)
✅ Device fingerprinting (browser, OS, screen size)
✅ Geographic location (city-level via IP)
✅ Behavioral tracking (clicks, time on site)

// For GDPR/CCPA compliance add:
🔄 Cookie consent banner
🔄 Opt-out mechanisms  
🔄 Data retention policies
🔄 User data deletion
```

### 🔐 **Production Security Checklist**
```bash
# 1. Change default credentials
stats/config.js → Update username/password

# 2. Enable Supabase RLS (Row Level Security)
# Uncomment RLS policies in setup-analytics.sql

# 3. Environment variables (recommended)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
DASHBOARD_USERNAME=your-secure-username
DASHBOARD_PASSWORD=your-secure-password

# 4. HTTPS deployment
# Ensure site runs on HTTPS in production

# 5. Rate limiting
# Consider CloudFlare or similar for DDoS protection
```

## 🚀 Deployment Options

### ⚡ **Vercel (Recommended)**
```bash
npm install -g vercel
vercel --prod
# Automatically deploys with vercel.json config
```

### 🐙 **Netlify**
1. Drag and drop entire folder to Netlify dashboard
2. Custom domain setup automatic
3. HTTPS enabled by default

### 📄 **GitHub Pages**
```bash
git add .
git commit -m "Deploy FrankLisk.com site"
git push origin main
# Enable Pages in repository settings
```

### 🌐 **Traditional Hosting**
1. Upload all files via FTP/SFTP
2. Ensure server supports:
   - Static file serving
   - Subdirectory access (`/stats`)
   - Modern JavaScript (ES6+)

## 🧪 Testing & Development

### 📊 **Analytics Testing**
```bash
# 1. Verify data collection
Visit main site → Check browser console for "Analytics tracking initialized"

# 2. Generate test data  
Click around the site → Check Supabase dashboard for new records

# 3. Test dashboard
Visit /stats → Login → Verify charts load with real data

# 4. Test responsiveness
Resize browser → Check mobile layout adapts properly
```

### 🔍 **Common Issues & Solutions**

**❌ Charts not loading?**
```javascript
// Check browser console for errors
// Verify Supabase credentials in analytics.js
// Ensure database tables exist and have data
```

**❌ Dashboard login failing?**  
```javascript
// Check credentials in stats/config.js
// Clear localStorage: localStorage.clear()
// Check browser console for authentication errors
```

**❌ No analytics data?**
```javascript
// Check if analytics.js is loading: View Page Source
// Verify Supabase connection: Check Network tab in DevTools  
// Confirm database setup: Run verification queries
```

**❌ Mobile layout issues?**
```css
/* Check responsive breakpoints */
@media (max-width: 768px) { /* Mobile */ }
@media (min-width: 769px) and (max-width: 1024px) { /* Tablet */ }
```

## 🎨 Customization Guide

### 🎭 **Design Customization**
```css
/* Update colors in styles.css and stats/index.html */
:root {
  --pink-primary: #FF4E8A;
  --blue-secondary: #516CF1;  
  --blue-gradient-start: #5F7BF1;
  --blue-gradient-end: #8D4FF1;
}

/* Banner background */
.mushroom-bg {
  background-image: url('your-artwork.png');
  background-size: auto 180%; /* Adjust zoom level */
}
```

### 📝 **Content Updates**
```html
<!-- Banner text (index.html:65) -->
<span>Your Custom Text Here</span>

<!-- Contact email (index.html:66 + seo-config.js:13) -->
<a href="mailto:your-email@domain.com">
```

### ⚙️ **Analytics Customization**
```javascript
// Track custom events
trackCustomEvent('newsletter_signup', {source: 'footer', email: 'user@example.com'});

// Add new tracking
document.getElementById('special-button').addEventListener('click', () => {
  trackCustomEvent('special_button_clicked', {page: window.location.pathname});
});
```

## 📊 Data Export & Analysis

### 📥 **Export Data from Supabase**
```sql
-- Export visitor sessions
COPY (
  SELECT * FROM visitor_sessions 
  WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
) TO 'sessions.csv' WITH CSV HEADER;

-- Export page views
COPY (
  SELECT * FROM page_views 
  WHERE timestamp >= CURRENT_DATE - INTERVAL '30 days'  
) TO 'pageviews.csv' WITH CSV HEADER;

-- Export click events
COPY (
  SELECT * FROM click_events
  WHERE timestamp >= CURRENT_DATE - INTERVAL '30 days'
) TO 'clicks.csv' WITH CSV HEADER;
```

### 📈 **Advanced Analytics Queries**
```sql
-- Daily conversion rates
SELECT 
  DATE(vs.created_at) as date,
  COUNT(DISTINCT vs.session_id) as visitors,
  COUNT(DISTINCT ce.session_id) as contact_clicks,
  ROUND(COUNT(DISTINCT ce.session_id)::decimal / COUNT(DISTINCT vs.session_id) * 100, 2) as conversion_rate
FROM visitor_sessions vs
LEFT JOIN click_events ce ON vs.session_id = ce.session_id 
  AND ce.element_text ILIKE '%contact%'
WHERE vs.created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY DATE(vs.created_at)
ORDER BY date DESC;

-- Geographic performance
SELECT 
  country,
  COUNT(DISTINCT session_id) as visitors,
  AVG(total_time_seconds) as avg_session_duration,
  COUNT(CASE WHEN is_returning_visitor THEN 1 END) as returning_visitors
FROM visitor_sessions 
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
  AND country IS NOT NULL
GROUP BY country
ORDER BY visitors DESC;
```

## 🔧 Advanced Configuration

### 🌐 **Environment Variables** (Production)
```bash
# Create .env file (don't commit to git!)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
DASHBOARD_USERNAME=your-secure-username  
DASHBOARD_PASSWORD=your-secure-password
ADMIN_EMAIL=admin@yourdomain.com

# Load in JavaScript:
const config = {
  supabaseUrl: process.env.SUPABASE_URL || 'fallback-url',
  supabaseKey: process.env.SUPABASE_ANON_KEY || 'fallback-key'
};
```

### 🔄 **Auto-Deployment** (GitHub Actions)
```yaml
# .github/workflows/deploy.yml
name: Deploy to Production
on:
  push:
    branches: [ main ]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v2
    - name: Deploy to Vercel
      uses: amondnet/vercel-action@v20
      with:
        vercel-token: ${{ secrets.VERCEL_TOKEN }}
        vercel-org-id: ${{ secrets.ORG_ID }}
        vercel-project-id: ${{ secrets.PROJECT_ID }}
```

## 🆘 Troubleshooting

### 🚨 **Common Issues**

**"Analytics not tracking visitors"**
```bash
✅ Check browser console for JavaScript errors
✅ Verify Supabase credentials in analytics.js  
✅ Confirm database tables exist and are accessible
✅ Test with different browsers/devices
✅ Check if ad blockers are interfering
```

**"Dashboard shows no data"**
```bash
✅ Generate test data by visiting main site first
✅ Check Supabase dashboard for actual data in tables
✅ Verify dashboard config.js has correct credentials
✅ Look for network errors in browser DevTools
```

**"Site not loading properly"**
```bash
✅ Ensure web server is serving subdirectories (/stats)
✅ Check file permissions (readable by web server)
✅ Verify all files are in correct locations
✅ Test with different local server options
```

**"Mobile layout broken"**
```bash
✅ Clear browser cache and reload
✅ Test in browser DevTools responsive mode
✅ Check CSS media queries are loading
✅ Verify Tailwind CSS is loading from CDN
```

### 🆘 **Emergency Fixes**

**Reset Dashboard Access:**
```javascript
// Run in browser console on /stats page
localStorage.clear();
location.reload();
```

**Test Database Connection:**
```javascript
// Run in browser console on main site
console.log('Analytics tracker:', window.analyticsTracker);
// Should show object with sessionId
```

**Bypass Authentication** (Emergency Only):
```javascript
// Temporarily edit stats/index.html line 524-526
if (true) { // Change login condition temporarily
  localStorage.setItem('analyticsLoggedIn', 'true');
  showDashboard();
}
```

## 📞 Support & Contribution

### 🤝 **Contributing**
1. Fork the repository
2. Create feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push to branch: `git push origin feature/amazing-feature`
5. Open Pull Request

### 📋 **Issue Reporting**
When reporting issues, please include:
- Browser and version
- Device type (mobile/desktop)
- Console error messages
- Steps to reproduce
- Expected vs actual behavior

### 💡 **Feature Requests**
Current roadmap considerations:
- A/B testing capabilities
- Advanced funnel analysis
- Real-time visitor heatmaps
- Email notification system
- API endpoints for external tools

## 🔄 Version History

- **v1.0.0**: Initial domain parking page with mushroom artwork
- **v1.1.0**: Added comprehensive analytics system with Supabase integration  
- **v1.2.0**: Added password-protected dashboard with visualizations and charts
- **v1.3.0**: Enhanced responsive design, class-based architecture, and mobile optimization
- **v1.4.0**: Embedded dashboard JavaScript, added IP tracking, fixed chart rendering

---

## 📞 **Need Help?** 

**For domain transfer inquiries**: admin@franklisk.com  
**For technical support**: Create an issue in this repository  
**For customization requests**: Fork and submit pull request

---

**Built with ❤️ for domain parking and analytics tracking**