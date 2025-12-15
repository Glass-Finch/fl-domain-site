-- Fix newsletter_sends status constraint to include 'pending'
-- Bug: send-newsletter was inserting 'pending' but constraint only allowed scheduled/sent/failed

ALTER TABLE newsletter_sends
DROP CONSTRAINT IF EXISTS newsletter_sends_status_check;

ALTER TABLE newsletter_sends
ADD CONSTRAINT newsletter_sends_status_check
CHECK (status IN ('pending', 'scheduled', 'sent', 'failed'));
