-- Add author field to user_banner_text table
-- Run this AFTER running setup-user-banner.sql

-- 1. ADD AUTHOR COLUMN to existing table
ALTER TABLE user_banner_text
ADD COLUMN IF NOT EXISTS author TEXT;

-- 2. DROP and recreate current_banner_display VIEW to include author
DROP VIEW IF EXISTS current_banner_display;

CREATE VIEW current_banner_display AS
SELECT * FROM (
  -- First priority: user-edited banner text (if < 24 hours old)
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

-- 3. DROP and recreate user_banner_history VIEW to include author
DROP VIEW IF EXISTS user_banner_history;

CREATE VIEW user_banner_history AS
SELECT
  ubt.id,
  ubt.text,
  ubt.author,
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

-- 4. VERIFICATION
-- Check that author column exists
-- SELECT column_name, data_type FROM information_schema.columns
-- WHERE table_name = 'user_banner_text';

-- View current banner display with author
-- SELECT * FROM current_banner_display;
