-- Supabase Database Setup
-- Run this SQL in your Supabase SQL Editor to set up the complete database schema

-- ============================================================================
-- ANALYTICS TABLES
-- ============================================================================

-- Visitor Sessions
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

-- Page Views
CREATE TABLE IF NOT EXISTS page_views (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  page_url TEXT NOT NULL,
  page_title TEXT,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  time_on_page INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  FOREIGN KEY (session_id) REFERENCES visitor_sessions(session_id) ON DELETE CASCADE
);

-- Click Events
CREATE TABLE IF NOT EXISTS click_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  element_type TEXT NOT NULL,
  element_text TEXT,
  element_url TEXT,
  click_position JSONB,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  FOREIGN KEY (session_id) REFERENCES visitor_sessions(session_id) ON DELETE CASCADE
);

-- ============================================================================
-- VISITOR LOGS TABLES
-- ============================================================================

-- Visitor Log Snapshots (metadata for each uploaded CSV)
CREATE TABLE IF NOT EXISTS visitor_log_snapshots (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  snapshot_name TEXT,
  file_name TEXT NOT NULL,
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  latest_activity_timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  date_range_start DATE NOT NULL,
  date_range_end DATE NOT NULL,
  total_events INTEGER NOT NULL,
  events_added INTEGER NOT NULL,
  events_skipped INTEGER NOT NULL,
  unique_pages INTEGER NOT NULL,
  session_count INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Visitor Log Events (individual page visit events)
CREATE TABLE IF NOT EXISTS visitor_log_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  snapshot_id UUID NOT NULL REFERENCES visitor_log_snapshots(id) ON DELETE CASCADE,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  referral_url TEXT,
  landed_title TEXT,
  landed_url TEXT NOT NULL,
  date DATE NOT NULL,
  session_number INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(timestamp, landed_url)
);

-- ============================================================================
-- QUOTES TABLES
-- ============================================================================

-- Quotes
CREATE TABLE IF NOT EXISTS quotes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  text TEXT NOT NULL,
  author TEXT,
  type TEXT DEFAULT 'quote' CHECK (type IN ('quote', 'notification')),
  start_date DATE,
  end_date DATE,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Quote Settings
CREATE TABLE IF NOT EXISTS quote_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  current_quote_id UUID REFERENCES quotes(id),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User Banner Text
CREATE TABLE IF NOT EXISTS user_banner_text (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  text TEXT NOT NULL,
  author TEXT,
  ip_address TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Quote Rotation History
CREATE TABLE IF NOT EXISTS quote_rotation_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  quote_id UUID REFERENCES quotes(id),
  previous_quote_id UUID,
  rotated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  rotated_by TEXT DEFAULT 'auto'
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Analytics indexes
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

-- Visitor logs indexes
CREATE INDEX IF NOT EXISTS idx_visitor_log_snapshots_uploaded_at ON visitor_log_snapshots(uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_log_snapshots_latest_activity ON visitor_log_snapshots(latest_activity_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_snapshot ON visitor_log_events(snapshot_id);
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_timestamp ON visitor_log_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_session ON visitor_log_events(session_number);
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_date ON visitor_log_events(date);
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_unique ON visitor_log_events(timestamp, landed_url);

-- Quotes indexes
CREATE INDEX IF NOT EXISTS idx_quotes_active ON quotes(active);
CREATE INDEX IF NOT EXISTS idx_quotes_type ON quotes(type);
CREATE INDEX IF NOT EXISTS idx_quotes_dates ON quotes(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);
CREATE INDEX IF NOT EXISTS idx_user_banner_created_at ON user_banner_text(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_banner_ip ON user_banner_text(ip_address);
CREATE INDEX IF NOT EXISTS idx_rotation_history_rotated_at ON quote_rotation_history(rotated_at DESC);
CREATE INDEX IF NOT EXISTS idx_rotation_history_quote_id ON quote_rotation_history(quote_id);

-- ============================================================================
-- TRIGGERS
-- ============================================================================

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

CREATE TRIGGER update_quotes_updated_at
    BEFORE UPDATE ON quotes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_banner_text ENABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_log_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_log_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations on quotes" ON quotes
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on user_banner_text" ON user_banner_text
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on visitor_log_snapshots" ON visitor_log_snapshots
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on visitor_log_events" ON visitor_log_events
  FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- VIEWS
-- ============================================================================

-- Banner Display Priority View
CREATE OR REPLACE VIEW current_banner_display AS
SELECT * FROM (
  -- Priority 1: User-edited banner text (if < 24 hours old)
  (SELECT
    NULL::UUID as id,
    ubt.text,
    ubt.author,
    'user_edit'::TEXT as type,
    NULL::DATE as start_date,
    NULL::DATE as end_date,
    TRUE as active,
    ubt.created_at,
    ubt.created_at as updated_at,
    1 as priority
  FROM user_banner_text ubt
  WHERE ubt.created_at > NOW() - INTERVAL '24 hours'
  ORDER BY ubt.created_at DESC
  LIMIT 1)
  UNION ALL
  -- Priority 2: Active notifications
  (SELECT q.*, 2 as priority
  FROM quotes q
  WHERE q.active = TRUE
    AND q.type = 'notification'
    AND (q.start_date IS NULL OR q.start_date <= CURRENT_DATE)
    AND (q.end_date IS NULL OR q.end_date >= CURRENT_DATE)
  LIMIT 1)
  UNION ALL
  -- Priority 3: Current daily quote
  (SELECT q.*, 3 as priority
  FROM quotes q
  JOIN quote_settings s ON q.id = s.current_quote_id
  WHERE q.active = TRUE
  LIMIT 1)
) combined
ORDER BY priority
LIMIT 1;

-- User Banner History View
CREATE OR REPLACE VIEW user_banner_history AS
SELECT
  ubt.id,
  ubt.text,
  ubt.author,
  ubt.ip_address,
  ubt.country,
  ubt.region,
  ubt.city,
  ubt.created_at,
  CASE WHEN ubt.created_at > NOW() - INTERVAL '24 hours' THEN TRUE ELSE FALSE END as is_active
FROM user_banner_text ubt
ORDER BY ubt.created_at DESC;

-- Daily Visitor Stats View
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

-- Top Pages View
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

-- Geographic Distribution View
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

-- Device and Browser Stats View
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

-- Top Clicks View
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

-- Active Quotes View
CREATE OR REPLACE VIEW active_quotes AS
SELECT *
FROM quotes
WHERE active = TRUE AND type = 'quote'
ORDER BY created_at DESC;

-- Active Notifications View
CREATE OR REPLACE VIEW active_notifications AS
SELECT *
FROM quotes
WHERE active = TRUE
  AND type = 'notification'
  AND (start_date IS NULL OR start_date <= CURRENT_DATE)
  AND (end_date IS NULL OR end_date >= CURRENT_DATE)
ORDER BY created_at DESC;

-- ============================================================================
-- SAMPLE DATA
-- ============================================================================

INSERT INTO quotes (text, author, type, active) VALUES
  ('The only way to do great work is to love what you do.', 'Steve Jobs', 'quote', true),
  ('Innovation distinguishes between a leader and a follower.', 'Steve Jobs', 'quote', true),
  ('Life is what happens when you''re busy making other plans.', 'John Lennon', 'quote', true),
  ('The future belongs to those who believe in the beauty of their dreams.', 'Eleanor Roosevelt', 'quote', true),
  ('It is never too late to be what you might have been.', 'George Eliot', 'quote', true),
  ('The best time to plant a tree was 20 years ago. The second best time is now.', 'Chinese Proverb', 'quote', true),
  ('Your time is limited, don''t waste it living someone else''s life.', 'Steve Jobs', 'quote', true),
  ('The only impossible journey is the one you never begin.', 'Tony Robbins', 'quote', true),
  ('Success is not final, failure is not fatal: it is the courage to continue that counts.', 'Winston Churchill', 'quote', true),
  ('Believe you can and you''re halfway there.', 'Theodore Roosevelt', 'quote', true)
ON CONFLICT DO NOTHING;

INSERT INTO quote_settings (current_quote_id)
SELECT id FROM quotes
WHERE active = TRUE AND type = 'quote'
ORDER BY created_at
LIMIT 1
ON CONFLICT (id) DO NOTHING;
