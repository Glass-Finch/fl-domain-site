# FrankLisk.com Domain Site

A modern domain parking page with integrated visitor analytics, featuring a custom mushroom art banner and comprehensive tracking capabilities.

## 🚀 Features

- **Responsive Design**: Mobile-first design with custom mushroom artwork background
- **Real-time Analytics**: Comprehensive visitor tracking with Supabase integration
- **SEO Optimized**: Dynamic meta tags, structured data, and search engine optimization
- **Contact Integration**: Direct email contact with admin functionality
- **Password-Protected Dashboard**: Analytics dashboard at `/stats` route

## 📊 Analytics System

### Overview
The site includes a comprehensive analytics system that tracks visitor behavior, device information, and engagement metrics using Supabase as the backend database.

### What We Track
- **Visitor Sessions**: Unique sessions with device and location data
- **Page Views**: Individual page visits with time tracking
- **Click Events**: User interactions and button clicks
- **Device Info**: Browser, OS, screen resolution, device type
- **Geographic Data**: Country, region, city (via IP geolocation)
- **Behavioral Data**: Time on site, returning vs new visitors

### IP Geolocation
The system uses **ipapi.co** (free tier) for IP geolocation:
- **Service**: https://ipapi.co/json/
- **Rate Limits**: 1,000 requests/day (free tier)
- **Data Collected**: IP address, country, region, city
- **Privacy**: No API key required, anonymous requests
- **Fallback**: Gracefully handles API failures

*Note: For production with high traffic, consider upgrading to ipapi.co paid plan or switching to alternatives like IPStack or MaxMind.*

## 🛠 Setup Instructions

### 1. Supabase Database Setup

1. **Create a Supabase Project**
   - Go to [supabase.com](https://supabase.com)
   - Create a new project
   - Note your project URL and anon key

2. **Run the Database Schema**
   - Open your Supabase dashboard
   - Go to the SQL Editor
   - Copy and paste the contents of `setup-analytics.sql`
   - Execute the SQL to create all necessary tables and indexes

3. **Verify Tables Created**
   ```sql
   -- Run these queries to verify setup
   SELECT COUNT(*) as total_sessions FROM visitor_sessions;
   SELECT COUNT(*) as total_page_views FROM page_views;
   SELECT COUNT(*) as total_clicks FROM click_events;
   ```

### 2. Configuration

Update the following files with your Supabase credentials:

**analytics.js** (lines 6-7):
```javascript
this.supabaseUrl = 'YOUR_SUPABASE_URL';
this.supabaseKey = 'YOUR_SUPABASE_ANON_KEY';
```

**stats/index.html** (lines 130-131):
```javascript
const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_KEY = 'YOUR_SUPABASE_ANON_KEY';
```

### 3. Dashboard Access

**Default Credentials** (⚠️ Change these immediately!):
- Username: `admin`
- Password: `franklisk2025`

**To Change Credentials**:
Edit `stats/index.html` lines 136-137:
```javascript
const VALID_USERNAME = 'your_username';
const VALID_PASSWORD = 'your_secure_password';
```

## 📁 File Structure

```
fl-domain-site/
├── index.html              # Main domain page
├── analytics.js             # Analytics tracking system
├── config.js               # Site configuration
├── seo-config.js           # SEO and meta data configuration
├── styles.css              # Custom styles
├── mushroom_art.png        # Banner background artwork
├── setup-analytics.sql     # Database schema for Supabase
├── stats/
│   └── index.html          # Password-protected analytics dashboard
├── sitemap.xml             # Search engine sitemap
├── robots.txt              # Search engine crawling rules
└── README.md               # This file
```

## 🔧 Local Development

### Running Locally

Choose one of these methods to run a local server:

**Option 1: Python (recommended)**
```bash
python3 -m http.server 8000
```

**Option 2: Node.js**
```bash
npx serve .
```

**Option 3: PHP**
```bash
php -S localhost:8000
```

Then visit `http://localhost:8000` in your browser.

### Accessing Analytics Dashboard

Visit `http://localhost:8000/stats` and use the login credentials to access the dashboard.

## 📈 Analytics Dashboard Features

### Key Metrics
- Total visitors count
- Today's visitor count
- Average session duration
- Total page views

### Visualizations
- **Daily Visitors Chart**: Line chart showing visitor trends over the last 7 days
- **Device Types**: Doughnut chart showing mobile vs desktop vs tablet usage
- **Geographic Distribution**: Bar chart showing top countries
- **Browser Distribution**: Pie chart showing browser usage

### Data Tables
- **Recent Sessions**: Real-time table showing latest visitor sessions with location, device, and duration

### Auto-Refresh
- Dashboard automatically refreshes every 5 minutes
- Real-time session tracking

## 🔒 Security Considerations

### Production Recommendations

1. **Change Default Credentials**: Update dashboard username/password
2. **Enable Supabase RLS**: Uncomment Row Level Security policies in `setup-analytics.sql`
3. **HTTPS Only**: Ensure site runs on HTTPS in production
4. **Rate Limiting**: Consider implementing rate limiting for analytics endpoints
5. **API Keys**: Store sensitive keys in environment variables

### Privacy Compliance

For GDPR/CCPA compliance, consider:
- Adding cookie consent banner
- Implementing opt-out mechanisms
- Data retention policies
- User data deletion capabilities

## 🎨 Customization

### Banner Design
- **Background Image**: Replace `mushroom_art.png` with your own artwork
- **Text Colors**: Modify gradient colors in `styles.css`
- **Layout**: Adjust panel positioning and sizing

### Content Updates
- **Domain Text**: Update banner text in `index.html`
- **Contact Email**: Change email address in `index.html` and `seo-config.js`
- **SEO Data**: Modify metadata in `seo-config.js`

### Analytics Customization
- **Custom Events**: Use `trackCustomEvent(eventName, eventData)` function
- **Additional Metrics**: Add new tables/fields to track specific data
- **Dashboard Styling**: Customize charts and layout in `stats/index.html`

## 🚀 Deployment

### Vercel Deployment
The site includes `vercel.json` for easy Vercel deployment:

```bash
vercel --prod
```

### Other Platforms
- **Netlify**: Drag and drop the entire folder
- **GitHub Pages**: Push to GitHub and enable Pages
- **Traditional Hosting**: Upload all files via FTP/SFTP

## 📞 Support

### Troubleshooting

**Analytics Not Working?**
1. Check browser console for errors
2. Verify Supabase credentials are correct
3. Ensure database tables were created successfully
4. Check if ipapi.co is accessible (may be blocked by some networks)

**Dashboard Access Issues?**
1. Verify you're using correct username/password
2. Clear browser localStorage: `localStorage.clear()`
3. Check browser console for authentication errors

### Common Issues

**IP Geolocation Failures**:
- ipapi.co may be rate-limited or blocked
- Analytics will continue working, location will show as "Unknown"
- Consider upgrading to paid plan for higher limits

**Database Connection Errors**:
- Verify Supabase URL and key are correct
- Check if Supabase project is active
- Ensure tables exist in database

## 📊 Data Export

To export analytics data from Supabase:

```sql
-- Export all sessions
COPY (SELECT * FROM visitor_sessions) TO 'sessions.csv' WITH CSV HEADER;

-- Export page views
COPY (SELECT * FROM page_views) TO 'pageviews.csv' WITH CSV HEADER;

-- Export click events
COPY (SELECT * FROM click_events) TO 'clicks.csv' WITH CSV HEADER;
```

## 🔄 Version History

- **v1.0.0**: Initial domain parking page
- **v1.1.0**: Added analytics system with Supabase integration
- **v1.2.0**: Added password-protected dashboard with visualizations

---

**Need Help?** Contact admin@franklisk.com for support.