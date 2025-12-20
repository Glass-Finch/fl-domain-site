/**
 * Check Function Health Edge Function
 *
 * Runs hourly via pg_cron to verify all edge functions are healthy.
 * Sends alert email via Resend if any function is unhealthy.
 *
 * Required secrets:
 *   - SUPABASE_URL
 *   - SUPABASE_ANON_KEY (for functions that require JWT)
 *   - RESEND_API_KEY (for sending alert emails)
 *   - NOTIFICATION_EMAIL (where to send alerts)
 *
 * Usage:
 *   Manual: curl $SUPABASE_URL/functions/v1/check-function-health
 *   Cron: Scheduled via pg_cron migration
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'
import { NOTIFICATION_DEFAULTS } from '../_shared/constants.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const NOTIFICATION_EMAIL = Deno.env.get('NOTIFICATION_EMAIL')

interface FunctionConfig {
    name: string
    requiresAuth: boolean
}

// Functions to check with their auth requirements
const FUNCTIONS_TO_CHECK: FunctionConfig[] = [
    { name: 'newsletter-webhook', requiresAuth: false },
    { name: 'notify-comment', requiresAuth: false },
    { name: 'send-newsletter', requiresAuth: true },
    { name: 'process-notification-batches', requiresAuth: true }
]

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    const unhealthy: string[] = []
    const errors: string[] = []

    for (const func of FUNCTIONS_TO_CHECK) {
        try {
            const headers: Record<string, string> = {}
            if (func.requiresAuth && SUPABASE_ANON_KEY) {
                headers['Authorization'] = `Bearer ${SUPABASE_ANON_KEY}`
            }

            const response = await fetch(`${SUPABASE_URL}/functions/v1/${func.name}/health`, {
                headers
            })

            if (!response.ok) {
                unhealthy.push(`${func.name} (HTTP ${response.status})`)
                console.error(`UNHEALTHY: ${func.name} - HTTP ${response.status}`)
                continue
            }

            const body = await response.json()
            if (!body.healthy) {
                unhealthy.push(func.name)
                console.error(`UNHEALTHY: ${func.name} - missing secrets (check function logs)`)
            } else {
                console.log(`HEALTHY: ${func.name}`)
            }
        } catch (error) {
            const errMsg = error instanceof Error ? error.message : String(error)
            unhealthy.push(`${func.name} (unreachable)`)
            errors.push(`${func.name}: ${errMsg}`)
            console.error(`ERROR checking ${func.name}:`, errMsg)
        }
    }

    // Send alert email if any functions are unhealthy
    if (unhealthy.length > 0 && RESEND_API_KEY && NOTIFICATION_EMAIL) {
        try {
            const alertResponse = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${RESEND_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: `${NOTIFICATION_DEFAULTS.FROM_NAME} <${NOTIFICATION_DEFAULTS.FROM_EMAIL}>`,
                    to: NOTIFICATION_EMAIL,
                    subject: `⚠️ Edge Function Health Alert: ${unhealthy.length} unhealthy`,
                    html: `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 16px; background: #f5f5f5; }
    .card { background: white; border-radius: 12px; padding: 20px; margin-bottom: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .header { color: #dc3545; font-size: 20px; margin-bottom: 16px; }
    .function { background: #fff3cd; padding: 8px 12px; border-radius: 6px; margin: 8px 0; font-family: monospace; }
    .error { color: #dc3545; font-size: 13px; margin-top: 4px; }
    .help { background: #e8f5e9; padding: 12px; border-radius: 8px; margin-top: 16px; }
    code { background: #f5f5f5; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">⚠️ Edge Function Health Check Failed</div>
    <p>The following functions are unhealthy:</p>
    ${unhealthy.map(f => `<div class="function">${f}</div>`).join('')}
    ${errors.length > 0 ? `
    <div style="margin-top: 16px;">
      <strong>Errors:</strong>
      ${errors.map(e => `<div class="error">${e}</div>`).join('')}
    </div>
    ` : ''}
    <div class="help">
      <strong>How to fix:</strong><br>
      1. Check function logs: <code>npx supabase functions logs &lt;function-name&gt;</code><br>
      2. Set missing secrets: <code>npx supabase secrets set &lt;SECRET&gt;=&lt;value&gt;</code>
    </div>
  </div>
  <p style="text-align: center; color: #666; font-size: 12px;">
    This is an automated health check alert.
  </p>
</body>
</html>`.trim()
                })
            })

            if (alertResponse.ok) {
                const result = await alertResponse.json()
                console.log(`Alert email sent: ${result.id}`)
            } else {
                const errorText = await alertResponse.text()
                console.error('Failed to send alert email:', errorText)
            }
        } catch (emailError) {
            console.error('Error sending alert email:', emailError)
        }
    } else if (unhealthy.length > 0) {
        console.warn('Unhealthy functions detected but cannot send alert (RESEND_API_KEY or NOTIFICATION_EMAIL not configured)')
    }

    return new Response(JSON.stringify({
        checked: FUNCTIONS_TO_CHECK.length,
        healthy: FUNCTIONS_TO_CHECK.length - unhealthy.length,
        unhealthy: unhealthy.length > 0 ? unhealthy : undefined,
        errors: errors.length > 0 ? errors : undefined
    }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
})
