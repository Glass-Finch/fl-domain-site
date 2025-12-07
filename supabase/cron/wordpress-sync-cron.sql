-- WordPress Sync Cron Job
-- Syncs blog posts from WordPress REST API every 20 minutes
-- Run this SQL in Supabase SQL Editor after ensuring pg_cron and pg_net are enabled

-- Enable extensions if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create wrapper function to invoke the edge function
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
    -- Get service role key from vault
    SELECT decrypted_secret INTO service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_service_role_key';

    IF service_role_key IS NULL THEN
        RAISE WARNING 'No service role key found in vault. Set up: SELECT vault.create_secret(''supabase_service_role_key'', ''your-key'');';
        RETURN;
    END IF;

    -- Create a job record for tracking
    INSERT INTO scraping_jobs (job_type, status)
    VALUES ('wordpress_posts_cron', 'pending')
    RETURNING id INTO new_job_id;

    -- Invoke the edge function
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

-- Unschedule if exists
SELECT cron.unschedule('sync-wordpress-posts')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sync-wordpress-posts');

-- Schedule: Every 20 minutes at :00, :20, :40
SELECT cron.schedule(
    'sync-wordpress-posts',
    '0,20,40 * * * *',
    $$SELECT invoke_wordpress_sync()$$
);

-- Verify the job was created
SELECT * FROM cron.job WHERE jobname = 'sync-wordpress-posts';

-- Manual trigger for testing (run this line by itself)
-- SELECT invoke_wordpress_sync();

-- View recent job runs
-- SELECT * FROM scraping_jobs WHERE job_type = 'wordpress_posts_cron' ORDER BY started_at DESC LIMIT 10;
