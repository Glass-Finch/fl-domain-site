-- RSVP Responses Table
-- Tracks responses to the Yu-Gi-Oh slumber party RSVP page
-- Part of issue #395

CREATE TABLE IF NOT EXISTS rsvp_responses (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    response TEXT CHECK (response IN ('yes', 'need_time')) NOT NULL,
    preferred_date DATE,  -- Only set if response = 'need_time'
    responded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    device_fingerprint TEXT,
    ip_address INET,
    user_agent TEXT
);

-- Enable RLS
ALTER TABLE rsvp_responses ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can insert (device check is client-side)
CREATE POLICY "Allow insert for RSVP" ON rsvp_responses
    FOR INSERT TO anon WITH CHECK (true);

-- No SELECT policy = anon can't read responses (service role can still read for notifications)
