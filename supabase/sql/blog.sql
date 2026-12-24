-- ============================================================================
-- BLOG SCHEMA - fucktheseahawks.com + WordPress Sync
-- ============================================================================
-- Site: fucktheseahawks.com (Seahawks blog) + WordPress content sync
-- Run order: 4 of 5 (after rsvp.sql)
--
-- Contents:
--   1. Tables (9)
--      - Seahawks: seahawks_posts, seahawks_memory, seahawks_posts_history, seahawks_comments
--      - WordPress: blog_posts, blog_comments, author_name_mappings, scraping_jobs, frank_comments
--   2. Indexes
--   3. Functions
--   4. Triggers
--   5. Views
--   6. Default Data
--   7. Row Level Security
--   8. Cron Jobs
-- ============================================================================

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1.1 Seahawks Blog Tables
-- ----------------------------------------------------------------------------

-- Seahawks Posts (AI-generated blog posts)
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
    generation_metadata JSONB,
    visible BOOLEAN DEFAULT false,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    version INTEGER DEFAULT 1
);

-- Seahawks Memory (jokes, metaphors, sign-offs to avoid repetition)
CREATE TABLE IF NOT EXISTS seahawks_memory (
    id SERIAL PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('joke', 'metaphor', 'signoff')),
    content TEXT NOT NULL,
    post_id INTEGER REFERENCES seahawks_posts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seahawks Posts History (version archive)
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
    changed_at TIMESTAMPTZ DEFAULT NOW(),
    changed_by TEXT DEFAULT 'system'
);

-- Seahawks Comments (contact form + Maki private chat)
CREATE TABLE IF NOT EXISTS seahawks_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT DEFAULT 'Anonymous',
    email TEXT,
    message TEXT NOT NULL,
    is_frank BOOLEAN DEFAULT false,
    self_destruct BOOLEAN DEFAULT false,
    self_destructed BOOLEAN DEFAULT false,
    visible_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    local_time TEXT,
    timezone TEXT,
    user_agent TEXT,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    screen_resolution TEXT,
    language TEXT,
    ip_address INET,
    country TEXT,
    region TEXT,
    city TEXT,
    is_read BOOLEAN DEFAULT false,
    referrer TEXT,
    page_url TEXT,
    original_message TEXT,
    edited_at TIMESTAMPTZ,
    is_deleted BOOLEAN DEFAULT false
);

-- ----------------------------------------------------------------------------
-- 1.2 WordPress Sync Tables
-- ----------------------------------------------------------------------------

-- Blog Posts (from WordPress RSS feed)
CREATE TABLE IF NOT EXISTS blog_posts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id INTEGER UNIQUE NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  author TEXT,
  published_at TIMESTAMP WITH TIME ZONE NOT NULL,
  content TEXT,
  excerpt TEXT,
  categories TEXT[],
  comment_count INTEGER DEFAULT 0,
  featured_image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Blog Comments (scraped from WordPress blog posts)
CREATE TABLE IF NOT EXISTS blog_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  comment_id INTEGER NOT NULL,
  post_id INTEGER REFERENCES blog_posts(post_id),
  post_url TEXT NOT NULL,
  author_name TEXT NOT NULL,
  comment_text TEXT NOT NULL,
  comment_date TIMESTAMP WITH TIME ZONE NOT NULL,
  parent_comment_id INTEGER,
  is_maki BOOLEAN DEFAULT FALSE,
  is_frank BOOLEAN DEFAULT FALSE,
  scraped_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(comment_id, post_url)
);

-- Author Name Mappings (for identifying Maki vs Frank)
CREATE TABLE IF NOT EXISTS author_name_mappings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  author_name TEXT UNIQUE NOT NULL,
  person_type TEXT CHECK (person_type IN ('maki', 'frank', 'other')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Scraping Jobs (for tracking background scraping progress)
CREATE TABLE IF NOT EXISTS scraping_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  job_type TEXT CHECK (job_type IN ('wordpress_posts', 'wordpress_comments', 'wordpress_posts_cron')),
  status TEXT CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  total_items INTEGER,
  processed_items INTEGER DEFAULT 0,
  successful_items INTEGER DEFAULT 0,
  failed_items INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Frank Comments (for visitor time tracking)
CREATE TABLE IF NOT EXISTS frank_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  comment_timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  comment_text TEXT,
  post_url TEXT,
  date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(comment_timestamp)
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

-- Seahawks posts indexes
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_slug ON seahawks_posts(slug);
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_published_at ON seahawks_posts(published_at DESC);

-- Seahawks memory indexes
CREATE INDEX IF NOT EXISTS idx_seahawks_memory_type ON seahawks_memory(type);
CREATE INDEX IF NOT EXISTS idx_seahawks_memory_created_at ON seahawks_memory(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seahawks_memory_post_id ON seahawks_memory(post_id);

-- Seahawks history indexes
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_history_post_id ON seahawks_posts_history(post_id);
CREATE INDEX IF NOT EXISTS idx_seahawks_posts_history_version ON seahawks_posts_history(post_id, version);

-- Seahawks comments indexes
CREATE INDEX IF NOT EXISTS idx_seahawks_comments_visible
ON seahawks_comments (is_frank, visible_until, created_at DESC);

-- Blog posts indexes
CREATE INDEX IF NOT EXISTS idx_blog_posts_post_id ON blog_posts(post_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published_at ON blog_posts(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_posts_url ON blog_posts(url);

-- Blog comments indexes
CREATE INDEX IF NOT EXISTS idx_blog_comments_post_id ON blog_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_blog_comments_comment_id ON blog_comments(comment_id);
CREATE INDEX IF NOT EXISTS idx_blog_comments_post_url ON blog_comments(post_url);
CREATE INDEX IF NOT EXISTS idx_blog_comments_is_maki ON blog_comments(is_maki);
CREATE INDEX IF NOT EXISTS idx_blog_comments_is_frank ON blog_comments(is_frank);
CREATE INDEX IF NOT EXISTS idx_blog_comments_date ON blog_comments(comment_date);
CREATE INDEX IF NOT EXISTS idx_blog_comments_author ON blog_comments(author_name);

-- Author name mappings indexes
CREATE INDEX IF NOT EXISTS idx_author_mappings_type ON author_name_mappings(person_type);

-- Scraping jobs indexes
CREATE INDEX IF NOT EXISTS idx_scraping_jobs_status ON scraping_jobs(status);
CREATE INDEX IF NOT EXISTS idx_scraping_jobs_type ON scraping_jobs(job_type);

-- Frank comments indexes
CREATE INDEX IF NOT EXISTS idx_frank_comments_timestamp ON frank_comments(comment_timestamp);
CREATE INDEX IF NOT EXISTS idx_frank_comments_date ON frank_comments(date);
CREATE INDEX IF NOT EXISTS idx_frank_comments_post_url ON frank_comments(post_url);

-- ============================================================================
-- 3. FUNCTIONS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 3.1 Seahawks Functions
-- ----------------------------------------------------------------------------

-- Versioning trigger for seahawks_posts
CREATE OR REPLACE FUNCTION seahawks_posts_versioning()
RETURNS TRIGGER AS $$
BEGIN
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
    NEW.updated_at = NOW();
    NEW.version = COALESCE(OLD.version, 0) + 1;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Self-destruct visibility for comments
CREATE OR REPLACE FUNCTION set_comment_visibility()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.self_destruct = true AND NEW.visible_until IS NULL THEN
        NEW.visible_until := NOW() + INTERVAL '24 hours';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Mark expired self-destruct comments
CREATE OR REPLACE FUNCTION mark_expired_comments()
RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE seahawks_comments
    SET self_destructed = true
    WHERE self_destruct = true
      AND visible_until IS NOT NULL
      AND visible_until <= NOW()
      AND self_destructed = false;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3.2 Cron Wrapper Functions
-- ----------------------------------------------------------------------------

-- Seahawks post generation cron wrapper
CREATE OR REPLACE FUNCTION invoke_seahawks_post_generation()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    project_url TEXT := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
    service_role_key TEXT;
BEGIN
    SELECT decrypted_secret INTO service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_service_role_key';

    IF service_role_key IS NULL THEN
        RAISE WARNING 'No service role key found in vault.';
        RETURN;
    END IF;

    PERFORM net.http_post(
        url := project_url || '/functions/v1/generate-seahawks-post',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || service_role_key
        ),
        body := '{}'::jsonb
    );

    RAISE NOTICE 'Seahawks post generation triggered';
END;
$$;

-- WordPress sync cron wrapper
CREATE OR REPLACE FUNCTION invoke_wordpress_sync()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    project_url TEXT := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
    service_role_key TEXT;
    new_job_id UUID;
BEGIN
    SELECT decrypted_secret INTO service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_service_role_key';

    IF service_role_key IS NULL THEN
        RAISE WARNING 'No service role key found in vault.';
        RETURN;
    END IF;

    -- Create a job record for tracking
    INSERT INTO scraping_jobs (job_type, status)
    VALUES ('wordpress_posts_cron', 'pending')
    RETURNING id INTO new_job_id;

    PERFORM net.http_post(
        url := project_url || '/functions/v1/sync-wordpress-posts',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || service_role_key
        ),
        body := jsonb_build_object(
            'rssUrl', 'https://franklisk.shubadub.com/feed/',
            'jobId', new_job_id::text
        )
    );

    RAISE NOTICE 'WordPress sync triggered with job %', new_job_id;
END;
$$;

-- ============================================================================
-- 4. TRIGGERS
-- ============================================================================

-- Seahawks posts versioning trigger
DROP TRIGGER IF EXISTS seahawks_posts_versioning ON seahawks_posts;
CREATE TRIGGER seahawks_posts_versioning
    BEFORE UPDATE ON seahawks_posts
    FOR EACH ROW
    EXECUTE FUNCTION seahawks_posts_versioning();

-- Comment self-destruct trigger
DROP TRIGGER IF EXISTS trigger_set_comment_visibility ON seahawks_comments;
CREATE TRIGGER trigger_set_comment_visibility
    BEFORE INSERT ON seahawks_comments
    FOR EACH ROW
    EXECUTE FUNCTION set_comment_visibility();

-- Blog posts updated_at trigger
CREATE TRIGGER update_blog_posts_updated_at
    BEFORE UPDATE ON blog_posts
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Blog comments updated_at trigger
CREATE TRIGGER update_blog_comments_updated_at
    BEFORE UPDATE ON blog_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Frank comments updated_at trigger
CREATE TRIGGER update_frank_comments_updated_at
    BEFORE UPDATE ON frank_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 5. VIEWS
-- ============================================================================

-- Category distribution view for blog generation
CREATE OR REPLACE VIEW seahawks_category_distribution AS
WITH targets(category, target_percent) AS (
  VALUES
    ('seahawks_news'::text, 30.0::numeric),
    ('nfl_general'::text, 20.0::numeric),
    ('betting_odds'::text, 20.0::numeric),
    ('seattle_local'::text, 10.0::numeric),
    ('pop_culture'::text, 10.0::numeric),
    ('iowa_midwest'::text, 3.0::numeric),
    ('world_events'::text, 7.0::numeric)
),
post_categories AS (
  SELECT
    generation_metadata->'search_terms'->>'category' as category,
    COUNT(*) as post_count
  FROM seahawks_posts
  WHERE generation_metadata->'search_terms'->>'category' IS NOT NULL
  GROUP BY 1
),
total AS (
  SELECT COALESCE(SUM(post_count), 0)::numeric as total_posts FROM post_categories
)
SELECT
  t.category,
  t.target_percent,
  COALESCE(p.post_count, 0)::integer as actual_count,
  CASE WHEN total.total_posts > 0
    THEN ROUND(COALESCE(p.post_count, 0) * 100.0 / total.total_posts, 1)
    ELSE 0
  END as actual_percent,
  t.target_percent - CASE WHEN total.total_posts > 0
    THEN ROUND(COALESCE(p.post_count, 0) * 100.0 / total.total_posts, 1)
    ELSE 0
  END as deficit
FROM targets t
LEFT JOIN post_categories p ON t.category = p.category
CROSS JOIN total
ORDER BY deficit DESC;

-- Pick next category function
CREATE OR REPLACE FUNCTION pick_next_category(last_cat TEXT DEFAULT NULL)
RETURNS TEXT AS $$
  SELECT category
  FROM seahawks_category_distribution
  WHERE (last_cat IS NULL OR category != last_cat)
  ORDER BY deficit DESC, RANDOM()
  LIMIT 1;
$$ LANGUAGE SQL;

-- ============================================================================
-- 6. DEFAULT DATA
-- ============================================================================

-- Seed initial author name mappings
INSERT INTO author_name_mappings (author_name, person_type, notes) VALUES
  ('Maki', 'maki', 'Primary name'),
  ('Maki Teriyaki', 'maki', 'Alt name'),
  ('Franklin Gerald Lisk', 'frank', 'Full name'),
  ('Bonk', 'frank', 'Alt name')
ON CONFLICT (author_name) DO NOTHING;

-- Sample Seahawks post (welcome post)
INSERT INTO seahawks_posts (title, slug, preview, content, published_at, visible)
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
    NOW() - INTERVAL '2 days',
    true
)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- 7. ROW LEVEL SECURITY
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 7.1 Seahawks Tables
-- ----------------------------------------------------------------------------

ALTER TABLE seahawks_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_visible" ON seahawks_posts;
CREATE POLICY "anon_read_visible" ON seahawks_posts
  FOR SELECT TO anon
  USING (visible = true);
DROP POLICY IF EXISTS "auth_all" ON seahawks_posts;
CREATE POLICY "auth_all" ON seahawks_posts
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);
-- Allow service role insert/update for edge functions
DROP POLICY IF EXISTS "Allow service insert" ON seahawks_posts;
CREATE POLICY "Allow service insert" ON seahawks_posts
  FOR INSERT
  WITH CHECK (true);
DROP POLICY IF EXISTS "Allow service update" ON seahawks_posts;
CREATE POLICY "Allow service update" ON seahawks_posts
  FOR UPDATE
  USING (true);

ALTER TABLE seahawks_memory ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read memory" ON seahawks_memory;
CREATE POLICY "Public read memory" ON seahawks_memory
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage memory" ON seahawks_memory;
CREATE POLICY "Auth manage memory" ON seahawks_memory
  FOR ALL USING (auth.role() = 'authenticated');
DROP POLICY IF EXISTS "Allow service insert" ON seahawks_memory;
CREATE POLICY "Allow service insert" ON seahawks_memory
  FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow service update" ON seahawks_memory;
CREATE POLICY "Allow service update" ON seahawks_memory
  FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Allow service delete" ON seahawks_memory;
CREATE POLICY "Allow service delete" ON seahawks_memory
  FOR DELETE USING (true);

ALTER TABLE seahawks_posts_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read history" ON seahawks_posts_history;
CREATE POLICY "Public read history" ON seahawks_posts_history
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage history" ON seahawks_posts_history;
CREATE POLICY "Auth manage history" ON seahawks_posts_history
  FOR ALL USING (auth.role() = 'authenticated');
DROP POLICY IF EXISTS "Allow service insert" ON seahawks_posts_history;
CREATE POLICY "Allow service insert" ON seahawks_posts_history
  FOR INSERT WITH CHECK (true);

ALTER TABLE seahawks_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_insert" ON seahawks_comments;
CREATE POLICY "anon_insert" ON seahawks_comments
  FOR INSERT TO anon
  WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update" ON seahawks_comments;
CREATE POLICY "anon_update" ON seahawks_comments
  FOR UPDATE TO anon
  USING (true)
  WITH CHECK (true);
DROP POLICY IF EXISTS "Public read comments" ON seahawks_comments;
CREATE POLICY "Public read comments" ON seahawks_comments
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "auth_all" ON seahawks_comments;
CREATE POLICY "auth_all" ON seahawks_comments
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- Grant permissions for anon
GRANT INSERT ON seahawks_comments TO anon;
GRANT SELECT ON seahawks_comments TO anon;
GRANT UPDATE ON seahawks_comments TO anon;

-- ----------------------------------------------------------------------------
-- 7.2 WordPress Tables
-- ----------------------------------------------------------------------------

ALTER TABLE blog_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read blog posts" ON blog_posts;
CREATE POLICY "Public read blog posts" ON blog_posts
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Authenticated manage blog posts" ON blog_posts;
CREATE POLICY "Authenticated manage blog posts" ON blog_posts
  FOR ALL USING (auth.role() = 'authenticated');

ALTER TABLE blog_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read blog comments" ON blog_comments;
CREATE POLICY "Public read blog comments" ON blog_comments
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage blog comments" ON blog_comments;
CREATE POLICY "Auth manage blog comments" ON blog_comments
  FOR ALL USING (auth.role() = 'authenticated');

ALTER TABLE author_name_mappings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read author name mappings" ON author_name_mappings;
CREATE POLICY "Public read author name mappings" ON author_name_mappings
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "Auth manage author name mappings" ON author_name_mappings;
CREATE POLICY "Auth manage author name mappings" ON author_name_mappings
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE scraping_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Auth manage jobs" ON scraping_jobs;
CREATE POLICY "Auth manage jobs" ON scraping_jobs
  FOR ALL USING (auth.role() = 'authenticated');

-- ============================================================================
-- 8. CRON JOBS
-- ============================================================================

-- Unschedule if exists (safe to run multiple times)
DO $$
BEGIN
    PERFORM cron.unschedule('generate-seahawks-post')
    FROM cron.job WHERE jobname = 'generate-seahawks-post';
EXCEPTION
    WHEN undefined_table THEN NULL;
END;
$$;

-- Schedule Seahawks post generation: every 6 hours at :10
SELECT cron.schedule(
    'generate-seahawks-post',
    '10 2,8,14,20 * * *',
    $$SELECT invoke_seahawks_post_generation()$$
);

-- Unschedule WordPress sync if exists
DO $$
BEGIN
    PERFORM cron.unschedule('sync-wordpress-posts')
    FROM cron.job WHERE jobname = 'sync-wordpress-posts';
EXCEPTION
    WHEN undefined_table THEN NULL;
END;
$$;

-- Schedule WordPress sync: every 20 minutes
SELECT cron.schedule(
    'sync-wordpress-posts',
    '0,20,40 * * * *',
    $$SELECT invoke_wordpress_sync()$$
);

-- Server-only since 2026-12-23: the public key cannot run these. Cron and the edge functions still can.
REVOKE EXECUTE ON FUNCTION invoke_seahawks_post_generation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION invoke_seahawks_post_generation() TO service_role;
REVOKE EXECUTE ON FUNCTION invoke_wordpress_sync() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION invoke_wordpress_sync() TO service_role;
