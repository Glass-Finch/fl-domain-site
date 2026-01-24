/**
 * RSVP Notification
 * Sends email when Frank responds to the Yu-Gi-Oh slumber party invitation
 * Called directly from the RSVP page (not triggered by webhook)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { CONFIG_KEYS, TEST_EMAIL, isTestRequest } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'
import {
  buildEmailHtml,
  getFromEmail,
  getFromName,
  getSubjectPrefix,
  formatDateTime
} from '../_shared/email-template.ts'
import { EMAIL_BRAND_CONFIG } from '../_shared/email-brand-config.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface RSVPPayload {
  response: 'yes' | 'need_time'
  preferred_date?: string  // ISO date string, only if response = 'need_time'
  device_fingerprint?: string
  user_agent?: string
}

interface RSVPEmailStrings {
  emailTitleYes: string
  emailTitleNeedTime: string
  emailSubtitle: string
  preheaderYes: string
  preheaderNeedTime: string
  yesHeadline: string
  needTimeHeadline: string
  yesMessage: string
  needTimeMessage: string
  preferredDate: string
  eventDetails: string
  date: string
  location: string
  rsvpDeadline: string
  responseReceived: string
}

interface RSVPConfig {
  eventDate: string           // ISO date, e.g. "2026-02-03"
  deadline: string            // Display string, e.g. "January 22nd"
  display_location: string    // e.g. "Vashon, WA"
  notification_recipient: string  // e.g. "makijurowski@gmail.com"
  emailStrings: RSVPEmailStrings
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

    // Fetch RSVP config from app_settings
    const { data: configData, error: configError } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', CONFIG_KEYS.RSVP)
      .single()

    if (configError || !configData) {
      throw new Error('RSVP config not found in app_settings')
    }

    const rsvpConfig: RSVPConfig = configData.setting_value

    if (!rsvpConfig.notification_recipient) {
      throw new Error('No notification_recipient configured in rsvp_config')
    }

    // Format event date for display (e.g., "February 3rd, 2026")
    const eventDateObj = new Date(rsvpConfig.eventDate + 'T00:00:00Z')
    const displayDate = eventDateObj.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    }).replace(/(\d+)/, (match) => {
      const n = parseInt(match)
      const suffix = n === 1 || n === 21 || n === 31 ? 'st' :
                     n === 2 || n === 22 ? 'nd' :
                     n === 3 || n === 23 ? 'rd' : 'th'
      return n + suffix
    })

    // Build email content using shared template
    const timestamp = formatDateTime(new Date().toISOString())
    const isYes = payload.response === 'yes'

    // Build subject with standardized prefix
    const subject = isYes
      ? `${getSubjectPrefix('rsvp')} Frank's Response: YES!`
      : `${getSubjectPrefix('rsvp')} Frank's Response: Needs Time`

    // Format preferred date if provided
    const preferredDateFormatted = payload.preferred_date
      ? new Date(payload.preferred_date).toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric'
        })
      : null

    // Get brand colors for inline styles
    const { colors } = EMAIL_BRAND_CONFIG.brands.rsvp
    const labels = rsvpConfig.emailStrings

    // Build body content for the shared template
    const bodyHtml = `
      <!-- Response Status -->
      <div style="text-align:center;margin-bottom:24px;">
        <p style="margin:0 0 8px;font-size:32px;">${isYes ? '🎉' : '📅'}</p>
        <p style="margin:0;color:${colors.text_dark};font-size:20px;font-weight:600;">
          ${isYes ? labels.yesHeadline : labels.needTimeHeadline}
        </p>
        <p style="margin:12px 0 0;color:${colors.text_medium};font-size:16px;line-height:1.6;">
          ${isYes ? labels.yesMessage : labels.needTimeMessage}
        </p>
        ${!isYes && preferredDateFormatted ? `
          <p style="margin:16px 0 0;color:${colors.text_dark};font-size:15px;font-weight:600;">
            ${labels.preferredDate}: ${preferredDateFormatted}
          </p>
        ` : ''}
      </div>

      <!-- Event Details -->
      <div style="background-color:${colors.footer_bg};border-radius:8px;padding:20px;border-left:4px solid ${colors.accent};">
        <p style="margin:0 0 12px;color:${colors.text_dark};font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">${labels.eventDetails}</p>
        <p style="margin:0;color:${colors.text_medium};font-size:15px;line-height:1.8;">
          <strong>${labels.date}:</strong> ${displayDate}<br>
          <strong>${labels.location}:</strong> ${rsvpConfig.display_location}<br>
          <strong>${labels.rsvpDeadline}:</strong> ${rsvpConfig.deadline}
        </p>
      </div>

      <!-- Timestamp -->
      <p style="margin:20px 0 0;color:${colors.text_muted};font-size:12px;text-align:center;">
        ${labels.responseReceived}: ${timestamp}
      </p>
    `

    const emailHtml = buildEmailHtml({
      brand: 'rsvp',
      title: isYes ? labels.emailTitleYes : labels.emailTitleNeedTime,
      subtitle: labels.emailSubtitle,
      bodyHtml,
      preheaderText: isYes ? labels.preheaderYes : labels.preheaderNeedTime
    })

    // Determine recipient (redirect test emails to sink)
    const isTestData = isTestRequest(null, payload.user_agent)
    const recipient = isTestData ? TEST_EMAIL.SINK_ADDRESS : rsvpConfig.notification_recipient

    // Send via Resend
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${getFromName()} <${getFromEmail('rsvp')}>`,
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
    const message = error instanceof Error ? error.message : String(error)
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
    })
  }
})
