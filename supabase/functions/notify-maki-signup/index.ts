/**
 * Maki sign-up notification
 * Emails Maki when a row lands in maki_email_list (the form on maki-lisk.vercel.app).
 * Triggered by database webhook (INSERT). JWT is off like the other webhook functions,
 * so the function trusts nothing in the payload except the row id: it reads the row
 * back with the service role and only mails about a row that really exists.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const TABLE = 'maki_email_list'
const RECIPIENT = 'makilisk77@gmail.com'
const FROM = 'Maki List <notify@summersavefile.com>'
const MAX_ROW_AGE_MS = 15 * 60 * 1000

function escapeHtml(text: string): string {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return text.replace(/[&<>"']/g, (c) => map[c])
}

function pacific(dateStr: string): string {
  return new Date(dateStr).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: 'America/Los_Angeles', timeZoneName: 'short'
  })
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

serve(async (req) => {
  if (new URL(req.url).pathname.endsWith('/health')) {
    const healthy = Boolean(RESEND_API_KEY && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY)
    return json({ healthy }, healthy ? 200 : 503)
  }
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  try {
    if (!RESEND_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Function secrets are not configured')
    }

    const payload = await req.json()
    const id = payload?.record?.id
    if (payload?.table !== TABLE || id === undefined || id === null) {
      return json({ error: 'Not a maki_email_list insert' }, 400)
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const { data: row, error } = await supabase
      .from(TABLE)
      .select('id, email, name, source, agreed_never_leaving, created_at')
      .eq('id', id)
      .single()
    if (error || !row) return json({ error: 'No such sign-up' }, 404)

    const isTest = payload.resend === true
    if (!isTest && Date.now() - new Date(row.created_at).getTime() > MAX_ROW_AGE_MS) {
      return json({ skipped: 'row is not new' })
    }

    const { count } = await supabase.from(TABLE).select('id', { count: 'exact', head: true })

    const who = row.name ? `${row.name} <${row.email}>` : row.email
    const lines = [
      ['Email', row.email],
      ['Name', row.name || 'not given'],
      ['Signed up', pacific(row.created_at)],
      ['Came from', row.source || 'not recorded'],
      ['Agreed there is no unsubscribe', row.agreed_never_leaving ? 'yes' : 'no'],
      ['Sign-up number', String(row.id)],
      ['On the list now', String(count ?? 'unknown')]
    ]
    const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#140c33;color:#f7f2ff;border-radius:14px">
      <h1 style="margin:0 0 6px;font-size:22px;color:#b6f24a">Somebody got on your list</h1>
      <p style="margin:0 0 18px;color:#cfc3f5;font-size:15px">${escapeHtml(who)}</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px">
        ${lines.map(([k, v]) => `<tr><td style="padding:7px 10px 7px 0;color:#cfc3f5;vertical-align:top">${k}</td><td style="padding:7px 0;color:#f7f2ff;font-weight:600">${escapeHtml(String(v))}</td></tr>`).join('')}
      </table>
      <p style="margin:18px 0 0;font-size:13px;color:#cfc3f5">Sent by the sign-up form on maki-lisk.vercel.app.</p>
    </div>`
    const text = `Somebody got on your list\n\n${lines.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nSent by the sign-up form on maki-lisk.vercel.app.`

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [RECIPIENT],
        subject: `New sign-up: ${row.email}`,
        html,
        text,
        reply_to: row.email
      })
    })
    if (!response.ok) throw new Error(`Resend API error: ${await response.text()}`)

    const result = await response.json()
    console.log('Maki sign-up email sent:', result.id)
    return json({ success: true, emailId: result.id })
  } catch (error) {
    console.error('Maki sign-up notification error:', error)
    return json({ error: (error as Error).message }, 500)
  }
})
