/**
 * Seahawks Comment Notification
 * Sends email when a comment is created or edited
 * Triggered by database webhook (INSERT or UPDATE)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { escapeHtml } from '../_shared/email-utils.ts'
import { COMMENT_NOTIFICATION, TEST_EMAIL } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const NOTIFICATION_EMAIL = Deno.env.get('NOTIFICATION_EMAIL')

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

    // Format the email (mobile-friendly HTML)
    const source = comment.is_frank ? COMMENT_NOTIFICATION.SOURCE_MAKI : COMMENT_NOTIFICATION.SOURCE_MAQQI
    const ephemeralBadge = comment.self_destruct ? `<span style="background:#ff6b6b;color:white;padding:2px 8px;border-radius:4px;font-size:12px;">${COMMENT_NOTIFICATION.SELF_DESTRUCT_BADGE}</span>` : ''
    const replyInfo = comment.email ? comment.email : 'No email'

    // Location string
    const location = [comment.city, comment.region, comment.country].filter(Boolean).join(', ') || 'Unknown'

    // Build the message section differently for edits (escape all user input)
    let messageHtml: string
    if (isUpdate && oldComment) {
      messageHtml = `
        <div style="background:#fff3cd;padding:12px;border-radius:8px;margin-bottom:16px;">
          <strong>Edited Message:</strong>
          <p style="margin:8px 0 0 0;white-space:pre-wrap;">${escapeHtml(comment.message)}</p>
        </div>
        <div style="background:#f8f9fa;padding:12px;border-radius:8px;opacity:0.8;">
          <strong>Original:</strong>
          <p style="margin:8px 0 0 0;white-space:pre-wrap;text-decoration:line-through;">${escapeHtml(comment.original_message || oldComment.message)}</p>
        </div>`
    } else {
      messageHtml = `
        <div style="background:#f8f9fa;padding:12px;border-radius:8px;">
          <p style="margin:0;white-space:pre-wrap;font-size:16px;">${escapeHtml(comment.message)}</p>
        </div>`
    }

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
    a { color: #4CAF50; }
  </style>
</head>
<body>
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <strong style="font-size:18px;">${escapeHtml(comment.name)}</strong>
      ${ephemeralBadge}
    </div>
    ${messageHtml}
  </div>

  <div class="card">
    <div class="header">Sender</div>
    <div class="row"><span class="label">Email</span><span class="value">${escapeHtml(replyInfo)}</span></div>
    <div class="row"><span class="label">Source</span><span class="value">${source}</span></div>
  </div>

  <div class="card">
    <div class="header">Device & Location</div>
    <div class="row"><span class="label">IP</span><span class="value">${comment.ip_address || '?'}</span></div>
    <div class="row"><span class="label">Location</span><span class="value">${escapeHtml(location)}</span></div>
    <div class="row"><span class="label">Device</span><span class="value">${comment.device_type || '?'}</span></div>
    <div class="row"><span class="label">Screen</span><span class="value">${comment.screen_resolution || '?'}</span></div>
    <div class="row"><span class="label">Browser</span><span class="value">${comment.browser || '?'}</span></div>
    <div class="row"><span class="label">OS</span><span class="value">${comment.os || '?'}</span></div>
  </div>

  <div class="card">
    <div class="header">Time</div>
    <div class="row"><span class="label">Local</span><span class="value">${comment.local_time || '?'}</span></div>
    <div class="row"><span class="label">Timezone</span><span class="value">${comment.timezone || '?'}</span></div>
    ${isUpdate ? `<div class="row"><span class="label">Edited</span><span class="value">${comment.edited_at || '?'}</span></div>` : ''}
  </div>

  <div style="text-align:center;padding:16px;">
    <a href="https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/editor" style="font-size:13px;">View in Supabase</a>
  </div>
</body>
</html>`.trim()

    // Subject line differs for edits
    const subjectPrefix = isUpdate
      ? COMMENT_NOTIFICATION.EMOJI_EDIT
      : (comment.is_frank ? COMMENT_NOTIFICATION.EMOJI_MAKI : COMMENT_NOTIFICATION.EMOJI_MAQQI)
    const subjectAction = isUpdate ? 'edited' : 'new'

    // Send via Resend
    // Redirect test emails (from integration tests) to Resend's sink address
    const isTestData = comment.email?.endsWith(TEST_EMAIL.PATTERN) || false
    const recipient = isTestData ? TEST_EMAIL.SINK_ADDRESS : (payload.test_email || NOTIFICATION_EMAIL)
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${COMMENT_NOTIFICATION.FROM_NAME} <${COMMENT_NOTIFICATION.FROM_EMAIL}>`,
        to: recipient,
        subject: `${subjectPrefix} ${comment.name} (${subjectAction}): "${comment.message.substring(0, 50)}${comment.message.length > 50 ? '...' : ''}"`,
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
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
