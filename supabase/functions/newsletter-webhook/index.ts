/**
 * Newsletter Webhook Edge Function
 * Handles SendGrid event webhooks for CLICKS ONLY
 * Opens are handled by our custom tracking pixel (track-open function)
 * Sends admin notification via Resend for clicks
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { crypto } from 'https://deno.land/std@0.168.0/crypto/mod.ts'
import { sendNotification, type SendDetails, type ClickInfo } from '../_shared/notification-utils.ts'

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

// SendGrid event types we handle (opens are tracked via custom pixel)
type SendGridEventType = 'click' | 'delivered' | 'bounce' | 'unsubscribe'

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

        // Track clicks per send (opens are tracked via custom tracking pixel)
        const clickCounts: Record<string, number> = {}

        // Get most recent send for linking clicks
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
                // Note: 'open' events are now handled by our custom tracking pixel (track-open function)
                // SendGrid open tracking is unreliable, so we use our own implementation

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

        // Update send records with click counts
        // Note: Open counts are updated by the track-open function
        for (const [messageId, count] of Object.entries(clickCounts)) {
            const { error } = await supabase.rpc('increment_newsletter_clicks', {
                count_to_add: count
            })
            if (error) {
                console.log('Note: Could not update click count - function may not exist')
            }
        }

        // Send admin notifications for clicks (opens are notified by track-open function)
        console.log('Notification check:', { shouldNotify, hasResendKey: !!RESEND_API_KEY })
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
// sendNotification is now imported from _shared/notification-utils.ts
