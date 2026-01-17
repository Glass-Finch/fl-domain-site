/**
 * RSVP Notification
 * Sends email when Frank responds to the Yu-Gi-Oh slumber party invitation
 * Called directly from the RSVP page (not triggered by webhook)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { RSVP_NOTIFICATION, TEST_EMAIL } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface RSVPPayload {
  response: 'yes' | 'need_time'
  preferred_date?: string  // ISO date string, only if response = 'need_time'
  device_fingerprint?: string
  user_agent?: string
}

serve(async (req) => {
  // Health check endpoint
  const healthResponse = handleHealthCheck(req, [
    'RESEND_API_KEY',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY'
  ], 'notify-rsvp')
  if (healthResponse) return healthResponse

  try {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
      })
    }

    if (!RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY not configured')
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Supabase credentials not configured')
    }

    const payload: RSVPPayload = await req.json()

    if (!payload.response || !['yes', 'need_time'].includes(payload.response)) {
      throw new Error('Invalid response type')
    }

    // Store response in database
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Get client IP from request headers
    const clientIP = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
                     req.headers.get('cf-connecting-ip') ||
                     null

    const { error: insertError } = await supabase
      .from('rsvp_responses')
      .insert({
        response: payload.response,
        preferred_date: payload.preferred_date || null,
        device_fingerprint: payload.device_fingerprint || null,
        ip_address: clientIP,
        user_agent: payload.user_agent || null
      })

    if (insertError) {
      console.error('Failed to store RSVP response:', insertError)
      // Continue with email notification even if DB insert fails
    }

    // Build email content
    const timestamp = new Date().toLocaleString('en-US', {
      timeZone: 'America/Chicago',
      dateStyle: 'full',
      timeStyle: 'short'
    })

    const isYes = payload.response === 'yes'

    const subject = isYes
      ? `Frank said YES!`
      : `Frank needs more time - prefers ${payload.preferred_date || 'TBD'}`

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#e8f4f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#e8f4f3;">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:500px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(74,150,144,0.15);">

          <!-- Header -->
          <tr>
            <td style="background:#4a9690;padding:24px 32px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">
                ${isYes ? "He pressed the button!" : "He picked a date!"}
              </h1>
            </td>
          </tr>

          <!-- Response Status -->
          <tr>
            <td style="padding:32px;text-align:center;">
              <p style="margin:0;color:#2d4a48;font-size:18px;line-height:1.6;">
                ${isYes
                  ? "Frank said yes to Vashon Island."
                  : "Frank selected a preferred departure date."}
              </p>
              ${!isYes && payload.preferred_date ? `
                <p style="margin:20px 0 0;color:#4a9690;font-size:16px;font-weight:600;">
                  Preferred date: ${new Date(payload.preferred_date).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric'
                  })}
                </p>
              ` : ''}
            </td>
          </tr>

          <!-- Event Details -->
          <tr>
            <td style="padding:0 32px 32px;">
              <div style="background-color:#b8d9d6;border-radius:8px;padding:20px;">
                <p style="margin:0 0 8px;color:#4a9690;font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">Event Details</p>
                <p style="margin:0;color:#2d4a48;font-size:15px;line-height:1.6;">
                  <strong>Date:</strong> ${RSVP_NOTIFICATION.DISPLAY_DATE}<br>
                  <strong>Location:</strong> ${RSVP_NOTIFICATION.DISPLAY_LOCATION}<br>
                  <strong>RSVP Deadline:</strong> ${RSVP_NOTIFICATION.DISPLAY_DEADLINE}
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f5f5f5;padding:16px 32px;text-align:center;">
              <p style="margin:0;color:#888;font-size:12px;">
                Response received: ${timestamp}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim()

    // Determine recipient (redirect test emails to sink)
    const isTestData = payload.user_agent?.includes(TEST_EMAIL.USER_AGENT_PATTERN) || false
    const recipient = isTestData ? TEST_EMAIL.SINK_ADDRESS : RSVP_NOTIFICATION.RECIPIENT

    // Send via Resend
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${RSVP_NOTIFICATION.FROM_NAME} <${RSVP_NOTIFICATION.FROM_EMAIL}>`,
        to: [recipient],
        subject: subject,
        html: emailHtml,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Resend API error: ${error}`)
    }

    const result = await response.json()
    console.log('RSVP notification email sent:', result.id)

    return new Response(JSON.stringify({
      success: true,
      emailId: result.id,
      response: payload.response
    }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
    })
  } catch (error) {
    console.error('RSVP notification error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
    })
  }
})
