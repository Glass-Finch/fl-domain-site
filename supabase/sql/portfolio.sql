-- ============================================================================
-- PORTFOLIO SCHEMA - franklisk.com
-- ============================================================================
-- Site: franklisk.com
-- Run order: 2 of 5 (after core.sql)
--
-- Contents:
--   1. Tables (1)
--      - portfolio_contacts
--   2. Indexes
--   3. Default Data
--   4. Row Level Security
--   5. Database Webhooks (documentation)
-- ============================================================================

-- ============================================================================
-- 1. TABLES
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

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

-- Index for faster queries on non-deleted submissions
CREATE INDEX IF NOT EXISTS idx_portfolio_contacts_not_deleted
ON portfolio_contacts (created_at DESC)
WHERE is_deleted = false;

-- ============================================================================
-- 3. DEFAULT DATA
-- ============================================================================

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

-- ============================================================================
-- 4. ROW LEVEL SECURITY
-- ============================================================================

-- Portfolio contacts: anon insert/read/update (UI controls access via device detection)
-- Note: Not truly secured - relies on isFrank() UI check for admin features
ALTER TABLE portfolio_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anon insert portfolio contacts" ON portfolio_contacts;
CREATE POLICY "Anon insert portfolio contacts" ON portfolio_contacts
  FOR INSERT TO anon
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anon read portfolio contacts" ON portfolio_contacts;
CREATE POLICY "Anon read portfolio contacts" ON portfolio_contacts
  FOR SELECT TO anon
  USING (true);

DROP POLICY IF EXISTS "Anon update portfolio contacts" ON portfolio_contacts;
CREATE POLICY "Anon update portfolio contacts" ON portfolio_contacts
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- 5. DATABASE WEBHOOKS
-- ============================================================================

-- Webhook trigger for contact notifications
-- Note: Requires supabase_functions schema and http_request function
-- This may need to be set up via Supabase Dashboard if the function doesn't exist
DO $$
BEGIN
    -- Only create trigger if the function exists
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'supabase_functions' AND p.proname = 'http_request'
    ) THEN
        DROP TRIGGER IF EXISTS on_portfolio_contact_inserted ON portfolio_contacts;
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
    END IF;
END $$;
