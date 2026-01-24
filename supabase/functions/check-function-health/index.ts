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
import {
    buildEmailHtml,
    getFromName,
    getFromEmail,
    getSubjectPrefix,
    escapeHtml
} from '../_shared/email-template.ts'
import { EMAIL_BRAND_CONFIG } from '../_shared/email-brand-config.ts'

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
            // Get system brand colors for consistent styling
            const { colors } = EMAIL_BRAND_CONFIG.brands.system

            // Build body content for the shared template
            const bodyHtml = `
                <!-- Unhealthy Functions List -->
                <p style="margin:0 0 16px;color:${colors.text_medium};font-size:15px;">
                    The following functions are unhealthy:
                </p>
                ${unhealthy.map(f => `
                    <div style="background:#fff3cd;padding:10px 14px;border-radius:6px;margin:8px 0;font-family:monospace;font-size:14px;color:#856404;">
                        ${escapeHtml(f)}
                    </div>
                `).join('')}
                ${errors.length > 0 ? `
                    <div style="margin-top:20px;">
                        <p style="margin:0 0 8px;color:${colors.text_dark};font-weight:600;">Errors:</p>
                        ${errors.map(e => `
                            <p style="margin:4px 0;color:#dc3545;font-size:13px;">${escapeHtml(e)}</p>
                        `).join('')}
                    </div>
                ` : ''}
                <!-- How to Fix -->
                <div style="background:${colors.footer_bg};padding:16px;border-radius:8px;margin-top:20px;border-left:4px solid ${colors.accent};">
                    <p style="margin:0 0 8px;color:${colors.text_dark};font-weight:600;">How to fix:</p>
                    <p style="margin:0;color:${colors.text_medium};font-size:14px;line-height:1.8;">
                        1. Check function logs: <code style="background:#f5f5f5;padding:2px 6px;border-radius:4px;">npx supabase functions logs &lt;function-name&gt;</code><br>
                        2. Set missing secrets: <code style="background:#f5f5f5;padding:2px 6px;border-radius:4px;">npx supabase secrets set &lt;SECRET&gt;=&lt;value&gt;</code>
                    </p>
                </div>
            `

            const emailHtml = buildEmailHtml({
                brand: 'system',
                title: 'Edge Function Health Alert',
                subtitle: `${unhealthy.length} function${unhealthy.length > 1 ? 's' : ''} unhealthy`,
                bodyHtml,
                preheaderText: `Health check failed: ${unhealthy.join(', ')}`
            })

            const alertResponse = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${RESEND_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: `${getFromName()} <${getFromEmail('system')}>`,
                    to: NOTIFICATION_EMAIL,
                    subject: `${getSubjectPrefix('system')} Edge Function Health Alert: ${unhealthy.length} unhealthy`,
                    html: emailHtml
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
