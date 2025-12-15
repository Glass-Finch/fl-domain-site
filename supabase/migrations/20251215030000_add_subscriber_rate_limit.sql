-- Add last_email_sent_at column to newsletter_subscribers for rate limiting
-- Prevents any subscriber from receiving more than 1 email per hour

ALTER TABLE newsletter_subscribers
ADD COLUMN IF NOT EXISTS last_email_sent_at TIMESTAMP WITH TIME ZONE;

-- Index for efficient rate limit checks
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_last_sent
ON newsletter_subscribers(last_email_sent_at);
