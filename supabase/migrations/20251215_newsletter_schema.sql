-- Newsletter System Schema
-- Consolidated migration for email newsletter functionality

-- ============================================
-- CORE TABLES
-- ============================================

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

-- ============================================
-- TRACKING TABLES
-- ============================================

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

-- ============================================
-- INDEXES
-- ============================================

-- Subscriber indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_email ON newsletter_subscribers(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_active ON newsletter_subscribers(is_active);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_last_sent ON newsletter_subscribers(last_email_sent_at);

-- Send history indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_post_id ON newsletter_sends(post_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_status ON newsletter_sends(status);
CREATE INDEX IF NOT EXISTS idx_newsletter_sends_scheduled ON newsletter_sends(scheduled_for);

-- Summary indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_summaries_post_id ON newsletter_summaries(post_id);

-- Opens indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_opens_send_id ON newsletter_opens(send_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_opens_email ON newsletter_opens(email);

-- Clicks indexes
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_send_id ON newsletter_clicks(send_id);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_email ON newsletter_clicks(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_clicks_url ON newsletter_clicks(url);

-- ============================================
-- RPC FUNCTIONS
-- ============================================

-- Increment opens on the most recent sent newsletter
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

-- Increment clicks on the most recent sent newsletter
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
