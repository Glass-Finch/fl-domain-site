/**
 * Portfolio Contact Notification
 * Sends email when a contact form is submitted
 * Triggered by database webhook (INSERT)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { escapeHtml } from '../_shared/email-utils.ts'
import { CONFIG_KEYS, PORTFOLIO_NOTIFICATION } from '../_shared/constants.ts'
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
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 16px; background: #f5f5f5; }
    .card { background: white; border-radius: 12px; padding: 20px; margin-bottom: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .header { font-size: 12px; color: #666; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; }
    .row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px solid #eee; }
    .row:last-child { border-bottom: none; }
    .label { color: #666; font-size: 13px; }
    .value { color: #333; font-size: 13px; text-align: right; }
    .message { background: #f8f9fa; padding: 16px; border-radius: 8px; white-space: pre-wrap; font-size: 16px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div style="margin-bottom:12px;">
      <strong style="font-size:18px;color:#1a3a1a;">${escapeHtml(contact.name)}</strong>
    </div>
    <div class="message">${escapeHtml(contact.message)}</div>
  </div>

  <div class="card">
    <div class="header">Contact Info</div>
    <div class="row"><span class="label">Email</span><span class="value">${escapeHtml(replyInfo)}</span></div>
    <div class="row"><span class="label">Time</span><span class="value">${timestamp}</span></div>
  </div>

  <div class="card">
    <div class="header">Technical Info</div>
    <div class="row"><span class="label">IP</span><span class="value">${contact.ip_address || '?'}</span></div>
    <div class="row"><span class="label">Referrer</span><span class="value">${contact.referrer || 'Direct'}</span></div>
  </div>

  <div style="text-align:center;padding:16px;">
    <a href="https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/editor" style="font-size:13px;color:#1a3a1a;">View in Supabase</a>
  </div>
</body>
</html>`.trim()

    // Build subject
    const subject = `${PORTFOLIO_NOTIFICATION.EMOJI} ${contact.name}: "${contact.message.substring(0, 50)}${contact.message.length > 50 ? '...' : ''}"`

    // Send via Resend (use test_email if provided for testing)
    const recipients = payload.test_email ? [payload.test_email] : config.recipients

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
