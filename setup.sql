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
  connection_label TEXT CHECK (connection_label IN ('home', 'work', 'mobile')),
  device_label TEXT,
  is_simulated BOOLEAN DEFAULT false,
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
  device_label TEXT, -- Optional: manually tag entire snapshot with device label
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
  device_label TEXT, -- Device label: 'Frank', 'Cat', 'Frank and Cat', etc.
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(snapshot_id, timestamp, landed_url)
);

-- Indexes for visitor log events
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_device_label ON visitor_log_events(device_label);
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_timestamp ON visitor_log_events(timestamp);

-- ============================================================================
-- ESCAPE FUND TABLE
-- ============================================================================

-- Escape Fund Tracker (singleton pattern - only one row allowed)
CREATE TABLE IF NOT EXISTS escape_fund (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  total_amount INTEGER DEFAULT 23800,
  cat_contribution INTEGER DEFAULT 3800,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_cat_session_id UUID,
  singleton_key INT DEFAULT 1 CHECK (singleton_key = 1) UNIQUE
);

-- Initialize escape fund if empty
INSERT INTO escape_fund (total_amount, cat_contribution, singleton_key)
SELECT 23800, 3800, 1
WHERE NOT EXISTS (SELECT 1 FROM escape_fund);

-- ============================================================================
-- APP SETTINGS TABLE
-- ============================================================================

-- Application Settings (stores iframe URLs and other configuration)
CREATE TABLE IF NOT EXISTS app_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  setting_key TEXT UNIQUE NOT NULL,
  setting_value JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Initialize iframe URL settings with defaults
INSERT INTO app_settings (setting_key, setting_value) VALUES
('iframe_urls', '{
  "frank": "https://franklisk.shubadub.com",
  "cat": [
    "https://www.thehotline.org/",
    "https://ncadv.org/HELP",
    "https://www.domesticshelters.org/",
    "https://www.loveisrespect.org/",
    "https://www.womenslaw.org/",
    "https://www.acf.hhs.gov/fysb/programs/family-violence-prevention-services",
    "https://www.thehotline.org/what-is-domestic-violence/",
    "https://www.thehotline.org/resources/power-and-control-wheel/",
    "https://www.thehotline.org/resources/accountability-and-non-abusive-behavior-wheel/",
    "https://www.joinonelove.org/signs-unhealthy-relationship/"
  ],
  "default": "https://franklisk.shubadub.com"
}'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;

-- Initialize newsletter config with defaults
INSERT INTO app_settings (setting_key, setting_value) VALUES
('newsletter_config', '{
  "from_name": "Serenity Falloughs",
  "from_email": "restore@summersavefile.com",
  "reply_to": "vault@summersavefile.com",
  "subject_prefix": "Chapter Unlocked:",
  "notification_tagline": "Progress saved. Your file has been updated. Click to respawn and your story will continue.",
  "default_intro_text": "Thank you for subscribing! Welcome to the Summer Save File newsletter, bringing you the latest from the past.\n\nIf at any point you want to restore your save file (or unsubscribe forever), please reply to this email with your phone number and the best time to reach you.",
  "default_preheader": "Progress saved. Your file has been updated. Click to respawn and your story will continue.",
  "summary_min_words": 500,
  "summary_max_words": 750,
  "summary_model": "gemini-3-pro-preview",
  "company_address": "Dept. of Quantum Collapse",
  "company_address_2": "96404 Museum Dr.",
  "city": "Amnesia",
  "state": "Iowa",
  "zip": "696969",
  "country": "USA"
}'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================================
-- QUOTES TABLES
-- ============================================================================

-- Quotes (supports template variables: {{total_amount}}, {{cat_contribution}})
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

-- Frank Comments (for visitor time tracking)
CREATE TABLE IF NOT EXISTS frank_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  comment_timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  comment_text TEXT,
  post_url TEXT,
  date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(comment_timestamp)
);

-- Blog Posts (from RSS feed)
CREATE TABLE IF NOT EXISTS blog_posts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id INTEGER UNIQUE NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  author TEXT,
  published_at TIMESTAMP WITH TIME ZONE NOT NULL,
  content TEXT,
  excerpt TEXT,
  categories TEXT[],
  comment_count INTEGER DEFAULT 0,
  featured_image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Blog Comments (scraped from blog posts)
CREATE TABLE IF NOT EXISTS blog_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  comment_id INTEGER NOT NULL,
  post_id INTEGER REFERENCES blog_posts(post_id),
  post_url TEXT NOT NULL,
  author_name TEXT NOT NULL,
  comment_text TEXT NOT NULL,
  comment_date TIMESTAMP WITH TIME ZONE NOT NULL,
  parent_comment_id INTEGER,
  is_maki BOOLEAN DEFAULT FALSE,
  is_frank BOOLEAN DEFAULT FALSE,
  scraped_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(comment_id, post_url)
);

-- Author Name Mappings (for identifying Maki vs Frank)
CREATE TABLE IF NOT EXISTS author_name_mappings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  author_name TEXT UNIQUE NOT NULL,
  person_type TEXT CHECK (person_type IN ('maki', 'frank', 'other')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Scraping Jobs (for tracking background scraping progress)
CREATE TABLE IF NOT EXISTS scraping_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_type TEXT CHECK (job_type IN ('wordpress_posts', 'wordpress_comments')),
  status TEXT CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  total_items INTEGER,
  processed_items INTEGER DEFAULT 0,
  successful_items INTEGER DEFAULT 0,
  failed_items INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE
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
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_connection_label ON visitor_sessions(connection_label);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_device_label ON visitor_sessions(device_label);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_ip_address ON visitor_sessions(ip_address);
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
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_unique ON visitor_log_events(snapshot_id, timestamp, landed_url);

-- Quotes indexes
CREATE INDEX IF NOT EXISTS idx_quotes_active ON quotes(active);
CREATE INDEX IF NOT EXISTS idx_quotes_type ON quotes(type);
CREATE INDEX IF NOT EXISTS idx_quotes_dates ON quotes(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);
CREATE INDEX IF NOT EXISTS idx_user_banner_created_at ON user_banner_text(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_banner_ip ON user_banner_text(ip_address);
CREATE INDEX IF NOT EXISTS idx_rotation_history_rotated_at ON quote_rotation_history(rotated_at DESC);
CREATE INDEX IF NOT EXISTS idx_rotation_history_quote_id ON quote_rotation_history(quote_id);

-- Frank comments indexes
CREATE INDEX IF NOT EXISTS idx_frank_comments_timestamp ON frank_comments(comment_timestamp);
CREATE INDEX IF NOT EXISTS idx_frank_comments_date ON frank_comments(date);
CREATE INDEX IF NOT EXISTS idx_frank_comments_post_url ON frank_comments(post_url);

-- Blog posts indexes
CREATE INDEX IF NOT EXISTS idx_blog_posts_post_id ON blog_posts(post_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published_at ON blog_posts(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_posts_url ON blog_posts(url);

-- Blog comments indexes
CREATE INDEX IF NOT EXISTS idx_blog_comments_post_id ON blog_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_blog_comments_comment_id ON blog_comments(comment_id);
CREATE INDEX IF NOT EXISTS idx_blog_comments_post_url ON blog_comments(post_url);
CREATE INDEX IF NOT EXISTS idx_blog_comments_is_maki ON blog_comments(is_maki);
CREATE INDEX IF NOT EXISTS idx_blog_comments_is_frank ON blog_comments(is_frank);
CREATE INDEX IF NOT EXISTS idx_blog_comments_date ON blog_comments(comment_date);
CREATE INDEX IF NOT EXISTS idx_blog_comments_author ON blog_comments(author_name);

-- Author name mappings indexes
CREATE INDEX IF NOT EXISTS idx_author_mappings_type ON author_name_mappings(person_type);

-- Scraping jobs indexes
CREATE INDEX IF NOT EXISTS idx_scraping_jobs_status ON scraping_jobs(status);
CREATE INDEX IF NOT EXISTS idx_scraping_jobs_type ON scraping_jobs(job_type);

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

CREATE TRIGGER update_frank_comments_updated_at
    BEFORE UPDATE ON frank_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_blog_posts_updated_at
    BEFORE UPDATE ON blog_posts
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_blog_comments_updated_at
    BEFORE UPDATE ON blog_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- DEDUPLICATION FUNCTIONS
-- ============================================================================

-- Deduplicate visitor log events within a snapshot
-- Keeps the event with most complete data (non-null referral_url and landed_title preferred)
-- Returns the number of duplicates removed
CREATE OR REPLACE FUNCTION deduplicate_snapshot_events(p_snapshot_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER := 0;
BEGIN
    -- Delete duplicates, keeping the one with most complete data
    WITH duplicates AS (
        -- Find all groups of duplicates (same snapshot_id, timestamp, landed_url)
        SELECT
            snapshot_id,
            timestamp,
            landed_url,
            COUNT(*) as duplicate_count
        FROM visitor_log_events
        WHERE snapshot_id = p_snapshot_id
        GROUP BY snapshot_id, timestamp, landed_url
        HAVING COUNT(*) > 1
    ),
    ranked_events AS (
        -- Rank events within each duplicate group by data completeness
        SELECT
            e.id,
            e.snapshot_id,
            e.timestamp,
            e.landed_url,
            ROW_NUMBER() OVER (
                PARTITION BY e.snapshot_id, e.timestamp, e.landed_url
                ORDER BY
                    -- Prefer events with referral_url
                    CASE WHEN e.referral_url IS NOT NULL AND e.referral_url != '' THEN 0 ELSE 1 END,
                    -- Then prefer events with landed_title
                    CASE WHEN e.landed_title IS NOT NULL AND e.landed_title != '' THEN 0 ELSE 1 END,
                    -- Finally, keep the earliest inserted (smallest id)
                    e.created_at ASC
            ) as rank
        FROM visitor_log_events e
        INNER JOIN duplicates d
            ON e.snapshot_id = d.snapshot_id
            AND e.timestamp = d.timestamp
            AND e.landed_url = d.landed_url
    ),
    deleted AS (
        -- Delete all duplicates except the best one (rank = 1)
        DELETE FROM visitor_log_events
        WHERE id IN (
            SELECT id FROM ranked_events WHERE rank > 1
        )
        RETURNING id
    )
    SELECT COUNT(*) INTO v_deleted_count FROM deleted;

    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Correct click event timezones for sessions captured in CT (Central Time)
-- Converts CT timestamps to PT (Pacific Time) with automatic DST handling
-- This fixes the 1-2 hour offset issue between click events and page visits
CREATE OR REPLACE FUNCTION correct_click_event_timezones()
RETURNS TABLE(
    session_id_fixed TEXT,
    events_corrected INTEGER,
    session_timezone TEXT
) AS $$
BEGIN
    RETURN QUERY
    WITH corrected_events AS (
        UPDATE click_events ce
        SET timestamp = (
            -- Convert: assumed UTC -> interpret as CT -> convert to PT -> back to UTC
            (ce.timestamp AT TIME ZONE 'America/Chicago') AT TIME ZONE 'America/Los_Angeles'
        )
        FROM visitor_sessions vs
        WHERE ce.session_id = vs.session_id
          AND vs.timezone = 'America/Chicago'
          AND ce.timestamp > vs.session_start  -- Only fix events after session start
        RETURNING ce.session_id, vs.timezone
    )
    SELECT
        ce.session_id,
        COUNT(*)::INTEGER as events_corrected,
        ce.timezone
    FROM corrected_events ce
    GROUP BY ce.session_id, ce.timezone;
END;
$$ LANGUAGE plpgsql;

-- Recalculate session end times and durations based on latest activity
-- Fixes sessions that were extended incorrectly due to timezone offset issues
CREATE OR REPLACE FUNCTION recalculate_session_times()
RETURNS TABLE(
    session_id_updated TEXT,
    old_end TIMESTAMPTZ,
    new_end TIMESTAMPTZ,
    old_duration_min INTEGER,
    new_duration_min INTEGER,
    duration_change_min INTEGER
) AS $$
BEGIN
    RETURN QUERY
    WITH session_calcs AS (
        SELECT
            vs.session_id,
            vs.session_start,
            vs.session_end AS old_end,
            vs.total_time_seconds,
            GREATEST(
                COALESCE(MAX(pv.timestamp), vs.session_start),
                COALESCE(MAX(ce.timestamp), vs.session_start),
                vs.session_start
            ) AS new_end
        FROM visitor_sessions vs
        LEFT JOIN page_views pv ON vs.session_id = pv.session_id
        LEFT JOIN click_events ce ON vs.session_id = ce.session_id
        GROUP BY vs.session_id, vs.session_start, vs.session_end, vs.total_time_seconds
    ),
    updates AS (
        UPDATE visitor_sessions vs
        SET
            session_end = sc.new_end,
            total_time_seconds = EXTRACT(EPOCH FROM (sc.new_end - vs.session_start))::INTEGER,
            updated_at = NOW()
        FROM session_calcs sc
        WHERE vs.session_id = sc.session_id
          AND (vs.session_end IS DISTINCT FROM sc.new_end OR vs.session_end IS NULL)
        RETURNING
            vs.session_id,
            sc.old_end,
            sc.new_end,
            sc.total_time_seconds AS old_duration_sec,
            EXTRACT(EPOCH FROM (sc.new_end - vs.session_start))::INTEGER AS new_duration_sec
    )
    SELECT
        session_id,
        old_end,
        new_end,
        (old_duration_sec / 60)::INTEGER AS old_duration_min,
        (new_duration_sec / 60)::INTEGER AS new_duration_min,
        ((new_duration_sec - old_duration_sec) / 60)::INTEGER AS duration_change_min
    FROM updates;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- DIAGNOSTIC QUERIES - Run these first to understand the data
-- ============================================================================

-- DIAGNOSTIC 1: Check if click_events exist and their timezone distribution
-- Run: SELECT * FROM diagnostic_click_events_overview();
CREATE OR REPLACE FUNCTION diagnostic_click_events_overview()
RETURNS TABLE(
    total_click_events BIGINT,
    total_visitor_sessions BIGINT,
    sessions_with_clicks BIGINT,
    sessions_with_timezone BIGINT,
    ct_timezone_count BIGINT,
    pt_timezone_count BIGINT,
    null_timezone_count BIGINT,
    date_range_start TIMESTAMPTZ,
    date_range_end TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        (SELECT COUNT(*) FROM click_events) AS total_click_events,
        (SELECT COUNT(*) FROM visitor_sessions) AS total_visitor_sessions,
        (SELECT COUNT(DISTINCT session_id) FROM click_events) AS sessions_with_clicks,
        (SELECT COUNT(*) FROM visitor_sessions WHERE timezone IS NOT NULL) AS sessions_with_timezone,
        (SELECT COUNT(*) FROM visitor_sessions WHERE timezone = 'America/Chicago') AS ct_timezone_count,
        (SELECT COUNT(*) FROM visitor_sessions WHERE timezone = 'America/Los_Angeles') AS pt_timezone_count,
        (SELECT COUNT(*) FROM visitor_sessions WHERE timezone IS NULL) AS null_timezone_count,
        (SELECT MIN(timestamp) FROM click_events) AS date_range_start,
        (SELECT MAX(timestamp) FROM click_events) AS date_range_end;
END;
$$ LANGUAGE plpgsql;

-- DIAGNOSTIC 2: Sample click events with their session info
-- Run: SELECT * FROM diagnostic_click_events_sample(10);
CREATE OR REPLACE FUNCTION diagnostic_click_events_sample(sample_size INTEGER DEFAULT 10)
RETURNS TABLE(
    click_id UUID,
    session_id TEXT,
    click_timestamp TIMESTAMPTZ,
    click_timestamp_local TEXT,
    element_type TEXT,
    session_timezone TEXT,
    session_start TIMESTAMPTZ,
    session_ip INET,
    hours_since_session_start NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        ce.id AS click_id,
        ce.session_id,
        ce.timestamp AS click_timestamp,
        to_char(ce.timestamp AT TIME ZONE COALESCE(vs.timezone, 'UTC'), 'YYYY-MM-DD HH24:MI:SS TZ') AS click_timestamp_local,
        ce.element_type,
        vs.timezone AS session_timezone,
        vs.session_start,
        vs.ip_address AS session_ip,
        ROUND(EXTRACT(EPOCH FROM (ce.timestamp - vs.session_start)) / 3600::NUMERIC, 2) AS hours_since_session_start
    FROM click_events ce
    LEFT JOIN visitor_sessions vs ON ce.session_id = vs.session_id
    ORDER BY ce.timestamp DESC
    LIMIT sample_size;
END;
$$ LANGUAGE plpgsql;

-- DIAGNOSTIC 3: Find iframe interactions specifically
-- Run: SELECT * FROM diagnostic_iframe_interactions();
CREATE OR REPLACE FUNCTION diagnostic_iframe_interactions()
RETURNS TABLE(
    click_id UUID,
    session_id TEXT,
    click_timestamp TIMESTAMPTZ,
    session_timezone TEXT,
    session_start TIMESTAMPTZ,
    iframe_src TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        ce.id AS click_id,
        ce.session_id,
        ce.timestamp AS click_timestamp,
        vs.timezone AS session_timezone,
        vs.session_start,
        ce.element_url AS iframe_src
    FROM click_events ce
    LEFT JOIN visitor_sessions vs ON ce.session_id = vs.session_id
    WHERE ce.element_type = 'custom_event'
      AND ce.element_text = 'iframe_interaction'
    ORDER BY ce.timestamp DESC;
END;
$$ LANGUAGE plpgsql;

-- DIAGNOSTIC 4: Check for timezone offset patterns
-- Run: SELECT * FROM diagnostic_timezone_offsets();
CREATE OR REPLACE FUNCTION diagnostic_timezone_offsets()
RETURNS TABLE(
    session_timezone TEXT,
    click_count BIGINT,
    avg_timestamp_hour NUMERIC,
    sample_timestamp TIMESTAMPTZ,
    sample_timestamp_ct TEXT,
    sample_timestamp_pt TEXT
) AS $$
BEGIN
    RETURN QUERY
    WITH samples AS (
        SELECT DISTINCT ON (vs.timezone)
            vs.timezone,
            ce.timestamp,
            COUNT(*) OVER (PARTITION BY vs.timezone) as cnt
        FROM click_events ce
        JOIN visitor_sessions vs ON ce.session_id = vs.session_id
        WHERE vs.timezone IS NOT NULL
        ORDER BY vs.timezone, ce.timestamp DESC
    )
    SELECT
        timezone AS session_timezone,
        cnt AS click_count,
        ROUND(EXTRACT(HOUR FROM timestamp)::NUMERIC, 0) AS avg_timestamp_hour,
        timestamp AS sample_timestamp,
        to_char(timestamp AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD HH24:MI:SS TZ') AS sample_timestamp_ct,
        to_char(timestamp AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM-DD HH24:MI:SS TZ') AS sample_timestamp_pt
    FROM samples
    ORDER BY click_count DESC;
END;
$$ LANGUAGE plpgsql;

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
-- NEWSLETTER TABLES
-- ============================================================================

-- Newsletter subscribers
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  is_active BOOLEAN DEFAULT TRUE,
  last_email_sent_at TIMESTAMP WITH TIME ZONE  -- For rate limiting (1 email/hour)
);

-- Newsletter send history
CREATE TABLE IF NOT EXISTS newsletter_sends (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id INTEGER REFERENCES blog_posts(post_id),
  format TEXT CHECK (format IN ('full', 'summary')),
  subject TEXT NOT NULL,
  recipient_count INTEGER DEFAULT 0,
  scheduled_for TIMESTAMP WITH TIME ZONE,
  sent_at TIMESTAMP WITH TIME ZONE,
  status TEXT CHECK (status IN ('pending', 'scheduled', 'sent', 'failed')) DEFAULT 'pending',
  opens INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  sendgrid_batch_id TEXT,
  html_content TEXT,  -- Full HTML content sent to recipients for debugging
  recipients JSONB DEFAULT '[]'::jsonb,  -- Array of recipient emails at time of send
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Cached AI summaries
CREATE TABLE IF NOT EXISTS newsletter_summaries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id INTEGER UNIQUE REFERENCES blog_posts(post_id),
  summary_text TEXT NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Individual newsletter opens tracking
CREATE TABLE IF NOT EXISTS newsletter_opens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  send_id UUID REFERENCES newsletter_sends(id),
  opened_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  user_agent TEXT,
  ip_address TEXT,
  sg_event_id TEXT UNIQUE,  -- For deduplication
  sg_timestamp TIMESTAMP WITH TIME ZONE  -- Original SendGrid timestamp
);

-- Individual newsletter click tracking
CREATE TABLE IF NOT EXISTS newsletter_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  send_id UUID REFERENCES newsletter_sends(id),
  url TEXT NOT NULL,
  clicked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  user_agent TEXT,
  ip_address TEXT,
  sg_event_id TEXT UNIQUE,  -- For deduplication
  sg_timestamp TIMESTAMP WITH TIME ZONE  -- Original SendGrid timestamp
);

-- Notification queue for batching open/click notifications
CREATE TABLE IF NOT EXISTS notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT CHECK (event_type IN ('open', 'click')) NOT NULL,
  email TEXT NOT NULL,
  send_id UUID REFERENCES newsletter_sends(id),
  url TEXT,  -- For click events only
  event_time TIMESTAMP WITH TIME ZONE,  -- When the event actually occurred
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Newsletter indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_email ON newsletter_subscribers(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_active ON newsletter_subscribers(is_active);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_last_sent ON newsletter_subscribers(last_email_sent_at);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_post_id ON newsletter_sends(post_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_status ON newsletter_sends(status);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_scheduled ON newsletter_sends(scheduled_for);
CREATE INDEX IF NOT EXISTS idx_newsletter_summaries_post_id ON newsletter_summaries(post_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_opens_send_id ON newsletter_opens(send_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_opens_email ON newsletter_opens(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_send_id ON newsletter_clicks(send_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_email ON newsletter_clicks(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_url ON newsletter_clicks(url);
CREATE INDEX IF NOT EXISTS idx_notification_queue_created ON notification_queue(created_at);
CREATE INDEX IF NOT EXISTS idx_notification_queue_send_id ON notification_queue(send_id);

-- Newsletter RPC functions
CREATE OR REPLACE FUNCTION increment_newsletter_opens(count_to_add INTEGER)
RETURNS void AS $$
BEGIN
  UPDATE newsletter_sends
  SET opens = COALESCE(opens, 0) + count_to_add
  WHERE id = (
    SELECT id FROM newsletter_sends
    WHERE status = 'sent' AND sent_at IS NOT NULL
    ORDER BY sent_at DESC
    LIMIT 1
  );
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION increment_newsletter_clicks(count_to_add INTEGER)
RETURNS void AS $$
BEGIN
  UPDATE newsletter_sends
  SET clicks = COALESCE(clicks, 0) + count_to_add
  WHERE id = (
    SELECT id FROM newsletter_sends
    WHERE status = 'sent' AND sent_at IS NOT NULL
    ORDER BY sent_at DESC
    LIMIT 1
  );
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- CRON JOB SETUP (pg_cron + pg_net)
-- Note: pg_cron/pg_net must be enabled in Supabase Dashboard first
-- ============================================================================

-- Enable extensions (safe to run multiple times)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Wrapper function to invoke notification batch processor edge function
CREATE OR REPLACE FUNCTION invoke_notification_batch_processor()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    project_url TEXT := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
    service_role_key TEXT;
BEGIN
    -- Get service role key from vault
    SELECT decrypted_secret INTO service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_service_role_key';

    IF service_role_key IS NULL THEN
        RAISE WARNING 'No service role key found in vault.';
        RETURN;
    END IF;

    -- Invoke the edge function
    PERFORM net.http_post(
        url := project_url || '/functions/v1/process-notification-batches',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || service_role_key
        ),
        body := '{}'::jsonb
    );

    RAISE NOTICE 'Notification batch processor triggered';
END;
$$;

-- Atomic deletion of newsletter send and all associated records
-- Used by delete-newsletter-send edge function for transactional cleanup
CREATE OR REPLACE FUNCTION delete_newsletter_send(p_send_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Delete in dependency order: children first, then parent
    DELETE FROM notification_queue WHERE send_id = p_send_id;
    DELETE FROM newsletter_clicks WHERE send_id = p_send_id;
    DELETE FROM newsletter_opens WHERE send_id = p_send_id;
    DELETE FROM newsletter_sends WHERE id = p_send_id;
END;
$$;

-- Unschedule if exists (safe to run multiple times)
DO $$
BEGIN
    PERFORM cron.unschedule('process-notification-batches')
    FROM cron.job WHERE jobname = 'process-notification-batches';
EXCEPTION
    WHEN undefined_table THEN NULL;
END;
$$;

-- Schedule notification batch processor: Every hour at minute 0
SELECT cron.schedule(
    'process-notification-batches',
    '0 * * * *',
    $$SELECT invoke_notification_batch_processor()$$
);

-- ============================================================================
-- ADDITIONAL COLUMNS AND FOREIGN KEY CONSTRAINTS
-- ============================================================================

-- Add matched_session_id column to visitor_log_events (for device matching)
-- Note: No FK constraint because overlapping sessions store comma-separated IDs
ALTER TABLE visitor_log_events ADD COLUMN IF NOT EXISTS matched_session_id TEXT;

-- Add FK constraint for newsletter_opens.email -> newsletter_subscribers.email
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_newsletter_opens_email'
    ) THEN
        ALTER TABLE newsletter_opens
        ADD CONSTRAINT fk_newsletter_opens_email
        FOREIGN KEY (email) REFERENCES newsletter_subscribers(email)
        ON DELETE CASCADE;
    END IF;
END $$;

-- Add FK constraint for newsletter_clicks.email -> newsletter_subscribers.email
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_newsletter_clicks_email'
    ) THEN
        ALTER TABLE newsletter_clicks
        ADD CONSTRAINT fk_newsletter_clicks_email
        FOREIGN KEY (email) REFERENCES newsletter_subscribers(email)
        ON DELETE CASCADE;
    END IF;
END $$;

-- Add FK constraint for escape_fund.last_cat_session_id -> visitor_sessions.session_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_escape_fund_session'
    ) THEN
        ALTER TABLE escape_fund
        ADD CONSTRAINT fk_escape_fund_session
        FOREIGN KEY (last_cat_session_id) REFERENCES visitor_sessions(id)
        ON DELETE SET NULL;
    END IF;
END $$;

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

-- Seed initial author name mappings
INSERT INTO author_name_mappings (author_name, person_type, notes) VALUES
  ('Maki', 'maki', 'Primary name'),
  ('Maki Teriyaki', 'maki', 'Alt name'),
  ('Franklin Gerald Lisk', 'frank', 'Full name'),
  ('Bonk', 'frank', 'Alt name')
ON CONFLICT (author_name) DO NOTHING;

-- Data Source Updates Tracking
CREATE TABLE IF NOT EXISTS data_source_updates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  source_name TEXT UNIQUE NOT NULL CHECK (source_name IN ('blog_posts', 'blog_comments', 'frank_comments', 'visitor_logs')),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT,
  record_count INTEGER DEFAULT 0,
  metadata JSONB,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Trigger for data_source_updates
CREATE TRIGGER update_data_source_updates_updated_at
    BEFORE UPDATE ON data_source_updates
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Seed initial data source records
INSERT INTO data_source_updates (source_name, status, record_count) VALUES
  ('blog_posts', 'Never loaded', 0),
  ('blog_comments', 'Never loaded', 0),
  ('frank_comments', 'Never loaded', 0),
  ('visitor_logs', 'Never loaded', 0)
ON CONFLICT (source_name) DO NOTHING;

-- ============================================================================
-- PORTFOLIO (FrankLisk.com) - Future: separate project
-- ============================================================================

-- Contact form submissions
CREATE TABLE IF NOT EXISTS portfolio_contacts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    ip_address TEXT,
    user_agent TEXT,
    referrer TEXT,
    -- Admin columns for Frank's submissions viewer
    is_deleted BOOLEAN DEFAULT false,
    is_read BOOLEAN DEFAULT false,
    reply_message TEXT,
    replied_at TIMESTAMPTZ
);

-- Index for faster queries on non-deleted submissions
CREATE INDEX IF NOT EXISTS idx_portfolio_contacts_not_deleted
ON portfolio_contacts (created_at DESC)
WHERE is_deleted = false;

-- Portfolio contact config
INSERT INTO app_settings (setting_key, setting_value)
VALUES (
    'portfolio_contact_config',
    '{
        "recipients": ["makijurowski@gmail.com"],
        "from_name": "FrankLisk.com Contact Form",
        "from_email": "frank@summersavefile.com"
    }'::jsonb
)
ON CONFLICT (setting_key) DO NOTHING;

-- Database webhook for contact notifications
CREATE TRIGGER on_portfolio_contact_inserted
  AFTER INSERT ON portfolio_contacts
  FOR EACH ROW
  EXECUTE FUNCTION supabase_functions.http_request(
    'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/notify-portfolio-contact',
    'POST',
    '{"Content-type":"application/json"}',
    '{}',
    '5000'
  );

-- ============================================================================
-- RSVP (Slumber Party Invitation)
-- ============================================================================

-- RSVP responses from Frank
CREATE TABLE IF NOT EXISTS rsvp_responses (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    response TEXT CHECK (response IN ('yes', 'need_time')) NOT NULL,
    preferred_date DATE,  -- Only set if response = 'need_time'
    responded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    device_fingerprint TEXT,
    ip_address INET,
    user_agent TEXT
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- TIER 1: Block anon access (service role + authenticated read)
ALTER TABLE newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_sends ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_opens ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_queue ENABLE ROW LEVEL SECURITY;

-- Public read for newsletter tables (dashboard uses anon key)
CREATE POLICY "public_read" ON newsletter_subscribers
  FOR SELECT USING (true);
CREATE POLICY "public_read" ON newsletter_sends
  FOR SELECT USING (true);
CREATE POLICY "public_read" ON newsletter_opens
  FOR SELECT USING (true);
CREATE POLICY "public_read" ON newsletter_clicks
  FOR SELECT USING (true);
CREATE POLICY "public_read" ON notification_queue
  FOR SELECT USING (true);

-- TIER 2: Analytics (RLS DISABLED - anon inserts only, no security benefit)
-- Issue #371: RLS policies caused 403 errors from browser JS client
ALTER TABLE visitor_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE click_events DISABLE ROW LEVEL SECURITY;

-- Portfolio contacts (anon insert/read/update - UI controls access via device detection)
-- Note: Not truly secured - relies on isFrank() UI check for admin features
ALTER TABLE portfolio_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anon insert portfolio contacts" ON portfolio_contacts
  FOR INSERT TO anon
  WITH CHECK (true);
CREATE POLICY "Anon read portfolio contacts" ON portfolio_contacts
  FOR SELECT TO anon
  USING (true);
CREATE POLICY "Anon update portfolio contacts" ON portfolio_contacts
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);

-- RSVP responses (anon insert only - no read access from client)
ALTER TABLE rsvp_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anon insert RSVP responses" ON rsvp_responses
  FOR INSERT TO anon
  WITH CHECK (true);
-- No SELECT policy = can't read responses from client (service role can still read)

-- TIER 3: Public content (anon read, authenticated write)
ALTER TABLE seahawks_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anon_read_visible" ON seahawks_posts
  FOR SELECT TO anon
  USING (visible = true);
CREATE POLICY "auth_all" ON seahawks_posts
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Public read blog posts" ON blog_posts
  FOR SELECT USING (true);
CREATE POLICY "Authenticated manage blog posts" ON blog_posts
  FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Public read active quotes" ON quotes
  FOR SELECT USING (active = true);
CREATE POLICY "Authenticated manage quotes" ON quotes
  FOR ALL USING (auth.role() = 'authenticated');

-- TIER 4: Supporting tables (public read, authenticated write)
ALTER TABLE seahawks_posts_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE seahawks_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE quote_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE scraping_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read history" ON seahawks_posts_history
  FOR SELECT USING (true);
CREATE POLICY "Auth manage history" ON seahawks_posts_history
  FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Public read memory" ON seahawks_memory
  FOR SELECT USING (true);
CREATE POLICY "Auth manage memory" ON seahawks_memory
  FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Public read blog comments" ON blog_comments
  FOR SELECT USING (true);
CREATE POLICY "Auth manage blog comments" ON blog_comments
  FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Public read quote settings" ON quote_settings
  FOR SELECT USING (true);
CREATE POLICY "Auth update quote settings" ON quote_settings
  FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Public read summaries" ON newsletter_summaries
  FOR SELECT USING (true);
CREATE POLICY "Auth manage summaries" ON newsletter_summaries
  FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Auth manage jobs" ON scraping_jobs
  FOR ALL USING (auth.role() = 'authenticated');

-- TIER 5: Interactive features (controlled anon access)
ALTER TABLE seahawks_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE escape_fund ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_banner_text ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anon_insert" ON seahawks_comments
  FOR INSERT TO anon
  WITH CHECK (true);
CREATE POLICY "anon_update" ON seahawks_comments
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);
CREATE POLICY "Public read comments" ON seahawks_comments
  FOR SELECT USING (true);
CREATE POLICY "auth_all" ON seahawks_comments
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Public read escape fund" ON escape_fund
  FOR SELECT USING (true);
CREATE POLICY "Anon update escape fund" ON escape_fund
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anon submit banner text" ON user_banner_text
  FOR INSERT TO anon
  WITH CHECK (true);
CREATE POLICY "Public read banner text" ON user_banner_text
  FOR SELECT USING (true);

CREATE POLICY "Public read settings" ON app_settings
  FOR SELECT USING (true);
CREATE POLICY "Auth manage settings" ON app_settings
  FOR ALL USING (auth.role() = 'authenticated');

-- TIER 4: Additional tables (public READ, auth WRITE)
-- page_views: RLS DISABLED (analytics table, Issue #371)
ALTER TABLE page_views DISABLE ROW LEVEL SECURITY;

ALTER TABLE visitor_log_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read visitor log events" ON visitor_log_events
  FOR SELECT USING (true);
CREATE POLICY "Auth manage visitor log events" ON visitor_log_events
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE visitor_log_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read visitor log snapshots" ON visitor_log_snapshots
  FOR SELECT USING (true);
CREATE POLICY "Auth manage visitor log snapshots" ON visitor_log_snapshots
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE quote_rotation_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read quote rotation history" ON quote_rotation_history
  FOR SELECT USING (true);
CREATE POLICY "Auth manage quote rotation history" ON quote_rotation_history
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE author_name_mappings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read author name mappings" ON author_name_mappings
  FOR SELECT USING (true);
CREATE POLICY "Auth manage author name mappings" ON author_name_mappings
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE data_source_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read data source updates" ON data_source_updates
  FOR SELECT USING (true);
CREATE POLICY "Auth manage data source updates" ON data_source_updates
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);
