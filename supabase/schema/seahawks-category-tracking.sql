-- Seahawks Category Tracking
-- View + function to track category distribution and pick next category
-- Run this SQL in Supabase SQL Editor: https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/sql/new

-- View: Shows actual vs target category distribution
-- Uses existing seahawks_posts.generation_metadata data (no new tables needed)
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

-- Function: Pick next category based on deficit
-- Picks the most underrepresented category (highest deficit)
-- Excludes the last category used to prevent repeats
CREATE OR REPLACE FUNCTION pick_next_category(last_cat TEXT DEFAULT NULL)
RETURNS TEXT AS $$
  SELECT category
  FROM seahawks_category_distribution
  WHERE (last_cat IS NULL OR category != last_cat)
  ORDER BY deficit DESC, RANDOM()
  LIMIT 1;
$$ LANGUAGE SQL;

-- Verify the view works
SELECT * FROM seahawks_category_distribution;

-- Test the function
SELECT pick_next_category(NULL) as next_category;
SELECT pick_next_category('seahawks_news') as next_category_avoiding_seahawks;
