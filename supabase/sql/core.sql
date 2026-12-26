-- ============================================================================
-- CORE SCHEMA - Shared Infrastructure
-- ============================================================================
-- Site: Shared across all sites
-- Run order: 1 of 5 (run this first)
--
-- Contents:
--   1. Extensions
--   2. Tables (12)
--      - Analytics: visitor_sessions, page_views, click_events
--      - Visitor Logs: visitor_log_snapshots, visitor_log_events
--      - Quotes: quotes, quote_settings, quote_rotation_history, user_banner_text
--      - Config: app_settings, escape_fund, data_source_updates
--   3. Indexes
--   4. Functions
--      - 4.1 Trigger Functions
--      - 4.2 Utility Functions
--      - 4.3 Domain Sync Functions (#467)
--   5. Triggers
--   6. Views
--   7. Default Data
--   8. Row Level Security
-- ============================================================================

-- ============================================================================
-- 1. EXTENSIONS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 2.1 Analytics Tables
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- 2.2 Visitor Logs Tables
-- ----------------------------------------------------------------------------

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
  device_label TEXT,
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
  device_label TEXT,
  matched_session_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(snapshot_id, timestamp, landed_url)
);

-- ----------------------------------------------------------------------------
-- 2.3 Quotes & Banner Tables
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- 2.4 Config Tables
-- ----------------------------------------------------------------------------

-- Application Settings (stores iframe URLs and other configuration)
CREATE TABLE IF NOT EXISTS app_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  setting_key TEXT UNIQUE NOT NULL,
  setting_value JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Escape Fund Tracker (singleton pattern - only one row allowed)
CREATE TABLE IF NOT EXISTS escape_fund (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  total_amount INTEGER DEFAULT 23800,
  cat_contribution INTEGER DEFAULT 3800,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_cat_session_id UUID,
  singleton_key INT DEFAULT 1 CHECK (singleton_key = 1) UNIQUE
);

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

-- ============================================================================
-- 3. INDEXES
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
CREATE INDEX IF NOT EXISTS idx_visitor_log_events_device_label ON visitor_log_events(device_label);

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
-- 4. FUNCTIONS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 4.1 Trigger Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- ----------------------------------------------------------------------------
-- 4.2 Utility Functions
-- ----------------------------------------------------------------------------

-- Deduplicate visitor log events within a snapshot
CREATE OR REPLACE FUNCTION deduplicate_snapshot_events(p_snapshot_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER := 0;
BEGIN
    WITH duplicates AS (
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
        SELECT
            e.id,
            e.snapshot_id,
            e.timestamp,
            e.landed_url,
            ROW_NUMBER() OVER (
                PARTITION BY e.snapshot_id, e.timestamp, e.landed_url
                ORDER BY
                    CASE WHEN e.referral_url IS NOT NULL AND e.referral_url != '' THEN 0 ELSE 1 END,
                    CASE WHEN e.landed_title IS NOT NULL AND e.landed_title != '' THEN 0 ELSE 1 END,
                    e.created_at ASC
            ) as rank
        FROM visitor_log_events e
        INNER JOIN duplicates d
            ON e.snapshot_id = d.snapshot_id
            AND e.timestamp = d.timestamp
            AND e.landed_url = d.landed_url
    ),
    deleted AS (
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

-- Correct click event timezones for sessions captured in CT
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
            (ce.timestamp AT TIME ZONE 'America/Chicago') AT TIME ZONE 'America/Los_Angeles'
        )
        FROM visitor_sessions vs
        WHERE ce.session_id = vs.session_id
          AND vs.timezone = 'America/Chicago'
          AND ce.timestamp > vs.session_start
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

-- Recalculate session end times and durations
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

-- ----------------------------------------------------------------------------
-- 4.3 Domain Sync Functions
-- ----------------------------------------------------------------------------
-- Sync verified domains to Edge Config via notify-domain edge function
-- Requires: pg_net extension, vault secrets (notify_domain_url, domain_notify_secret)
-- @see https://github.com/Glass-Finch/fl-domain-site/issues/467

-- Sync domain to Edge Config when vercel_verified changes to true
-- Used for domains that go through the verification flow
CREATE OR REPLACE FUNCTION sync_domain_to_edge_config()
RETURNS TRIGGER AS $$
DECLARE
    function_url TEXT;
    service_key TEXT;
BEGIN
    -- Only trigger when vercel_verified changes to true
    IF NEW.vercel_verified = true AND (OLD.vercel_verified IS NULL OR OLD.vercel_verified = false) THEN
        -- Get secrets from vault
        SELECT decrypted_secret INTO function_url
        FROM vault.decrypted_secrets
        WHERE name = 'notify_domain_url';

        SELECT decrypted_secret INTO service_key
        FROM vault.decrypted_secrets
        WHERE name = 'domain_notify_secret';

        -- Validate secrets exist
        IF function_url IS NULL OR service_key IS NULL THEN
            RAISE WARNING 'Domain sync skipped: vault secrets not configured (notify_domain_url or domain_notify_secret)';
            RETURN NEW;
        END IF;

        -- Call notify-domain edge function via pg_net (async, non-blocking)
        PERFORM net.http_post(
            url := function_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || service_key
            ),
            body := jsonb_build_object('domain', NEW.domain)
        );

        RAISE LOG 'Domain sync triggered for: %', NEW.domain;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Sync new domain to Edge Config when inserted with vercel_verified=true
-- Used for legacy/manual domains that are already verified
CREATE OR REPLACE FUNCTION sync_new_domain_to_edge_config()
RETURNS TRIGGER AS $$
DECLARE
    function_url TEXT;
    service_key TEXT;
BEGIN
    -- Only trigger for newly inserted domains that are already verified
    IF NEW.vercel_verified = true THEN
        -- Get secrets from vault
        SELECT decrypted_secret INTO function_url
        FROM vault.decrypted_secrets
        WHERE name = 'notify_domain_url';

        SELECT decrypted_secret INTO service_key
        FROM vault.decrypted_secrets
        WHERE name = 'domain_notify_secret';

        -- Validate secrets exist
        IF function_url IS NULL OR service_key IS NULL THEN
            RAISE WARNING 'Domain sync skipped: vault secrets not configured';
            RETURN NEW;
        END IF;

        -- Call notify-domain edge function
        PERFORM net.http_post(
            url := function_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || service_key
            ),
            body := jsonb_build_object('domain', NEW.domain)
        );

        RAISE LOG 'New domain sync triggered for: %', NEW.domain;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 5. TRIGGERS
-- ============================================================================

DROP TRIGGER IF EXISTS update_visitor_sessions_updated_at ON visitor_sessions;
CREATE TRIGGER update_visitor_sessions_updated_at
    BEFORE UPDATE ON visitor_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_quotes_updated_at ON quotes;
CREATE TRIGGER update_quotes_updated_at
    BEFORE UPDATE ON quotes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_data_source_updates_updated_at ON data_source_updates;
CREATE TRIGGER update_data_source_updates_updated_at
    BEFORE UPDATE ON data_source_updates
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Domain sync triggers - fire when domains are verified or inserted
-- @see https://github.com/Glass-Finch/fl-domain-site/issues/467
DROP TRIGGER IF EXISTS on_domain_verified ON domains;
CREATE TRIGGER on_domain_verified
    AFTER UPDATE ON domains
    FOR EACH ROW
    EXECUTE FUNCTION sync_domain_to_edge_config();

DROP TRIGGER IF EXISTS on_domain_inserted ON domains;
CREATE TRIGGER on_domain_inserted
    AFTER INSERT ON domains
    FOR EACH ROW
    EXECUTE FUNCTION sync_new_domain_to_edge_config();

-- ============================================================================
-- 6. VIEWS
-- ============================================================================

-- Banner Display Priority View
CREATE OR REPLACE VIEW current_banner_display AS
SELECT * FROM (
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
  (SELECT q.*, 2 as priority
  FROM quotes q
  WHERE q.active = TRUE
    AND q.type = 'notification'
    AND (q.start_date IS NULL OR q.start_date <= CURRENT_DATE)
    AND (q.end_date IS NULL OR q.end_date >= CURRENT_DATE)
  LIMIT 1)
  UNION ALL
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
-- 7. DEFAULT DATA
-- ============================================================================

-- Initialize escape fund if empty
INSERT INTO escape_fund (total_amount, cat_contribution, singleton_key)
SELECT 23800, 3800, 1
WHERE NOT EXISTS (SELECT 1 FROM escape_fund);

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

-- Sample quotes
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

-- Initialize quote settings
INSERT INTO quote_settings (current_quote_id)
SELECT id FROM quotes
WHERE active = TRUE AND type = 'quote'
ORDER BY created_at
LIMIT 1
ON CONFLICT (id) DO NOTHING;

-- Seed initial data source records
INSERT INTO data_source_updates (source_name, status, record_count) VALUES
  ('blog_posts', 'Never loaded', 0),
  ('blog_comments', 'Never loaded', 0),
  ('frank_comments', 'Never loaded', 0),
  ('visitor_logs', 'Never loaded', 0)
ON CONFLICT (source_name) DO NOTHING;

-- ============================================================================
-- 8. ROW LEVEL SECURITY
-- ============================================================================

-- Analytics tables: RLS ENABLED since 2026-12-23.
-- The sites add rows and update their own session and page view, anyone can read,
-- and nobody outside can delete. (Supersedes Issue #371, which left RLS off.)
ALTER TABLE visitor_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anon insert sessions" ON visitor_sessions;
CREATE POLICY "Anon insert sessions" ON visitor_sessions
  FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Anon update sessions" ON visitor_sessions;
CREATE POLICY "Anon update sessions" ON visitor_sessions
  FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public read sessions" ON visitor_sessions;
CREATE POLICY "Public read sessions" ON visitor_sessions
  FOR SELECT USING (true);
-- The signed-in stats page can clear the data (its reset button).
DROP POLICY IF EXISTS "Auth delete sessions" ON visitor_sessions;
CREATE POLICY "Auth delete sessions" ON visitor_sessions
  FOR DELETE TO authenticated USING (true);

ALTER TABLE page_views ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anon insert page views" ON page_views;
CREATE POLICY "Anon insert page views" ON page_views
  FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Anon update page views" ON page_views;
CREATE POLICY "Anon update page views" ON page_views
  FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public read page views" ON page_views;
CREATE POLICY "Public read page views" ON page_views
  FOR SELECT USING (true);
-- The signed-in stats page can clear the data (its reset button).
DROP POLICY IF EXISTS "Auth delete page views" ON page_views;
CREATE POLICY "Auth delete page views" ON page_views
  FOR DELETE TO authenticated USING (true);

ALTER TABLE click_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anon insert clicks" ON click_events;
CREATE POLICY "Anon insert clicks" ON click_events
  FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Public read clicks" ON click_events;
CREATE POLICY "Public read clicks" ON click_events
  FOR SELECT USING (true);
-- The signed-in stats page can clear the data (its reset button).
DROP POLICY IF EXISTS "Auth delete clicks" ON click_events;
CREATE POLICY "Auth delete clicks" ON click_events
  FOR DELETE TO authenticated USING (true);

-- Edge-config sync functions run from triggers only. The public key cannot call them.
REVOKE EXECUTE ON FUNCTION sync_domain_to_edge_config() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION sync_new_domain_to_edge_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION sync_domain_to_edge_config() TO service_role;
GRANT EXECUTE ON FUNCTION sync_new_domain_to_edge_config() TO service_role;

-- King Maki Lisk email list (maki-lisk.vercel.app). The public can add a row and nothing else.
CREATE TABLE IF NOT EXISTS maki_email_list (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 5 AND 254 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name TEXT CHECK (name IS NULL OR char_length(name) <= 120),
  agreed_never_leaving BOOLEAN NOT NULL CHECK (agreed_never_leaving),
  source TEXT NOT NULL DEFAULT 'maki-lisk' CHECK (char_length(source) <= 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS maki_email_list_email_key ON maki_email_list (lower(email));
ALTER TABLE maki_email_list ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone can sign up" ON maki_email_list;
CREATE POLICY "anyone can sign up" ON maki_email_list
  FOR INSERT TO anon, authenticated WITH CHECK (true);
REVOKE ALL ON maki_email_list FROM anon, authenticated;
GRANT INSERT (email, name, agreed_never_leaving, source) ON maki_email_list TO anon, authenticated;

-- Every sign-up emails Maki through the notify-maki-signup edge function.
DROP TRIGGER IF EXISTS on_maki_signup_inserted ON maki_email_list;
CREATE TRIGGER on_maki_signup_inserted
  AFTER INSERT ON maki_email_list
  FOR EACH ROW EXECUTE FUNCTION supabase_functions.http_request(
    'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/notify-maki-signup',
    'POST',
    '{"Content-type":"application/json"}',
    '{}',
    '5000'
  );

-- Visitor log tables
ALTER TABLE visitor_log_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read visitor log events" ON visitor_log_events;
CREATE POLICY "Public read visitor log events" ON visitor_log_events
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage visitor log events" ON visitor_log_events;
CREATE POLICY "Auth manage visitor log events" ON visitor_log_events
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE visitor_log_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read visitor log snapshots" ON visitor_log_snapshots;
CREATE POLICY "Public read visitor log snapshots" ON visitor_log_snapshots
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage visitor log snapshots" ON visitor_log_snapshots;
CREATE POLICY "Auth manage visitor log snapshots" ON visitor_log_snapshots
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- Quotes tables
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read active quotes" ON quotes;
CREATE POLICY "Public read active quotes" ON quotes
  FOR SELECT USING (active = true);
DROP POLICY IF EXISTS "Authenticated manage quotes" ON quotes;
CREATE POLICY "Authenticated manage quotes" ON quotes
  FOR ALL USING (auth.role() = 'authenticated');

ALTER TABLE quote_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read quote settings" ON quote_settings;
CREATE POLICY "Public read quote settings" ON quote_settings
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth update quote settings" ON quote_settings;
CREATE POLICY "Auth update quote settings" ON quote_settings
  FOR UPDATE USING (auth.role() = 'authenticated');

ALTER TABLE user_banner_text ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anon submit banner text" ON user_banner_text;
CREATE POLICY "Anon submit banner text" ON user_banner_text
  FOR INSERT TO anon
  WITH CHECK (true);
DROP POLICY IF EXISTS "Public read banner text" ON user_banner_text;
CREATE POLICY "Public read banner text" ON user_banner_text
  FOR SELECT USING (true);

ALTER TABLE quote_rotation_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read quote rotation history" ON quote_rotation_history;
CREATE POLICY "Public read quote rotation history" ON quote_rotation_history
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage quote rotation history" ON quote_rotation_history;
CREATE POLICY "Auth manage quote rotation history" ON quote_rotation_history
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- Config tables
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read settings" ON app_settings;
CREATE POLICY "Public read settings" ON app_settings
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage settings" ON app_settings;
CREATE POLICY "Auth manage settings" ON app_settings
  FOR ALL USING (auth.role() = 'authenticated');

ALTER TABLE escape_fund ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read escape fund" ON escape_fund;
CREATE POLICY "Public read escape fund" ON escape_fund
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anon update escape fund" ON escape_fund;
CREATE POLICY "Anon update escape fund" ON escape_fund
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);

ALTER TABLE data_source_updates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read data source updates" ON data_source_updates;
CREATE POLICY "Public read data source updates" ON data_source_updates
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage data source updates" ON data_source_updates;
CREATE POLICY "Auth manage data source updates" ON data_source_updates
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- FK CONSTRAINTS (added after tables exist)
-- ============================================================================

-- FK for escape_fund.last_cat_session_id -> visitor_sessions.id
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
