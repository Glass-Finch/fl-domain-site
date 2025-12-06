-- Migration: Add featured_image_url to blog_posts
-- Run this on existing databases to add the featured image column

-- Add the column if it doesn't exist
ALTER TABLE blog_posts
ADD COLUMN IF NOT EXISTS featured_image_url TEXT;

-- After running this migration:
-- 1. Deploy the updated edge function: supabase functions deploy sync-wordpress-posts
-- 2. Trigger a sync to backfill featured images for existing posts
