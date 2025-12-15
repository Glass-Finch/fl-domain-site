-- Add recipients column to newsletter_sends to track who received each send
-- This enables showing open/not-opened status per recipient

ALTER TABLE newsletter_sends
ADD COLUMN IF NOT EXISTS recipients JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN newsletter_sends.recipients IS 'Array of recipient emails at time of send, e.g. ["a@example.com", "b@example.com"]';
