-- Update cron schedule to run every 6 hours instead of every 20 minutes
-- This prevents race conditions where multiple invocations bypass the timing check

-- Unschedule existing job
SELECT cron.unschedule('generate-seahawks-post') WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'generate-seahawks-post'
);

-- Schedule: Run every 6 hours (to match minHoursBetweenPosts and prevent race conditions)
-- Times: 2:10am, 8:10am, 2:10pm, 8:10pm UTC
SELECT cron.schedule(
    'generate-seahawks-post',
    '10 2,8,14,20 * * *',
    $$SELECT invoke_seahawks_post_generation()$$
);
