/**
 * Reply to Portfolio Contact
 * Sends a reply email to a contact form submission
 * Called from admin dashboard
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { escapeHtml } from '../_shared/email-utils.ts'
import { CONFIG_KEYS, PORTFOLIO_REPLY, TEST_EMAIL } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface ReplyPayload {
  contactId: string
  fromEmail: string
  fromName?: string
  message: string
}

interface ContactRecord {
  id: string
  name: string
  email: string | null
  message: string
  created_at: string
}

interface PortfolioContactConfig {
  from_name: string
  from_email: string
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

serve(async (req) => {
  // Health check endpoint
  const healthResponse = handleHealthCheck(req, [
    'RESEND_API_KEY',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY'
  ], 'reply-portfolio-contact')
  if (healthResponse) return healthResponse

  try {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders })
    }

    if (!RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY not configured')
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Supabase credentials not configured')
    }

    const payload: ReplyPayload = await req.json()
    const { contactId, fromEmail, fromName, message } = payload

    if (!contactId || !message) {
      throw new Error('contactId and message are required')
    }

    // Get the contact record
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const { data: contact, error: contactError } = await supabase
      .from('portfolio_contacts')
      .select('id, name, email, message, created_at')
      .eq('id', contactId)
      .single()

    if (contactError || !contact) {
      throw new Error('Contact not found')
    }

    if (!contact.email) {
      throw new Error('Contact has no email address')
    }

    // Get config for default from name if not provided
    const { data: configData } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', CONFIG_KEYS.PORTFOLIO_CONTACT)
      .single()

    const config: PortfolioContactConfig | null = configData?.setting_value || null
    const senderName = fromName || config?.from_name || PORTFOLIO_REPLY.DEFAULT_FROM_NAME
    const senderEmail = fromEmail || config?.from_email || PORTFOLIO_REPLY.DEFAULT_FROM_EMAIL

    // Build the email HTML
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
              <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:600;">${PORTFOLIO_REPLY.SUBJECT_PREFIX}</h1>
              <p style="margin:8px 0 0;color:#D5C994;font-size:14px;">FrankLisk.com</p>
            </td>
          </tr>

          <!-- Reply Message -->
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 24px;color:#1a3a1a;font-size:16px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(message)}</p>
            </td>
          </tr>

          <!-- Original Message -->
          <tr>
            <td style="padding:0 32px 32px;">
              <div style="background-color:#f8f9fa;border-radius:6px;padding:16px;border-left:4px solid #ccc;">
                <p style="margin:0 0 8px;color:#666;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Your original message:</p>
                <p style="margin:0;color:#666;font-size:14px;line-height:1.5;white-space:pre-wrap;">${escapeHtml(contact.message)}</p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8f9fa;padding:20px 32px;border-top:1px solid #eee;">
              <p style="margin:0;color:#999;font-size:12px;">
                This is a reply to your message sent on ${new Date(contact.created_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}.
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
    const isTestData = contact.email?.endsWith(TEST_EMAIL.PATTERN) || false
    const recipient = isTestData ? TEST_EMAIL.SINK_ADDRESS : contact.email

    // Send via Resend
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${senderName} <${senderEmail}>`,
        to: [recipient],
        subject: PORTFOLIO_REPLY.SUBJECT_PREFIX,
        html: emailHtml,
        reply_to: senderEmail,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Resend API error: ${error}`)
    }

    const result = await response.json()
    console.log('Portfolio reply sent:', result.id, 'to:', recipient)

    // Mark contact as read after replying
    await supabase
      .from('portfolio_contacts')
      .update({ is_read: true })
      .eq('id', contactId)

    return new Response(JSON.stringify({ success: true, emailId: result.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Portfolio reply error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
