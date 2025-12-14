-- Seahawks Posts Visibility & Versioning Migration
-- Run this SQL in Supabase SQL Editor: https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/sql/new

-- ============================================================================
-- Add visibility column (default hidden for new auto-generated posts)
-- ============================================================================
ALTER TABLE seahawks_posts
ADD COLUMN IF NOT EXISTS visible BOOLEAN DEFAULT false;

-- ============================================================================
-- Add modification tracking
-- ============================================================================
ALTER TABLE seahawks_posts
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- ============================================================================
-- Add version tracking
-- ============================================================================
ALTER TABLE seahawks_posts
ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;

-- ============================================================================
-- Create post history table for versioning
-- ============================================================================
CREATE TABLE IF NOT EXISTS seahawks_posts_history (
    id SERIAL PRIMARY KEY,
    post_id INTEGER REFERENCES seahawks_posts(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    title TEXT,
    content TEXT,
    preview TEXT,
    source_urls JSONB,
    generation_metadata JSONB,
    featured_media JSONB,
    embedded_media JSONB,
    changed_at TIMESTAMPTZ DEFAULT now(),
    changed_by TEXT DEFAULT 'system'
);

-- Create index for efficient history lookups
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_history_post_id ON seahawks_posts_history(post_id);
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_history_version ON seahawks_posts_history(post_id, version);

-- Enable RLS on history table
ALTER TABLE seahawks_posts_history ENABLE ROW LEVEL SECURITY;

-- Allow public read access to history
DROP POLICY IF EXISTS "Allow public read" ON seahawks_posts_history;
CREATE POLICY "Allow public read" ON seahawks_posts_history
    FOR SELECT
    USING (true);

-- Allow service insert to history
DROP POLICY IF EXISTS "Allow service insert" ON seahawks_posts_history;
CREATE POLICY "Allow service insert" ON seahawks_posts_history
    FOR INSERT
    WITH CHECK (true);

-- ============================================================================
-- Set all existing posts to visible (they were already published)
-- ============================================================================
UPDATE seahawks_posts SET visible = true WHERE visible IS NULL OR visible = false;

-- ============================================================================
-- Hide the last 2 posts (most recent by published_at)
-- ============================================================================
UPDATE seahawks_posts
SET visible = false
WHERE id IN (
    SELECT id FROM seahawks_posts
    ORDER BY published_at DESC
    LIMIT 2
);

-- ============================================================================
-- Trigger function: auto-archive old version + update timestamp/version
-- ============================================================================
CREATE OR REPLACE FUNCTION seahawks_posts_versioning()
RETURNS TRIGGER AS $$
BEGIN
    -- Archive old version to history (only if content actually changed)
    IF OLD.title IS DISTINCT FROM NEW.title
       OR OLD.content IS DISTINCT FROM NEW.content
       OR OLD.preview IS DISTINCT FROM NEW.preview THEN
        INSERT INTO seahawks_posts_history (
            post_id, version, title, content, preview,
            source_urls, generation_metadata, featured_media, embedded_media,
            changed_by
        )
        VALUES (
            OLD.id, OLD.version, OLD.title, OLD.content, OLD.preview,
            OLD.source_urls, OLD.generation_metadata, OLD.featured_media, OLD.embedded_media,
            'auto-archive'
        );
    END IF;

    -- Update metadata
    NEW.updated_at = now();
    NEW.version = COALESCE(OLD.version, 0) + 1;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS seahawks_posts_versioning ON seahawks_posts;
CREATE TRIGGER seahawks_posts_versioning
    BEFORE UPDATE ON seahawks_posts
    FOR EACH ROW
    EXECUTE FUNCTION seahawks_posts_versioning();

-- ============================================================================
-- Verification
-- ============================================================================
SELECT 'Migration complete!' as status;
SELECT id, title, visible, version FROM seahawks_posts ORDER BY published_at DESC LIMIT 5;
