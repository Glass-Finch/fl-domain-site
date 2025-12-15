-- Add html_content column to newsletter_sends for debugging
-- Stores the actual HTML sent to recipients

ALTER TABLE newsletter_sends
ADD COLUMN IF NOT EXISTS html_content TEXT;

COMMENT ON COLUMN newsletter_sends.html_content IS 'Full HTML content sent to recipients for debugging';
