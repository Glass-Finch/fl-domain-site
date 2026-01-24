/**
 * Portfolio Contact Notification
 * Sends email when a contact form is submitted
 * Triggered by database webhook (INSERT)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { CONFIG_KEYS, TEST_EMAIL, EMAIL_LABELS, PORTFOLIO_NOTIFICATION, isTestRequest } from '../_shared/constants.ts'
import { EMAIL_BRAND_CONFIG } from '../_shared/email-brand-config.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'
import {
  buildEmailHtml,
  getFromEmail,
  getFromName,
  getSubjectPrefix,
  escapeHtml,
  formatDateTime
} from '../_shared/email-template.ts'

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

    // Get brand colors for inline styles
    const { colors } = EMAIL_BRAND_CONFIG.brands.franklisk

    // Format the email using shared template
    const replyInfo = contact.email ? contact.email : EMAIL_LABELS.NO_EMAIL_PROVIDED
    const timestamp = formatDateTime(contact.created_at)

    // Build body content for the shared template
    const bodyHtml = `
      <!-- Sender Info -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
        <tr>
          <td>
            <p style="margin:0 0 4px;color:${colors.text_muted};font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">${EMAIL_LABELS.FROM}</p>
            <p style="margin:0;color:${colors.text_dark};font-size:18px;font-weight:600;">${escapeHtml(contact.name)}</p>
            <p style="margin:4px 0 0;color:${colors.text_muted};font-size:14px;">${escapeHtml(replyInfo)}</p>
          </td>
          <td align="right" style="vertical-align:top;">
            <p style="margin:0;color:${colors.text_muted};font-size:13px;">${timestamp}</p>
          </td>
        </tr>
      </table>

      <!-- Message -->
      <div style="background-color:${colors.footer_bg};border-radius:6px;padding:20px;border-left:4px solid ${colors.accent};margin-bottom:20px;">
        <p style="margin:0;color:${colors.text_medium};font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(contact.message)}</p>
      </div>

      <!-- Metadata -->
      <p style="margin:0;color:${colors.text_muted};font-size:12px;">
        ${EMAIL_LABELS.IP}: ${contact.ip_address || EMAIL_LABELS.UNKNOWN} · ${contact.referrer ? EMAIL_LABELS.REFERRER + ': ' + escapeHtml(contact.referrer) : EMAIL_LABELS.DIRECT_VISIT}
      </p>
    `

    const emailHtml = buildEmailHtml({
      brand: 'franklisk',
      title: PORTFOLIO_NOTIFICATION.TITLE,
      subtitle: PORTFOLIO_NOTIFICATION.SUBTITLE,
      bodyHtml,
      preheaderText: `New message from ${contact.name}`
    })

    // Build subject with standardized prefix
    const subject = `${getSubjectPrefix('franklisk')} New Contact from ${contact.name}`

    // Send via Resend
    // Redirect test emails (from integration tests) to Resend's sink address
    const isTestData = isTestRequest(contact.email, contact.user_agent)
    const recipients = isTestData ? [TEST_EMAIL.SINK_ADDRESS] : (payload.test_email ? [payload.test_email] : config.recipients)

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${getFromName()} <${getFromEmail('franklisk')}>`,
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
    const message = error instanceof Error ? error.message : String(error)
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
