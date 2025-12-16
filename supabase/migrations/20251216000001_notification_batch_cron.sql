-- Notification Batch Processor Cron Job
-- Issue #123: Batch notification emails to prevent spam

-- Enable extensions if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create wrapper function to invoke the edge function
CREATE OR REPLACE FUNCTION invoke_notification_batch_processor()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    project_url TEXT := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co';
    service_role_key TEXT;
BEGIN
    -- Get service role key from vault
    SELECT decrypted_secret INTO service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_service_role_key';

    IF service_role_key IS NULL THEN
        RAISE WARNING 'No service role key found in vault.';
        RETURN;
    END IF;

    -- Invoke the edge function
    PERFORM net.http_post(
        url := project_url || '/functions/v1/process-notification-batches',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || service_role_key
        ),
        body := '{}'::jsonb
    );

    RAISE NOTICE 'Notification batch processor triggered';
END;
$$;

-- Unschedule if exists (safe to run multiple times)
DO $$
BEGIN
    PERFORM cron.unschedule('process-notification-batches')
    FROM cron.job WHERE jobname = 'process-notification-batches';
EXCEPTION
    WHEN undefined_table THEN NULL;
END;
$$;

-- Schedule: Every hour (at minute 0)
SELECT cron.schedule(
    'process-notification-batches',
    '0 * * * *',
    $$SELECT invoke_notification_batch_processor()$$
);
