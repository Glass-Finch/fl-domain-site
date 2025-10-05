-- Supabase Quotes Database Schema
-- Run this SQL in your Supabase SQL Editor to set up the quotes system

-- Enable Row Level Security (RLS) and create policies
-- Note: For MVP, we'll keep these open. In production, restrict access.

-- 1. QUOTES TABLE
-- Stores quotes and notifications that display in the site banner
CREATE TABLE IF NOT EXISTS quotes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  text TEXT NOT NULL,
  author TEXT,
  type TEXT DEFAULT 'quote' CHECK (type IN ('quote', 'notification')),
  start_date DATE,
  end_date DATE,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. QUOTE SETTINGS TABLE
-- Stores which quote is currently the daily quote
CREATE TABLE IF NOT EXISTS quote_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1), -- Ensures only one row
  current_quote_id UUID REFERENCES quotes(id),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. CREATE INDEXES for better query performance
CREATE INDEX IF NOT EXISTS idx_quotes_active ON quotes(active);
CREATE INDEX IF NOT EXISTS idx_quotes_type ON quotes(type);
CREATE INDEX IF NOT EXISTS idx_quotes_dates ON quotes(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);

-- 4. CREATE UPDATED_AT TRIGGER for quotes
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_quotes_updated_at
    BEFORE UPDATE ON quotes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 5. ENABLE ROW LEVEL SECURITY (for production use)
-- For MVP, we'll keep it open for development
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;

-- 6. CREATE POLICIES - Allow all operations for MVP (no auth)
CREATE POLICY "Allow all operations on quotes" ON quotes
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- 7. CREATE USEFUL VIEWS FOR QUOTES

-- Active quotes view (excludes inactive and expired)
CREATE OR REPLACE VIEW active_quotes AS
SELECT *
FROM quotes
WHERE active = TRUE
  AND type = 'quote'
ORDER BY created_at DESC;

-- Active notifications view (within date range)
CREATE OR REPLACE VIEW active_notifications AS
SELECT *
FROM quotes
WHERE active = TRUE
  AND type = 'notification'
  AND (start_date IS NULL OR start_date <= CURRENT_DATE)
  AND (end_date IS NULL OR end_date >= CURRENT_DATE)
ORDER BY created_at DESC;

-- Current display view (notification priority, then current quote from settings)
CREATE OR REPLACE VIEW current_banner_display AS
SELECT * FROM (
  -- First priority: active notifications
  (SELECT q.*, 1 as priority
  FROM quotes q
  WHERE q.active = TRUE
    AND q.type = 'notification'
    AND (q.start_date IS NULL OR q.start_date <= CURRENT_DATE)
    AND (q.end_date IS NULL OR q.end_date >= CURRENT_DATE)
  LIMIT 1)

  UNION ALL

  -- Second priority: current daily quote from settings
  (SELECT q.*, 2 as priority
  FROM quotes q
  JOIN quote_settings s ON q.id = s.current_quote_id
  WHERE q.active = TRUE
  LIMIT 1)
) combined
ORDER BY priority
LIMIT 1;

-- 8. INSERT SAMPLE DATA

-- Insert sample quotes
INSERT INTO quotes (text, author, type, active) VALUES
  ('The only way to do great work is to love what you do.', 'Steve Jobs', 'quote', true),
  ('Innovation distinguishes between a leader and a follower.', 'Steve Jobs', 'quote', true),
  ('Life is what happens when you''re busy making other plans.', 'John Lennon', 'quote', true),
  ('The future belongs to those who believe in the beauty of their dreams.', 'Eleanor Roosevelt', 'quote', true),
  ('It is never too late to be what you might have been.', 'George Eliot', 'quote', true),
  ('The best time to plant a tree was 20 years ago. The second best time is now.', 'Chinese Proverb', 'quote', true),
  ('Your time is limited, don''t waste it living someone else''s life.', 'Steve Jobs', 'quote', true),
  ('The only impossible journey is the one you never begin.', 'Tony Robbins', 'quote', true),
  ('Success is not final, failure is not fatal: it is the courage to continue that counts.', 'Winston Churchill', 'quote', true),
  ('Believe you can and you''re halfway there.', 'Theodore Roosevelt', 'quote', true);

-- Insert a sample notification (inactive by default for testing)
INSERT INTO quotes (text, type, start_date, end_date, active) VALUES
  ('Site maintenance scheduled for tonight at 10 PM EST', 'notification', CURRENT_DATE, CURRENT_DATE + INTERVAL '1 day', false);

-- Initialize quote settings with the first quote
INSERT INTO quote_settings (current_quote_id)
SELECT id FROM quotes
WHERE active = TRUE AND type = 'quote'
ORDER BY created_at
LIMIT 1
ON CONFLICT (id) DO NOTHING;

-- 9. VERIFICATION QUERIES
-- Run these after setting up to verify everything is working:

-- SELECT COUNT(*) as total_quotes FROM quotes WHERE type = 'quote';
-- SELECT COUNT(*) as total_notifications FROM quotes WHERE type = 'notification';
-- SELECT * FROM active_quotes LIMIT 5;
-- SELECT * FROM quote_settings;
-- SELECT * FROM current_banner_display;