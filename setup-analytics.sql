-- Supabase Analytics Database Schema
-- Run this SQL in your Supabase SQL Editor to set up analytics tracking

-- Enable Row Level Security (RLS) and create policies
-- Note: For development, we'll keep these open. In production, restrict access.

-- 1. VISITOR SESSIONS TABLE
-- Tracks each unique visitor session with device and location info
CREATE TABLE IF NOT EXISTS visitor_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT UNIQUE NOT NULL,
  ip_address INET,
  user_agent TEXT,
  device_type TEXT CHECK (device_type IN ('mobile', 'tablet', 'desktop')),
  browser TEXT,
  operating_system TEXT,
  screen_resolution TEXT,
  language TEXT,
  timezone TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  referrer TEXT,
  landing_page TEXT,
  is_returning_visitor BOOLEAN DEFAULT FALSE,
  session_start TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  session_end TIMESTAMP WITH TIME ZONE,
  total_time_seconds INTEGER DEFAULT 0,
  page_views INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. PAGE VIEWS TABLE
-- Tracks individual page visits within each session
CREATE TABLE IF NOT EXISTS page_views (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  page_url TEXT NOT NULL,
  page_title TEXT,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  time_on_page INTEGER DEFAULT 0, -- seconds spent on page
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  FOREIGN KEY (session_id) REFERENCES visitor_sessions(session_id) ON DELETE CASCADE
);

-- 3. CLICK EVENTS TABLE
-- Tracks user interactions and clicks
CREATE TABLE IF NOT EXISTS click_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  element_type TEXT NOT NULL, -- 'button', 'link', 'iframe_content', 'custom_event', etc.
  element_text TEXT,
  element_url TEXT,
  click_position JSONB, -- {x: number, y: number}
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  FOREIGN KEY (session_id) REFERENCES visitor_sessions(session_id) ON DELETE CASCADE
);

-- 4. CREATE INDEXES for better query performance
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_session_id ON visitor_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_created_at ON visitor_sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_country ON visitor_sessions(country);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_device_type ON visitor_sessions(device_type);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_is_returning ON visitor_sessions(is_returning_visitor);

CREATE INDEX IF NOT EXISTS idx_page_views_session_id ON page_views(session_id);
CREATE INDEX IF NOT EXISTS idx_page_views_timestamp ON page_views(timestamp);
CREATE INDEX IF NOT EXISTS idx_page_views_page_url ON page_views(page_url);

CREATE INDEX IF NOT EXISTS idx_click_events_session_id ON click_events(session_id);
CREATE INDEX IF NOT EXISTS idx_click_events_timestamp ON click_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_click_events_element_type ON click_events(element_type);

-- 5. CREATE UPDATED_AT TRIGGER for visitor_sessions
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_visitor_sessions_updated_at 
    BEFORE UPDATE ON visitor_sessions 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- 6. ENABLE ROW LEVEL SECURITY (for production use)
-- For now, we'll keep it open for development
-- ALTER TABLE visitor_sessions ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE page_views ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE click_events ENABLE ROW LEVEL SECURITY;

-- 7. CREATE POLICIES (uncomment for production)
-- Allow anonymous inserts but restrict reads to authenticated users
-- CREATE POLICY "Allow anonymous inserts" ON visitor_sessions FOR INSERT TO anon WITH CHECK (true);
-- CREATE POLICY "Allow authenticated reads" ON visitor_sessions FOR SELECT TO authenticated USING (true);

-- CREATE POLICY "Allow anonymous inserts" ON page_views FOR INSERT TO anon WITH CHECK (true);
-- CREATE POLICY "Allow authenticated reads" ON page_views FOR SELECT TO authenticated USING (true);

-- CREATE POLICY "Allow anonymous inserts" ON click_events FOR INSERT TO anon WITH CHECK (true);
-- CREATE POLICY "Allow authenticated reads" ON click_events FOR SELECT TO authenticated USING (true);

-- 8. CREATE SOME USEFUL VIEWS FOR ANALYTICS

-- Daily visitor stats
CREATE OR REPLACE VIEW daily_visitor_stats AS
SELECT 
    DATE(created_at) as date,
    COUNT(DISTINCT session_id) as unique_visitors,
    COUNT(*) as total_sessions,
    COUNT(CASE WHEN is_returning_visitor = false THEN 1 END) as new_visitors,
    COUNT(CASE WHEN is_returning_visitor = true THEN 1 END) as returning_visitors,
    AVG(total_time_seconds) as avg_session_duration,
    COUNT(CASE WHEN device_type = 'mobile' THEN 1 END) as mobile_visitors,
    COUNT(CASE WHEN device_type = 'desktop' THEN 1 END) as desktop_visitors
FROM visitor_sessions 
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY DATE(created_at)
ORDER BY date DESC;

-- Top pages view
CREATE OR REPLACE VIEW top_pages AS
SELECT 
    page_url,
    page_title,
    COUNT(*) as page_views,
    COUNT(DISTINCT session_id) as unique_visitors,
    AVG(time_on_page) as avg_time_on_page
FROM page_views 
WHERE timestamp >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY page_url, page_title
ORDER BY page_views DESC;

-- Geographic distribution
CREATE OR REPLACE VIEW visitor_geography AS
SELECT 
    country,
    region,
    city,
    COUNT(DISTINCT session_id) as unique_visitors,
    COUNT(*) as total_sessions
FROM visitor_sessions 
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
AND country IS NOT NULL
GROUP BY country, region, city
ORDER BY unique_visitors DESC;

-- Device and browser stats
CREATE OR REPLACE VIEW device_browser_stats AS
SELECT 
    device_type,
    browser,
    operating_system,
    COUNT(DISTINCT session_id) as unique_visitors,
    AVG(total_time_seconds) as avg_session_duration
FROM visitor_sessions 
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY device_type, browser, operating_system
ORDER BY unique_visitors DESC;

-- Most clicked elements
CREATE OR REPLACE VIEW top_clicks AS
SELECT 
    element_type,
    element_text,
    element_url,
    COUNT(*) as click_count,
    COUNT(DISTINCT session_id) as unique_clickers
FROM click_events 
WHERE timestamp >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY element_type, element_text, element_url
ORDER BY click_count DESC;

-- Verification queries to test your data
-- Run these after setting up to verify everything is working:

-- SELECT COUNT(*) as total_sessions FROM visitor_sessions;
-- SELECT COUNT(*) as total_page_views FROM page_views;
-- SELECT COUNT(*) as total_clicks FROM click_events;
-- SELECT * FROM daily_visitor_stats LIMIT 10;