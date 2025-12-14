-- Add missing columns to seahawks_posts_history table
-- These columns preserve all post data during version changes

ALTER TABLE seahawks_posts_history
ADD COLUMN IF NOT EXISTS source_urls jsonb,
ADD COLUMN IF NOT EXISTS generation_metadata jsonb,
ADD COLUMN IF NOT EXISTS featured_media jsonb,
ADD COLUMN IF NOT EXISTS embedded_media jsonb;

-- Add comment explaining the columns
COMMENT ON COLUMN seahawks_posts_history.source_urls IS 'Original news article URLs that triggered the post';
COMMENT ON COLUMN seahawks_posts_history.generation_metadata IS 'Models used, QA extractions, topic summary, sign-off';
COMMENT ON COLUMN seahawks_posts_history.featured_media IS 'Featured image URL and caption';
COMMENT ON COLUMN seahawks_posts_history.embedded_media IS 'GIFs and other embedded content';
