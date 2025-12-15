/**
 * Newsletter Webhook Edge Function
 * Handles SendGrid event webhooks (opens, clicks)
 * Sends admin notification via Resend when opens detected
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { crypto } from 'https://deno.land/std@0.168.0/crypto/mod.ts'
import { encode as base64Encode } from 'https://deno.land/std@0.168.0/encoding/base64.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const SENDGRID_WEBHOOK_VERIFICATION_KEY = Deno.env.get('SENDGRID_WEBHOOK_VERIFICATION_KEY')

/**
 * Verify SendGrid webhook signature (ECDSA)
 * Returns true if signature is valid or verification is not configured
 */
async function verifyWebhookSignature(
    payload: string,
    signature: string | null,
    timestamp: string | null
): Promise<boolean> {
    // Skip verification if key not configured (log warning but allow for testing)
    // TODO: Once SENDGRID_WEBHOOK_VERIFICATION_KEY is set, change this to fail closed
    if (!SENDGRID_WEBHOOK_VERIFICATION_KEY) {
        console.warn('SENDGRID_WEBHOOK_VERIFICATION_KEY not configured - skipping verification')
        return true
    }

    // Require signature if verification is configured
    if (!signature || !timestamp) {
        console.error('Missing webhook signature or timestamp')
        return false
    }

    try {
        // SendGrid uses ECDSA with P-256 curve
        const encoder = new TextEncoder()
        const data = encoder.encode(timestamp + payload)

        // Import the public key
        const publicKey = await crypto.subtle.importKey(
            'raw',
            Uint8Array.from(atob(SENDGRID_WEBHOOK_VERIFICATION_KEY), c => c.charCodeAt(0)),
            { name: 'ECDSA', namedCurve: 'P-256' },
            false,
            ['verify']
        )

        // Verify the signature
        const signatureBytes = Uint8Array.from(atob(signature), c => c.charCodeAt(0))
        const isValid = await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            publicKey,
            signatureBytes,
            data
        )

        return isValid
    } catch (error) {
        console.error('Webhook signature verification failed:', error)
        return false
    }
}

// SendGrid event types we care about
type SendGridEventType = 'open' | 'click' | 'delivered' | 'bounce' | 'unsubscribe'

interface SendGridEvent {
    email: string
    timestamp: number
    event: SendGridEventType
    sg_event_id: string
    sg_message_id?: string
    url?: string  // For click events
    useragent?: string
    ip?: string
}

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
}

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    try {
        // Get raw body for signature verification
        const rawBody = await req.text()

        // Verify webhook signature if configured
        const signature = req.headers.get('X-Twilio-Email-Event-Webhook-Signature')
        const timestamp = req.headers.get('X-Twilio-Email-Event-Webhook-Timestamp')

        if (!await verifyWebhookSignature(rawBody, signature, timestamp)) {
            console.error('Invalid webhook signature')
            return new Response(
                JSON.stringify({ error: 'Invalid signature' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        // SendGrid sends events as a JSON array
        const events: SendGridEvent[] = JSON.parse(rawBody)

        if (!Array.isArray(events)) {
            throw new Error('Expected array of events')
        }

        console.log(`Received ${events.length} SendGrid events`)

        // Get newsletter config for notifications
        const { data: configData } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'newsletter_config')
            .single()

        const config = configData?.setting_value || {}
        const shouldNotify = config.use_resend_for_notifications && config.notification_email

        // Debug logging for notification conditions
        console.log('Notification config:', {
            use_resend: config.use_resend_for_notifications,
            notification_email: config.notification_email,
            shouldNotify,
            hasResendKey: !!RESEND_API_KEY
        })

        // Track opens and clicks per send
        const openCounts: Record<string, number> = {}
        const clickCounts: Record<string, number> = {}
        const openEmails: string[] = []

        // Get most recent send for linking opens
        const { data: recentSend } = await supabase
            .from('newsletter_sends')
            .select('id')
            .eq('status', 'sent')
            .order('sent_at', { ascending: false })
            .limit(1)
            .single()

        const recentSendId = recentSend?.id || null

        for (const event of events) {
            const { email, event: eventType, sg_message_id } = event

            switch (eventType) {
                case 'open':
                    // Increment open count
                    if (sg_message_id) {
                        openCounts[sg_message_id] = (openCounts[sg_message_id] || 0) + 1
                    }
                    openEmails.push(email)
                    console.log(`Open: ${email}`)

                    // Store individual open for tracking (with deduplication)
                    await supabase.from('newsletter_opens').upsert({
                        email: email,
                        send_id: recentSendId,
                        user_agent: event.useragent || null,
                        ip_address: event.ip || null,
                        sg_event_id: event.sg_event_id,
                        sg_timestamp: event.timestamp ? new Date(event.timestamp * 1000).toISOString() : null
                    }, { onConflict: 'sg_event_id', ignoreDuplicates: true })
                    break

                case 'click':
                    // Increment click count
                    if (sg_message_id) {
                        clickCounts[sg_message_id] = (clickCounts[sg_message_id] || 0) + 1
                    }
                    console.log(`Click: ${email} - ${event.url}`)

                    // Store individual click for tracking (with deduplication)
                    await supabase.from('newsletter_clicks').upsert({
                        email: email,
                        send_id: recentSendId,
                        url: event.url || 'unknown',
                        user_agent: event.useragent || null,
                        ip_address: event.ip || null,
                        sg_event_id: event.sg_event_id,
                        sg_timestamp: event.timestamp ? new Date(event.timestamp * 1000).toISOString() : null
                    }, { onConflict: 'sg_event_id', ignoreDuplicates: true })
                    break

                case 'unsubscribe':
                    // Mark subscriber as inactive
                    await supabase
                        .from('newsletter_subscribers')
                        .update({ is_active: false })
                        .eq('email', email)
                    console.log(`Unsubscribe: ${email}`)
                    break

                case 'bounce':
                    // Mark subscriber as inactive on hard bounce
                    await supabase
                        .from('newsletter_subscribers')
                        .update({ is_active: false })
                        .eq('email', email)
                    console.log(`Bounce: ${email}`)
                    break
            }
        }

        // Update send records with open/click counts
        // Note: In a production system, you'd want to match sg_message_id to your sends
        // For now, we'll update the most recent send with matching message_id
        for (const [messageId, count] of Object.entries(openCounts)) {
            // Increment opens on matching send (using sendgrid_batch_id if set)
            const { error } = await supabase.rpc('increment_newsletter_opens', {
                count_to_add: count
            })
            if (error) {
                console.log('Note: Could not update open count - function may not exist')
            }
        }

        for (const [messageId, count] of Object.entries(clickCounts)) {
            const { error } = await supabase.rpc('increment_newsletter_clicks', {
                count_to_add: count
            })
            if (error) {
                console.log('Note: Could not update click count - function may not exist')
            }
        }

        // Send admin notifications (if configured)
        console.log('Notification check:', { shouldNotify, openCount: openEmails.length, hasResendKey: !!RESEND_API_KEY })
        let notificationResult: any = null

        if (shouldNotify && RESEND_API_KEY) {
            // Get newsletter details for richer notification
            let sendDetails = null
            if (recentSendId) {
                const { data } = await supabase
                    .from('newsletter_sends')
                    .select('subject, sent_at, recipient_count, post_id, blog_posts(title)')
                    .eq('id', recentSendId)
                    .single()
                sendDetails = data
            }

            // Send open notification
            if (openEmails.length > 0) {
                console.log('Sending notification for opens:', openEmails)
                notificationResult = await sendNotification(
                    RESEND_API_KEY,
                    config.notification_email,
                    'open',
                    openEmails,
                    config.from_email,
                    sendDetails
                )
            }

            // Send click notification
            const clickUrls = events
                .filter(e => e.event === 'click')
                .map(e => ({ email: e.email, url: e.url }))
            if (clickUrls.length > 0) {
                console.log('Sending notification for clicks:', clickUrls)
                notificationResult = await sendNotification(
                    RESEND_API_KEY,
                    config.notification_email,
                    'click',
                    clickUrls.map(c => c.email),
                    config.from_email,
                    sendDetails,
                    clickUrls
                )
            }
        }

        return new Response(
            JSON.stringify({
                processed: events.length,
                opens: openEmails.length,
                clicks: Object.values(clickCounts).reduce((a, b) => a + b, 0),
                debug: {
                    shouldNotify,
                    hasResendKey: !!RESEND_API_KEY,
                    notificationEmail: config.notification_email,
                    notificationResult
                }
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Webhook error:', error)
        // Return 200 to prevent SendGrid from retrying
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

interface SendDetails {
    subject: string
    sent_at: string
    recipient_count: number
    post_id: number
    blog_posts?: { title: string }
}

/**
 * Format relative time (e.g., "3 hours ago")
 */
function formatTimeSince(sentAt: string): string {
    const sent = new Date(sentAt)
    const now = new Date()
    const diffMs = now.getTime() - sent.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''}`
    if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? 's' : ''}`
    if (diffMins > 0) return `${diffMins} minute${diffMins > 1 ? 's' : ''}`
    return 'just now'
}

/**
 * Format date for display (e.g., "Dec 4, 2025 at 9:45 AM")
 */
function formatDateTime(dateStr: string): string {
    const date = new Date(dateStr)
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    }) + ' at ' + date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    })
}

interface ClickInfo {
    email: string
    url?: string
}

/**
 * Send notification email via Resend for opens or clicks
 */
async function sendNotification(
    apiKey: string,
    toEmail: string,
    eventType: 'open' | 'click',
    emails: string[],
    fromEmail?: string,
    sendDetails?: SendDetails | null,
    clickInfos?: ClickInfo[]
): Promise<{ success: boolean; error?: string; response?: any }> {
    const uniqueEmails = [...new Set(emails)]
    const now = new Date()

    // Build subject and header text
    const postTitle = sendDetails?.blog_posts?.title || sendDetails?.subject || 'your newsletter'
    const timeSince = sendDetails?.sent_at ? formatTimeSince(sendDetails.sent_at) : null
    const sentDate = sendDetails?.sent_at ? formatDateTime(sendDetails.sent_at) : null
    const eventDate = formatDateTime(now.toISOString())

    let itemsHtml: string
    let subjectLine: string
    let headerEmoji: string
    let headerText: string

    if (eventType === 'click' && clickInfos) {
        headerEmoji = '🔗'
        headerText = `${clickInfos.length} Click${clickInfos.length > 1 ? 's' : ''}`
        subjectLine = `🔗 ${clickInfos[0].email} clicked a link in your newsletter`

        itemsHtml = clickInfos.map(click => `
            <div class="item">
                <div class="item-email">${click.email}</div>
                <div class="item-detail">Clicked: <a href="${click.url}">${click.url?.substring(0, 60)}${(click.url?.length || 0) > 60 ? '...' : ''}</a></div>
                <div class="item-detail">${eventDate}</div>
            </div>
        `).join('')
    } else {
        headerEmoji = '📬'
        headerText = `${uniqueEmails.length}/${sendDetails?.recipient_count || '?'} Open${uniqueEmails.length > 1 ? 's' : ''}`
        subjectLine = timeSince
            ? `📬 ${uniqueEmails[0]} read your email ${timeSince} after it was sent`
            : `📬 Newsletter opened by ${uniqueEmails.length} subscriber(s)`

        itemsHtml = uniqueEmails.map(email => {
            const timeText = timeSince ? ` read your email ${timeSince} after it was sent` : ''
            return `
                <div class="item">
                    <div class="item-email">${email}${timeText}</div>
                    ${sentDate ? `<div class="item-detail">Sent on ${sentDate}</div>` : ''}
                    <div class="item-detail">Read on ${eventDate}</div>
                </div>
            `
        }).join('')
    }

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 16px; background: #f5f5f5; }
        .card { background: white; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .header { font-size: 18px; font-weight: 600; margin-bottom: 8px; }
        .subheader { font-size: 14px; color: #666; margin-bottom: 16px; }
        .item { padding: 12px 0; border-bottom: 1px solid #eee; }
        .item:last-child { border-bottom: none; }
        .item-email { font-size: 14px; font-weight: 500; margin-bottom: 4px; }
        .item-detail { font-size: 12px; color: #888; margin-left: 16px; }
        .item-detail a { color: #4F46E5; }
        .stats { margin-top: 16px; padding-top: 12px; border-top: 1px solid #eee; font-size: 12px; color: #888; }
    </style>
</head>
<body>
    <div class="card">
        <div class="header">${headerEmoji} ${headerText}</div>
        <div class="subheader">${postTitle}</div>
        ${itemsHtml}
        ${sendDetails ? `
        <div class="stats">
            Subject: ${sendDetails.subject}<br>
            Sent to ${sendDetails.recipient_count} recipients on ${sentDate}
        </div>
        ` : ''}
    </div>
</body>
</html>
`.trim()

    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: `Newsletter <${fromEmail || 'noreply@summersavefile.com'}>`,
                to: toEmail,
                subject: subjectLine,
                html: emailHtml
            })
        })

        const responseText = await response.text()
        let responseData
        try {
            responseData = JSON.parse(responseText)
        } catch {
            responseData = responseText
        }

        if (!response.ok) {
            console.error('Resend notification error:', responseText)
            return { success: false, error: responseText }
        } else {
            console.log(`${eventType} notification sent to`, toEmail)
            return { success: true, response: responseData }
        }
    } catch (error) {
        console.error('Failed to send notification:', error)
        return { success: false, error: String(error) }
    }
}
