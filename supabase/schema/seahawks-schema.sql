-- Seahawks Blog Database Schema
-- Run this SQL in Supabase SQL Editor: https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/sql/new

-- Create seahawks_posts table
CREATE TABLE IF NOT EXISTS seahawks_posts (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    preview TEXT NOT NULL,
    content TEXT NOT NULL,
    featured_media JSONB,
    embedded_media JSONB[],
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    source_urls TEXT[],
    generation_metadata JSONB
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_slug ON seahawks_posts(slug);
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_published_at ON seahawks_posts(published_at DESC);

-- Enable Row Level Security
ALTER TABLE seahawks_posts ENABLE ROW LEVEL SECURITY;

-- Allow public read access (anyone can view posts)
DROP POLICY IF EXISTS "Allow public read" ON seahawks_posts;
CREATE POLICY "Allow public read" ON seahawks_posts
    FOR SELECT
    USING (true);

-- Allow authenticated insert/update (for edge functions)
DROP POLICY IF EXISTS "Allow service insert" ON seahawks_posts;
CREATE POLICY "Allow service insert" ON seahawks_posts
    FOR INSERT
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow service update" ON seahawks_posts;
CREATE POLICY "Allow service update" ON seahawks_posts
    FOR UPDATE
    USING (true);

-- Insert a sample post to test the table
INSERT INTO seahawks_posts (title, slug, preview, content, published_at)
VALUES (
    'Welcome to Fuck The Seahawks',
    'welcome-to-fuck-the-seahawks',
    'Finally, a blog for those of us who appreciate good football and hate the 12th Man.',
    '<p>Look, I''ve been waiting for this moment since 2013 when the Seahawks bandwagon exploded and suddenly everyone was a "12th Man." Spare me.</p>
<p>This blog is dedicated to all of us in the NFC West who have to deal with Seattle twice a year. To the Cardinals fans who remember when they were pushovers. To the 49ers faithful who watched the LOB steal headlines. To Rams fans who... well, you''ve got your own problems.</p>
<p>Here''s what you''ll find here:</p>
<ul>
<li>Sharp game analysis (with receipts)</li>
<li>Fantasy football advice (especially when fading Seattle players)</li>
<li>Trade rumors and draft coverage</li>
<li>The occasional rant when Seattle does something stupid (so, often)</li>
</ul>
<p>Let''s get into it. Go Birds - just not <em>those</em> birds.</p>',
    NOW() - INTERVAL '2 days'
)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- Memory Table for Jokes/Metaphors/Sign-offs (to avoid repetition)
-- ============================================================================

-- Create seahawks_memory table
CREATE TABLE IF NOT EXISTS seahawks_memory (
    id SERIAL PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('joke', 'metaphor', 'signoff')),
    content TEXT NOT NULL,
    post_id INTEGER REFERENCES seahawks_posts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for efficient lookups
CREATE INDEX IF NOT EXISTS idx_seahawks_memory_type ON seahawks_memory(type);
CREATE INDEX IF NOT EXISTS idx_seahawks_memory_created_at ON seahawks_memory(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seahawks_memory_post_id ON seahawks_memory(post_id);

-- Enable Row Level Security
ALTER TABLE seahawks_memory ENABLE ROW LEVEL SECURITY;

-- Allow public read access
DROP POLICY IF EXISTS "Allow public read" ON seahawks_memory;
CREATE POLICY "Allow public read" ON seahawks_memory
    FOR SELECT
    USING (true);

-- Allow service role insert
DROP POLICY IF EXISTS "Allow service insert" ON seahawks_memory;
CREATE POLICY "Allow service insert" ON seahawks_memory
    FOR INSERT
    WITH CHECK (true);

-- Allow service role update/delete (for cleanup)
DROP POLICY IF EXISTS "Allow service update" ON seahawks_memory;
CREATE POLICY "Allow service update" ON seahawks_memory
    FOR UPDATE
    USING (true);

DROP POLICY IF EXISTS "Allow service delete" ON seahawks_memory;
CREATE POLICY "Allow service delete" ON seahawks_memory
    FOR DELETE
    USING (true);

-- ============================================================================
-- Verification
-- ============================================================================

-- Verify the tables exist
SELECT 'seahawks_posts table created successfully!' as status, COUNT(*) as post_count FROM seahawks_posts;
SELECT 'seahawks_memory table created successfully!' as status, COUNT(*) as memory_count FROM seahawks_memory;
