# Quote Rotation System

Automated daily quote rotation using Supabase Edge Functions.

## What It Does

- Checks every hour if 24 hours have passed since last rotation
- Selects new quote using weighted distribution (avoids last 7 quotes)
- Logs all rotations to `quote_rotation_history` table
- Client-side backup ensures rotation happens even if cron fails

## Deployed Components

✅ Edge Function: `rotate-daily-quote`
✅ Database table: `quote_rotation_history`
✅ Hourly cron job: Triggers function at :00 of each hour
✅ Client-side checks: Dashboard and main page

## Test Function

```bash
./supabase/test_function.sh
```

Expected: `"status": "skipped"` (until 24 hours pass) or `"status": "rotated"`

## Monitoring

**View logs:**
Dashboard → Edge Functions → rotate-daily-quote → Logs

**View rotation history:**
```sql
SELECT rotated_at, rotated_by, q.text
FROM quote_rotation_history rh
LEFT JOIN quotes q ON rh.quote_id = q.id
ORDER BY rotated_at DESC LIMIT 10;
```

**Check cron status:**
```sql
SELECT * FROM cron.job WHERE jobname = 'rotate-daily-quote-hourly';
```

## Troubleshooting

**Function not rotating?**
- Run `./supabase/test_function.sh` to test manually
- Check function logs in dashboard
- Verify 24 hours have passed: `SELECT last_updated FROM quote_settings;`

**Redeploy function:**
```bash
supabase functions deploy rotate-daily-quote
```

## Files

- `functions/rotate-daily-quote/index.ts` - Edge Function code
- `deploy.sh` - Deployment script
- `test_function.sh` - Testing script

Note: Database table is in `/setup.sql` (lines 95-129)
