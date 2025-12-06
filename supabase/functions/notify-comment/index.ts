/**
 * Seahawks Comment Notification
 * Sends email when a comment is created or edited
 * Triggered by database webhook (INSERT or UPDATE)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const NOTIFICATION_EMAIL = Deno.env.get('NOTIFICATION_EMAIL') || 'makijurowski@gmail.com'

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
}

serve(async (req) => {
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

    const payload: CommentPayload = await req.json()
    const comment = payload.record
    const oldComment = payload.old_record
    const isUpdate = payload.type === 'UPDATE'

    if (!comment) {
      throw new Error('No comment data in payload')
    }

    // Skip notification for soft deletes
    if (isUpdate && comment.is_deleted) {
      return new Response(JSON.stringify({ success: true, skipped: 'soft_delete' }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Skip if message hasn't changed (could be other field updates)
    if (isUpdate && oldComment && comment.message === oldComment.message) {
      return new Response(JSON.stringify({ success: true, skipped: 'no_message_change' }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Format the email
    const source = comment.is_frank ? '💬 Frank Mode (Private Chat)' : '📧 Public Contact Form'
    const ephemeralNote = comment.self_destruct ? '⏱️ SELF-DESTRUCT: This message expires in 24 hours\n\n' : ''
    const replyInfo = comment.email ? `Reply to: ${comment.email}` : 'No email provided'

    // Location string
    const location = [comment.city, comment.region, comment.country].filter(Boolean).join(', ') || 'Unknown'

    // Build the message section differently for edits
    let messageSection: string
    if (isUpdate && oldComment) {
      messageSection = `
═══════════════════════════════════════
✏️ EDITED MESSAGE
═══════════════════════════════════════

NEW:
${comment.message}

───────────────────────────────────────
ORIGINAL:
${comment.original_message || oldComment.message}
`
    } else {
      messageSection = `
═══════════════════════════════════════
MESSAGE
═══════════════════════════════════════

${comment.message}
`
    }

    const emailBody = `
${ephemeralNote}${messageSection}
═══════════════════════════════════════
SENDER INFO
═══════════════════════════════════════

From: ${comment.name}
Email: ${replyInfo}
Source: ${source}

═══════════════════════════════════════
DEVICE & LOCATION
═══════════════════════════════════════

IP Address: ${comment.ip_address || 'Unknown'}
Location: ${location}
Device: ${comment.device_type || 'Unknown'} (${comment.screen_resolution || '?'})
Browser: ${comment.browser || 'Unknown'}
OS: ${comment.os || 'Unknown'}
Language: ${comment.language || 'Unknown'}

═══════════════════════════════════════
TIMESTAMPS
═══════════════════════════════════════

Server (UTC): ${new Date(comment.created_at).toISOString()}
Local Time: ${comment.local_time || 'Unknown'}
Timezone: ${comment.timezone || 'Unknown'}
${isUpdate ? `Edited At: ${comment.edited_at || 'Unknown'}` : ''}

═══════════════════════════════════════
TRACKING
═══════════════════════════════════════

Page: ${comment.page_url || 'Unknown'}
Referrer: ${comment.referrer || 'Direct'}

───────────────────────────────────────
View in Supabase: https://supabase.com/dashboard/project/qgyxffmvtnjgwdnrpvaz/editor
`.trim()

    // Subject line differs for edits
    const subjectPrefix = isUpdate ? '✏️' : (comment.is_frank ? '💬' : '📧')
    const subjectAction = isUpdate ? 'edited' : 'new'

    // Send via Resend
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'FuckTheSeahawks <onboarding@resend.dev>',
        to: NOTIFICATION_EMAIL,
        subject: `${subjectPrefix} ${comment.name} (${subjectAction}): "${comment.message.substring(0, 50)}${comment.message.length > 50 ? '...' : ''}"`,
        text: emailBody,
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
