-- User-Editable Banner Schema
-- Run this SQL in your Supabase SQL Editor to add user banner editing capability
-- This extends the existing quotes system with user-contributed banner text

-- 1. USER BANNER TEXT TABLE
-- Stores all user-edited banner text with full edit history
CREATE TABLE IF NOT EXISTS user_banner_text (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  text TEXT NOT NULL,
  ip_address TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. CREATE INDEXES for performance
CREATE INDEX IF NOT EXISTS idx_user_banner_created_at ON user_banner_text(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_banner_ip ON user_banner_text(ip_address);

-- 3. ENABLE ROW LEVEL SECURITY (for production use)
ALTER TABLE user_banner_text ENABLE ROW LEVEL SECURITY;

-- 4. CREATE POLICIES - Allow all operations for MVP (no auth)
CREATE POLICY "Allow all operations on user_banner_text" ON user_banner_text
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- 5. UPDATE current_banner_display VIEW
-- Add user-edited text as highest priority (if less than 24 hours old)
CREATE OR REPLACE VIEW current_banner_display AS
SELECT * FROM (
  -- First priority: user-edited banner text (if < 24 hours old)
  (SELECT
    NULL::UUID as id,
    ubt.text,
    NULL::TEXT as author,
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

  -- Second priority: active notifications
  (SELECT q.*, 2 as priority
  FROM quotes q
  WHERE q.active = TRUE
    AND q.type = 'notification'
    AND (q.start_date IS NULL OR q.start_date <= CURRENT_DATE)
    AND (q.end_date IS NULL OR q.end_date >= CURRENT_DATE)
  LIMIT 1)

  UNION ALL

  -- Third priority: current daily quote from settings
  (SELECT q.*, 3 as priority
  FROM quotes q
  JOIN quote_settings s ON q.id = s.current_quote_id
  WHERE q.active = TRUE
  LIMIT 1)
) combined
ORDER BY priority
LIMIT 1;

-- 6. CREATE HELPER VIEW for edit history (admin dashboard)
CREATE OR REPLACE VIEW user_banner_history AS
SELECT
  ubt.id,
  ubt.text,
  ubt.ip_address,
  ubt.country,
  ubt.region,
  ubt.city,
  ubt.created_at,
  CASE
    WHEN ubt.created_at > NOW() - INTERVAL '24 hours' THEN TRUE
    ELSE FALSE
  END as is_active
FROM user_banner_text ubt
ORDER BY ubt.created_at DESC;

-- 7. VERIFICATION QUERIES
-- Run these to verify the setup:

-- Check if user_banner_text table exists
-- SELECT COUNT(*) FROM user_banner_text;

-- View current banner display priority
-- SELECT * FROM current_banner_display;

-- View user banner edit history
-- SELECT * FROM user_banner_history LIMIT 10;
