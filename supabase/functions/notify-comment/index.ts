/**
 * Seahawks Comment Notification
 * Sends email when a comment is created or edited
 * Triggered by database webhook (INSERT or UPDATE)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { COMMENT_NOTIFICATION, TEST_EMAIL, EMAIL_LABELS, isTestRequest } from '../_shared/constants.ts'
import { EMAIL_BRAND_CONFIG } from '../_shared/email-brand-config.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'
import {
  buildEmailHtml,
  getFromEmail,
  getFromName,
  getSubjectPrefix,
  escapeHtml
} from '../_shared/email-template.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const NOTIFICATION_EMAIL = Deno.env.get('NOTIFICATION_EMAIL')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''

// Derive Supabase project ID from URL for dashboard link
const SUPABASE_PROJECT_ID = SUPABASE_URL.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] || ''
const SUPABASE_DASHBOARD_LINK = SUPABASE_PROJECT_ID
  ? `https://supabase.com/dashboard/project/${SUPABASE_PROJECT_ID}/editor`
  : ''

interface CommentRecord {
  id: string
  name: string
  email: string | null
  message: string
  is_frank: boolean
  self_destruct: boolean
  created_at: string
  local_time: string | null
  timezone: string | null
  user_agent: string | null
  browser: string | null
  os: string | null
  device_type: string | null
  screen_resolution: string | null
  language: string | null
  ip_address: string | null
  country: string | null
  region: string | null
  city: string | null
  referrer: string | null
  page_url: string | null
  original_message: string | null
  edited_at: string | null
  is_deleted: boolean | null
}

interface CommentPayload {
  type: 'INSERT' | 'UPDATE'
  table: 'seahawks_comments'
  record: CommentRecord
  old_record?: CommentRecord
  test_email?: string  // Override recipient for testing (emails go to black hole)
}

serve(async (req) => {
  // Health check endpoint (before CORS, before anything)
  const healthResponse = handleHealthCheck(req, [
    'RESEND_API_KEY',
    'NOTIFICATION_EMAIL'
  ], 'notify-comment')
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

    if (!NOTIFICATION_EMAIL) {
      throw new Error('NOTIFICATION_EMAIL not configured')
    }

    const payload: CommentPayload = await req.json()
    const comment = payload.record
    const oldComment = payload.old_record
    const isUpdate = payload.type === 'UPDATE'

    if (!comment) {
      throw new Error('No comment data in payload')
    }

    // Skip notification for soft deletes
    if (isUpdate && comment.is_deleted) {
      return new Response(JSON.stringify({ success: true, skipped: COMMENT_NOTIFICATION.SKIP_SOFT_DELETE }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Skip if message hasn't changed (could be other field updates)
    if (isUpdate && oldComment && comment.message === oldComment.message) {
      return new Response(JSON.stringify({ success: true, skipped: COMMENT_NOTIFICATION.SKIP_NO_MESSAGE_CHANGE }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Get brand colors for inline styles
    const { colors } = EMAIL_BRAND_CONFIG.brands.seahawks

    // Format the email using shared template
    const source = comment.is_frank ? COMMENT_NOTIFICATION.SOURCE_MAKI : COMMENT_NOTIFICATION.SOURCE_MAQQI
    const ephemeralBadge = comment.self_destruct
      ? `<span style="background:${colors.accent};color:${colors.banner_bg};padding:2px 8px;border-radius:4px;font-size:12px;margin-left:8px;">${COMMENT_NOTIFICATION.SELF_DESTRUCT_BADGE}</span>`
      : ''
    const replyInfo = comment.email ? comment.email : EMAIL_LABELS.NO_EMAIL

    // Location string
    const location = [comment.city, comment.region, comment.country].filter(Boolean).join(', ') || EMAIL_LABELS.UNKNOWN

    // Build the message section differently for edits (escape all user input)
    let messageHtml: string
    if (isUpdate && oldComment) {
      messageHtml = `
        <div style="background:${colors.border};padding:12px;border-radius:8px;margin-bottom:12px;border-left:4px solid ${colors.accent};">
          <p style="margin:0 0 4px;color:${colors.accent};font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">${EMAIL_LABELS.EDITED_MESSAGE}</p>
          <p style="margin:0;color:${colors.text_medium};white-space:pre-wrap;font-size:15px;line-height:1.5;">${escapeHtml(comment.message)}</p>
        </div>
        <div style="background:${colors.card_bg};padding:12px;border-radius:8px;opacity:0.7;">
          <p style="margin:0 0 4px;color:${colors.text_muted};font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">${EMAIL_LABELS.ORIGINAL}</p>
          <p style="margin:0;color:${colors.text_muted};white-space:pre-wrap;text-decoration:line-through;font-size:14px;">${escapeHtml(comment.original_message || oldComment.message)}</p>
        </div>`
    } else {
      messageHtml = `
        <div style="background:${colors.border};padding:16px;border-radius:8px;border-left:4px solid ${colors.accent};">
          <p style="margin:0;color:${colors.text_medium};white-space:pre-wrap;font-size:16px;line-height:1.6;">${escapeHtml(comment.message)}</p>
        </div>`
    }

    // Row helper for info cards
    const row = (label: string, value: string) =>
      `<tr><td style="color:${colors.text_muted};font-size:13px;padding:4px 0;">${label}</td><td style="color:${colors.text_medium};font-size:13px;padding:4px 0;text-align:right;">${escapeHtml(value)}</td></tr>`

    // Build body content for the shared template
    const bodyHtml = `
      <!-- Commenter Name & Badge -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <span style="font-size:20px;font-weight:600;color:${colors.text_dark};">${escapeHtml(comment.name)}</span>
        ${ephemeralBadge}
      </div>

      <!-- Message -->
      ${messageHtml}

      <!-- Sender Info -->
      <div style="background:${colors.card_bg};border-radius:8px;padding:16px;margin-top:16px;">
        <p style="margin:0 0 12px;color:${colors.accent};font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">${EMAIL_LABELS.SENDER}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          ${row(EMAIL_LABELS.EMAIL, replyInfo)}
          ${row('Source', source)}
        </table>
      </div>

      <!-- Device & Location -->
      <div style="background:${colors.card_bg};border-radius:8px;padding:16px;margin-top:12px;">
        <p style="margin:0 0 12px;color:${colors.accent};font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">${EMAIL_LABELS.DEVICE_LOCATION}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          ${row(EMAIL_LABELS.IP, comment.ip_address || '?')}
          ${row(EMAIL_LABELS.LOCATION, location)}
          ${row(EMAIL_LABELS.DEVICE, comment.device_type || '?')}
          ${row(EMAIL_LABELS.SCREEN, comment.screen_resolution || '?')}
          ${row(EMAIL_LABELS.BROWSER, comment.browser || '?')}
          ${row(EMAIL_LABELS.OS, comment.os || '?')}
        </table>
      </div>

      <!-- Time -->
      <div style="background:${colors.card_bg};border-radius:8px;padding:16px;margin-top:12px;">
        <p style="margin:0 0 12px;color:${colors.accent};font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">${EMAIL_LABELS.TIME}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          ${row(EMAIL_LABELS.LOCAL, comment.local_time || '?')}
          ${row(EMAIL_LABELS.TIMEZONE, comment.timezone || '?')}
          ${isUpdate ? row(EMAIL_LABELS.EDITED, comment.edited_at || '?') : ''}
        </table>
      </div>

      <!-- Link to Supabase -->
      ${SUPABASE_DASHBOARD_LINK ? `
      <p style="margin:20px 0 0;text-align:center;">
        <a href="${SUPABASE_DASHBOARD_LINK}" style="color:${colors.accent};font-size:13px;">${COMMENT_NOTIFICATION.VIEW_IN_SUPABASE}</a>
      </p>
      ` : ''}
    `

    const emailHtml = buildEmailHtml({
      brand: 'seahawks',
      title: isUpdate ? COMMENT_NOTIFICATION.TITLE_EDITED : COMMENT_NOTIFICATION.TITLE_NEW,
      subtitle: COMMENT_NOTIFICATION.SUBTITLE,
      bodyHtml,
      preheaderText: `${isUpdate ? 'Edited' : 'New'} comment from ${comment.name}`
    })

    // Build subject with standardized prefix
    const subject = isUpdate
      ? `${getSubjectPrefix('seahawks')} Comment Edited by ${comment.name}`
      : `${getSubjectPrefix('seahawks')} New Comment from ${comment.name}`

    // Send via Resend
    // Redirect test emails (from integration tests) to Resend's sink address
    const isTestData = isTestRequest(comment.email, comment.user_agent)
    const recipient = isTestData ? TEST_EMAIL.SINK_ADDRESS : (payload.test_email || NOTIFICATION_EMAIL)
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${getFromName()} <${getFromEmail('seahawks')}>`,
        to: recipient,
        subject,
        html: emailHtml,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Resend API error: ${error}`)
    }

    const result = await response.json()
    console.log('Email sent:', result.id)

    return new Response(JSON.stringify({ success: true, emailId: result.id }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Notification error:', error)
    const message = error instanceof Error ? error.message : String(error)
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
