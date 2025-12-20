-- Add hourly health check cron job
-- Runs at minute 30 of every hour to check all edge functions are healthy
-- Sends alert email if any function is unhealthy
--
-- Prerequisites:
--   - pg_cron and pg_net extensions enabled (already done)
--   - SUPABASE_ANON_KEY and RESEND_API_KEY set in secrets
--   - NOTIFICATION_EMAIL set in secrets

-- Schedule the health check job
SELECT cron.schedule(
    'check-function-health',
    '30 * * * *',  -- Every hour at :30
    $$
    SELECT net.http_post(
        url := 'https://qgyxffmvtnjgwdnrpvaz.supabase.co/functions/v1/check-function-health',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.anon_key', true)
        )
    );
    $$
);

-- Note: check-function-health job scheduled hourly at :30
