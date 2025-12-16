-- Add event_time to notification_queue
-- Stores when the open/click actually happened (vs created_at which is when it was queued)

ALTER TABLE notification_queue
ADD COLUMN IF NOT EXISTS event_time TIMESTAMP WITH TIME ZONE;

-- Backfill existing rows to use created_at as fallback
UPDATE notification_queue SET event_time = created_at WHERE event_time IS NULL;
