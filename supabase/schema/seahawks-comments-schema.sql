-- Seahawks Comments Table
-- Dual-purpose: Contact form (public) and private chat (Frank's view)

CREATE TABLE IF NOT EXISTS seahawks_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- User input
    name TEXT DEFAULT 'Anonymous',
    email TEXT,
    message TEXT NOT NULL,

    -- Mode flags
    is_frank BOOLEAN DEFAULT false,      -- true = submitted from Frank's view
    self_destruct BOOLEAN DEFAULT false, -- user chose ephemeral option
    self_destructed BOOLEAN DEFAULT false, -- has been hidden (past visible_until)
    visible_until TIMESTAMPTZ,           -- null = permanent, timestamp = auto-hide after

    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT now(),
    local_time TEXT,                     -- user's local time string
    timezone TEXT,                       -- user's timezone (e.g., "America/Los_Angeles")

    -- Device/Browser info
    user_agent TEXT,                     -- full user agent string
    browser TEXT,                        -- parsed browser name/version
    os TEXT,                             -- operating system
    device_type TEXT,                    -- desktop/mobile/tablet
    screen_resolution TEXT,              -- e.g., "1920x1080"
    language TEXT,                       -- browser language

    -- Network info
    ip_address INET,                     -- IPv4/IPv6 address
    country TEXT,                        -- geo: country
    region TEXT,                         -- geo: state/region
    city TEXT,                           -- geo: city

    -- Tracking
    is_read BOOLEAN DEFAULT false,       -- for your tracking
    referrer TEXT,                       -- where they came from
    page_url TEXT,                       -- which page they were on

    -- Edit tracking
    original_message TEXT,               -- preserved original before any edits
    edited_at TIMESTAMPTZ,               -- when last edited

    -- Soft delete
    is_deleted BOOLEAN DEFAULT false     -- soft delete flag (keeps data in DB)
);

-- Index for efficient querying of visible comments
CREATE INDEX IF NOT EXISTS idx_seahawks_comments_visible
ON seahawks_comments (is_frank, visible_until, created_at DESC);

-- Enable RLS
ALTER TABLE seahawks_comments ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can insert (for the contact/comment form)
CREATE POLICY "Anyone can insert comments" ON seahawks_comments
    FOR INSERT TO anon, authenticated
    WITH CHECK (true);

-- Policy: Only select comments from Frank's view that are still visible
-- This prevents public users from seeing the private chat
CREATE POLICY "Select visible frank comments" ON seahawks_comments
    FOR SELECT TO anon, authenticated
    USING (
        is_frank = true
        AND self_destructed = false
        AND is_deleted = false
    );

-- Policy: Allow updating comments (for edit/delete)
-- Security is handled at UI level (only Frank sees delete buttons in Maki mode)
CREATE POLICY "Anyone can update comments" ON seahawks_comments
    FOR UPDATE TO anon, authenticated
    USING (is_deleted = false)
    WITH CHECK (true);

-- Grant permissions
GRANT INSERT ON seahawks_comments TO anon;
GRANT SELECT ON seahawks_comments TO anon;
GRANT UPDATE ON seahawks_comments TO anon;

-- Function to set visible_until when self_destruct is true
CREATE OR REPLACE FUNCTION set_comment_visibility()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.self_destruct = true AND NEW.visible_until IS NULL THEN
        NEW.visible_until := now() + interval '24 hours';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-set visibility
DROP TRIGGER IF EXISTS trigger_set_comment_visibility ON seahawks_comments;
CREATE TRIGGER trigger_set_comment_visibility
    BEFORE INSERT ON seahawks_comments
    FOR EACH ROW
    EXECUTE FUNCTION set_comment_visibility();

-- ===========================================
-- Auto-destruct Expired Comments
-- ===========================================
-- Function to mark expired comments as self_destructed
CREATE OR REPLACE FUNCTION mark_expired_comments()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE seahawks_comments
    SET self_destructed = true
    WHERE self_destruct = true
      AND visible_until IS NOT NULL
      AND visible_until <= now()
      AND self_destructed = false;
END;
$$;

-- Schedule to run every 5 minutes (optional - requires pg_cron)
-- SELECT cron.schedule('destruct-expired-comments', '*/5 * * * *', 'SELECT mark_expired_comments()');

-- ===========================================
-- Email Notification via Webhook
-- ===========================================
-- After creating the edge function, set up a database webhook:
-- 1. Go to Supabase Dashboard > Database > Webhooks
-- 2. Create new webhook:
--    - Name: notify-comment
--    - Table: seahawks_comments
--    - Events: INSERT, UPDATE
--    - Type: Supabase Edge Function
--    - Function: notify-comment
--
-- Required secrets in Edge Functions:
--    - RESEND_API_KEY: Your Resend API key
--    - NOTIFICATION_EMAIL: Email to receive notifications (optional, defaults to mike@jurowski.com)
