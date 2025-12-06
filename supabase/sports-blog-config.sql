-- Sports Blog Configuration
-- Stores all sports blog settings in the existing app_settings table
-- Run this SQL in Supabase SQL Editor: https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/sql/new

INSERT INTO app_settings (setting_key, setting_value) VALUES
('sports_blog_config', '{
  "seahawks": {
    "site": {
      "name": "Fuck The Seahawks",
      "url": "https://fucktheseahawks.com",
      "tagline": "A sharp, stat-driven blog for everyone who loves beating Seattle."
    },
    "persona": {
      "name": "The 12th Man Hater",
      "bio": "Die-hard NFC West fan. Fantasy football degenerate. Professional Seahawks antagonist since 2013.",
      "voiceInstructions": "Write as a passionate, knowledgeable football fan who genuinely despises the Seattle Seahawks.\n\nKey traits:\n- Deep knowledge of NFL stats, history, and strategy\n- Particular hatred for the \"12th Man\" culture and noise complaints\n- Enjoys when Seattle loses, especially divisional games\n- References fantasy football and betting angles naturally\n- Uses casual, conversational language with occasional profanity\n- Can be sarcastic and biting, but backs up hot takes with stats\n- Never neutral - always has a strong opinion\n- Occasionally references being a 49ers/Cardinals/Rams fan (pick one contextually)",
      "tone": "humorous, sharp, opinionated"
    },
    "generation": {
      "model": "claude-sonnet-4-20250514",
      "maxTokens": 3000,
      "temperature": 0.8,
      "minHoursBetweenPosts": 6,
      "tavilyMaxResults": 5
    },
    "display": {
      "postsPerPage": 10,
      "featuredPostCount": 1
    }
  }
}'::jsonb)
ON CONFLICT (setting_key) DO UPDATE SET
  setting_value = EXCLUDED.setting_value,
  updated_at = NOW();

-- Verify the config was inserted
SELECT
  setting_key,
  setting_value->'seahawks'->'site'->>'name' as site_name,
  setting_value->'seahawks'->'persona'->>'name' as persona_name,
  updated_at
FROM app_settings
WHERE setting_key = 'sports_blog_config';
