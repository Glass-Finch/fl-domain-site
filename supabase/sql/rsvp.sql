-- ============================================================================
-- RSVP SCHEMA - rsvp.franklisk.com
-- ============================================================================
-- Site: rsvp.franklisk.com (Slumber Party Invitation)
-- Run order: 3 of 5 (after portfolio.sql)
--
-- Contents:
--   1. Tables (1)
--      - rsvp_responses
--   2. Row Level Security
-- ============================================================================

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- RSVP responses from Frank
CREATE TABLE IF NOT EXISTS rsvp_responses (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    response TEXT CHECK (response IN ('yes', 'need_time')) NOT NULL,
    preferred_date DATE,  -- Only set if response = 'need_time'
    responded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    device_fingerprint TEXT,
    ip_address INET,
    user_agent TEXT
);

-- ============================================================================
-- 2. ROW LEVEL SECURITY
-- ============================================================================

-- RSVP responses: anon insert only - no read access from client
ALTER TABLE rsvp_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anon insert RSVP responses" ON rsvp_responses;
CREATE POLICY "Anon insert RSVP responses" ON rsvp_responses
  FOR INSERT TO anon
  WITH CHECK (true);

-- No SELECT policy = can't read responses from client (service role can still read)
