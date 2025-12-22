/**
 * Portfolio Contact Notification
 * Sends email when a contact form is submitted
 * Triggered by database webhook (INSERT)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { escapeHtml } from '../_shared/email-utils.ts'
import { CONFIG_KEYS, PORTFOLIO_NOTIFICATION, TEST_EMAIL } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface ContactRecord {
  id: string
  name: string
  email: string | null
  message: string
  created_at: string
  ip_address: string | null
  user_agent: string | null
  referrer: string | null
}

interface ContactPayload {
  type: 'INSERT'
  table: 'portfolio_contacts'
  record: ContactRecord
  test_email?: string  // Override recipient for testing
}

interface PortfolioContactConfig {
  recipients: string[]
  from_name: string
  from_email: string
}

serve(async (req) => {
  // Health check endpoint
  const healthResponse = handleHealthCheck(req, [
    'RESEND_API_KEY',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY'
  ], 'notify-portfolio-contact')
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

    const payload: ContactPayload = await req.json()
    const contact = payload.record

    if (!contact) {
      throw new Error('No contact data in payload')
    }

    // Get config from app_settings
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const { data: configData, error: configError } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', CONFIG_KEYS.PORTFOLIO_CONTACT)
      .single()

    if (configError || !configData) {
      throw new Error('Portfolio contact config not found in app_settings')
    }

    const config: PortfolioContactConfig = configData.setting_value

    if (!config.recipients || config.recipients.length === 0) {
      throw new Error('No recipients configured')
    }

    // Format the email
    const replyInfo = contact.email ? contact.email : 'No email provided'
    const timestamp = new Date(contact.created_at).toLocaleString('en-US', {
      timeZone: 'America/Chicago',
      dateStyle: 'medium',
      timeStyle: 'short'
    })

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f4;">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background-color:#1a3a1a;padding:24px 32px;">
              <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:600;">New Contact Form Submission</h1>
              <p style="margin:8px 0 0;color:#D5C994;font-size:14px;">FrankLisk.com</p>
            </td>
          </tr>

          <!-- Sender Info -->
          <tr>
            <td style="padding:32px 32px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <p style="margin:0 0 4px;color:#666;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">From</p>
                    <p style="margin:0;color:#1a3a1a;font-size:18px;font-weight:600;">${escapeHtml(contact.name)}</p>
                    <p style="margin:4px 0 0;color:#666;font-size:14px;">${escapeHtml(replyInfo)}</p>
                  </td>
                  <td align="right" style="vertical-align:top;">
                    <p style="margin:0;color:#999;font-size:13px;">${timestamp}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Message -->
          <tr>
            <td style="padding:0 32px 32px;">
              <div style="background-color:#f8f9fa;border-radius:6px;padding:20px;border-left:4px solid #b4673c;">
                <p style="margin:0;color:#333;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(contact.message)}</p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8f9fa;padding:20px 32px;border-top:1px solid #eee;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="color:#999;font-size:12px;">
                    IP: ${contact.ip_address || 'Unknown'} · ${contact.referrer ? 'Referrer: ' + escapeHtml(contact.referrer) : 'Direct visit'}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim()

    // Build subject
    const subject = `${PORTFOLIO_NOTIFICATION.EMOJI} ${contact.name}: "${contact.message.substring(0, 50)}${contact.message.length > 50 ? '...' : ''}"`

    // Send via Resend
    // Redirect test emails (from integration tests) to Resend's sink address
    const isTestData = contact.email?.endsWith(TEST_EMAIL.PATTERN) ||
                       contact.user_agent?.includes(TEST_EMAIL.USER_AGENT_PATTERN) || false
    const recipients = isTestData ? [TEST_EMAIL.SINK_ADDRESS] : (payload.test_email ? [payload.test_email] : config.recipients)

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${config.from_name} <${PORTFOLIO_NOTIFICATION.FROM_EMAIL}>`,
        to: recipients,
        subject: subject,
        html: emailHtml,
        reply_to: contact.email || undefined,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Resend API error: ${error}`)
    }

    const result = await response.json()
    console.log('Portfolio contact email sent:', result.id)

    return new Response(JSON.stringify({ success: true, emailId: result.id }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Portfolio contact notification error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
