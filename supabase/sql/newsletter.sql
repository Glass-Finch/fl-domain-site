-- ============================================================================
-- NEWSLETTER SCHEMA - summersavefile.com
-- ============================================================================
-- Site: summersavefile.com (Summer Save File Newsletter)
-- Run order: 5 of 5 (after blog.sql)
--
-- Contents:
--   1. Tables (6)
--      - newsletter_subscribers
--      - newsletter_sends
--      - newsletter_summaries
--      - newsletter_opens
--      - newsletter_clicks
--      - notification_queue
--   2. Indexes
--   3. Functions
--      - increment_newsletter_opens()
--      - increment_newsletter_clicks()
--      - delete_newsletter_send()
--      - invoke_notification_batch_processor()
--   4. Foreign Key Constraints
--   5. Default Data
--   6. Row Level Security
--   7. Cron Jobs
-- ============================================================================

-- ============================================================================
-- 1. TABLES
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
-- Note: References blog_posts from blog.sql (run order dependency)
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

-- Cached AI summaries for posts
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

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

-- Newsletter subscribers indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_email ON newsletter_subscribers(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_active ON newsletter_subscribers(is_active);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_last_sent ON newsletter_subscribers(last_email_sent_at);

-- Newsletter sends indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_post_id ON newsletter_sends(post_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_status ON newsletter_sends(status);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_scheduled ON newsletter_sends(scheduled_for);

-- Newsletter summaries indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_summaries_post_id ON newsletter_summaries(post_id);

-- Newsletter opens indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_opens_send_id ON newsletter_opens(send_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_opens_email ON newsletter_opens(email);

-- Newsletter clicks indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_send_id ON newsletter_clicks(send_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_email ON newsletter_clicks(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_url ON newsletter_clicks(url);

-- Notification queue indexes
CREATE INDEX IF NOT EXISTS idx_notification_queue_created ON notification_queue(created_at);
CREATE INDEX IF NOT EXISTS idx_notification_queue_send_id ON notification_queue(send_id);

-- ============================================================================
-- 3. FUNCTIONS
-- ============================================================================

-- Increment opens for most recent sent newsletter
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

-- Increment clicks for most recent sent newsletter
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

-- Wrapper function to invoke notification batch processor edge function
-- Note: Requires pg_net extension and vault secret for service role key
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

-- ============================================================================
-- 4. FOREIGN KEY CONSTRAINTS
-- ============================================================================

-- FK constraint for newsletter_opens.email -> newsletter_subscribers.email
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

-- FK constraint for newsletter_clicks.email -> newsletter_subscribers.email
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

-- ============================================================================
-- 5. DEFAULT DATA
-- ============================================================================

-- Newsletter config (Summer Save File persona)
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
-- 6. ROW LEVEL SECURITY
-- ============================================================================

-- Newsletter subscribers: RLS enabled, public read (dashboard uses anon key)
ALTER TABLE newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read" ON newsletter_subscribers;
CREATE POLICY "public_read" ON newsletter_subscribers
    FOR SELECT USING (true);

-- Newsletter sends: RLS enabled, public read
ALTER TABLE newsletter_sends ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read" ON newsletter_sends;
CREATE POLICY "public_read" ON newsletter_sends
    FOR SELECT USING (true);

-- Newsletter opens: RLS enabled, public read
ALTER TABLE newsletter_opens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read" ON newsletter_opens;
CREATE POLICY "public_read" ON newsletter_opens
    FOR SELECT USING (true);

-- Newsletter clicks: RLS enabled, public read
ALTER TABLE newsletter_clicks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read" ON newsletter_clicks;
CREATE POLICY "public_read" ON newsletter_clicks
    FOR SELECT USING (true);

-- Notification queue: RLS enabled, public read
ALTER TABLE notification_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read" ON notification_queue;
CREATE POLICY "public_read" ON notification_queue
    FOR SELECT USING (true);

-- Newsletter summaries: public read, authenticated manage
ALTER TABLE newsletter_summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read summaries" ON newsletter_summaries;
CREATE POLICY "Public read summaries" ON newsletter_summaries
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Auth manage summaries" ON newsletter_summaries;
CREATE POLICY "Auth manage summaries" ON newsletter_summaries
    FOR ALL USING (auth.role() = 'authenticated');

-- ============================================================================
-- 7. CRON JOBS
-- ============================================================================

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

-- Server-only since 2026-12-23: the public key cannot run these. Cron and the edge functions still can.
REVOKE EXECUTE ON FUNCTION delete_newsletter_send(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_newsletter_send(UUID) TO service_role;
REVOKE EXECUTE ON FUNCTION invoke_notification_batch_processor() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION invoke_notification_batch_processor() TO service_role;
