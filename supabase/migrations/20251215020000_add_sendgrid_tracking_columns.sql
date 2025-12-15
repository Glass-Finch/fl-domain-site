-- Add SendGrid tracking columns that were missing from initial migration
-- These columns enable event deduplication via sg_event_id

-- Add columns to newsletter_opens
ALTER TABLE newsletter_opens
ADD COLUMN IF NOT EXISTS sg_event_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS sg_timestamp TIMESTAMP WITH TIME ZONE;

-- Add columns to newsletter_clicks
ALTER TABLE newsletter_clicks
ADD COLUMN IF NOT EXISTS sg_event_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS sg_timestamp TIMESTAMP WITH TIME ZONE;
