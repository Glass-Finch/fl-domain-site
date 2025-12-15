-- Notification Queue for Batching
-- Issue #123: Batch notification emails to prevent spam

-- Queue table for pending notification events
CREATE TABLE IF NOT EXISTS notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT CHECK (event_type IN ('open', 'click')) NOT NULL,
  email TEXT NOT NULL,
  send_id UUID REFERENCES newsletter_sends(id),
  url TEXT,  -- For click events only
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for efficient pending event queries
CREATE INDEX IF NOT EXISTS idx_notification_queue_created
  ON notification_queue(created_at);

-- Index for grouping by send_id
CREATE INDEX IF NOT EXISTS idx_notification_queue_send_id
  ON notification_queue(send_id);
