-- Seahawks Blog Cron Job Setup
-- Run this SQL AFTER deploying the edge function and setting API keys
-- Supabase SQL Editor: https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/sql/new

-- Enable pg_cron extension (if not already enabled)
-- Go to Database → Extensions → Search "pg_cron" → Enable
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Enable pg_net extension for HTTP requests
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create a function to invoke the edge function with randomized timing
-- The cron runs every 6 hours, but the function itself checks if enough time has passed
CREATE OR REPLACE FUNCTION invoke_seahawks_post_generation()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    project_url TEXT := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
    service_role_key TEXT;
    random_delay INTEGER;
BEGIN
    -- Get the service role key from vault (more secure than hardcoding)
    -- You'll need to store this in vault first:
    -- SELECT vault.create_secret('supabase_service_role_key', 'your-key-here');
    SELECT decrypted_secret INTO service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_service_role_key';

    -- If no vault secret, try environment (less secure but simpler for dev)
    IF service_role_key IS NULL THEN
        service_role_key := current_setting('app.settings.service_role_key', true);
    END IF;

    IF service_role_key IS NULL THEN
        RAISE WARNING 'No service role key found. Set up vault secret or app.settings.';
        RETURN;
    END IF;

    -- Add random delay (0-60 minutes) to make timing less predictable
    random_delay := floor(random() * 60);

    -- Schedule the actual HTTP call with delay using pg_sleep
    -- Note: This is a simplified approach. For true random delays,
    -- you'd want multiple cron entries at different times.
    PERFORM pg_sleep(random_delay * 60);

    -- Invoke the edge function
    PERFORM net.http_post(
        url := project_url || '/functions/v1/generate-seahawks-post',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || service_role_key
        ),
        body := '{}'::jsonb
    );

    RAISE NOTICE 'Seahawks post generation triggered after % minute delay', random_delay;
END;
$$;

-- Schedule the cron job to run every 6 hours
-- The edge function itself has timing logic to skip if posted too recently
-- Unschedule first if it exists
SELECT cron.unschedule('generate-seahawks-post') WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'generate-seahawks-post'
);

-- Schedule: Run every 6 hours (to match minHoursBetweenPosts and prevent race conditions)
-- Times: 2am, 8am, 2pm, 8pm PST (offset by 10 minutes from hour)
-- The edge function has timing logic as backup, but this prevents race conditions
SELECT cron.schedule(
    'generate-seahawks-post',
    '10 2,8,14,20 * * *',
    $$SELECT invoke_seahawks_post_generation()$$
);

-- Verify the job was created
SELECT * FROM cron.job WHERE jobname = 'generate-seahawks-post';

-- View recent job runs (after the job has run at least once)
-- SELECT * FROM cron.job_run_details WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'generate-seahawks-post') ORDER BY start_time DESC LIMIT 10;

/*
ALTERNATIVE: Simple HTTP cron without the wrapper function
This is simpler but requires the service key to be in the SQL:

SELECT cron.schedule(
    'generate-seahawks-post-simple',
    '0 */6 * * *',
    $$
    SELECT net.http_post(
        url := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/generate-seahawks-post',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb,
        body := '{}'::jsonb
    );
    $$
);
*/

-- Manual trigger for testing (run this line by itself to generate a post now)
-- SELECT invoke_seahawks_post_generation();
