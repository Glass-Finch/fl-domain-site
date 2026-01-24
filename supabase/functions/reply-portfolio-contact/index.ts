/**
 * Reply to Portfolio Contact
 * Sends a reply email to a contact form submission
 * Called from admin dashboard
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { CONFIG_KEYS, PORTFOLIO_REPLY, TEST_EMAIL } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'
import { buildEmailHtml, escapeHtml } from '../_shared/email-template.ts'
import { EMAIL_BRAND_CONFIG } from '../_shared/email-brand-config.ts'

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

    // Build the email HTML using shared template
    const { colors } = EMAIL_BRAND_CONFIG.brands.franklisk

    const bodyHtml = `
      <!-- Reply Message -->
      <div style="margin-bottom: 24px;">
        <p style="margin: 0; color: ${colors.text_dark}; font-size: 16px; line-height: 1.6; white-space: pre-wrap;">${escapeHtml(message)}</p>
      </div>

      <!-- Original Message Quote -->
      <div style="background: ${colors.footer_bg}; padding: 16px; border-radius: 6px; border-left: 4px solid ${colors.border};">
        <p style="margin: 0 0 8px; color: ${colors.text_muted}; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Your original message:</p>
        <p style="margin: 0; color: ${colors.text_muted}; font-size: 14px; line-height: 1.5; white-space: pre-wrap;">${escapeHtml(contact.message)}</p>
      </div>
    `

    const emailHtml = buildEmailHtml({
      brand: 'franklisk',
      title: PORTFOLIO_REPLY.SUBJECT_PREFIX,
      subtitle: 'FrankLisk.com',
      bodyHtml,
      footerText: `Reply to your message from ${new Date(contact.created_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}.`
    })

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
