/**
 * Newsletter Webhook Edge Function
 * Handles SendGrid event webhooks for CLICKS ONLY
 * Opens are handled by our custom tracking pixel (track-open function)
 * Queues click notifications for batch processing (process-notification-batches)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { crypto } from 'https://deno.land/std@0.168.0/crypto/mod.ts'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'
import { EVENT_TYPES, SEND_STATUS } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const SENDGRID_WEBHOOK_VERIFICATION_KEY = Deno.env.get('SENDGRID_WEBHOOK_VERIFICATION_KEY')

/**
 * Verify SendGrid webhook signature (ECDSA)
 * Returns true only if signature is valid
 * Fails closed: returns false if verification key not configured
 */
async function verifyWebhookSignature(
    payload: string,
    signature: string | null,
    timestamp: string | null
): Promise<boolean> {
    // Fail closed: reject requests if verification key not configured
    if (!SENDGRID_WEBHOOK_VERIFICATION_KEY) {
        console.error('SECURITY: Webhook verification key not configured - rejecting request')
        return false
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

        // Decode the base64-encoded public key
        const keyBytes = Uint8Array.from(atob(SENDGRID_WEBHOOK_VERIFICATION_KEY), c => c.charCodeAt(0))

        // Try to import the public key - SendGrid provides SPKI format
        let publicKey
        try {
            publicKey = await crypto.subtle.importKey(
                'spki',
                keyBytes,
                { name: 'ECDSA', namedCurve: 'P-256' },
                false,
                ['verify']
            )
        } catch {
            // Fall back to raw format if SPKI fails
            console.log('SPKI import failed, trying raw format')
            publicKey = await crypto.subtle.importKey(
                'raw',
                keyBytes,
                { name: 'ECDSA', namedCurve: 'P-256' },
                false,
                ['verify']
            )
        }

        // Verify the signature
        const signatureBytes = Uint8Array.from(atob(signature), c => c.charCodeAt(0))
        const isValid = await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            publicKey,
            signatureBytes,
            data
        )

        if (isValid) {
            console.log('Webhook signature verified successfully')
        } else {
            console.log('Webhook signature verification returned false')
        }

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
    send_id?: string  // From custom_args (#274)
}

/**
 * Parse utm_campaign from URL to get post slug
 * Exported for unit testing
 */
export function parseUtmCampaign(url: string | undefined): string | null {
    if (!url) return null
    try {
        const urlObj = new URL(url)
        return urlObj.searchParams.get('utm_campaign')
    } catch {
        return null
    }
}

serve(async (req) => {
    // Health check endpoint (before CORS, before anything)
    const healthResponse = handleHealthCheck(req, [
        'SENDGRID_WEBHOOK_VERIFICATION_KEY',
        'SUPABASE_SERVICE_ROLE_KEY'
    ], 'newsletter-webhook')
    if (healthResponse) return healthResponse

    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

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

        // Note: Notification enabled = shouldNotify && RESEND_API_KEY configured

        // Track clicks per send (opens are tracked via custom tracking pixel)
        const clickCounts: Record<string, number> = {}

        // Cache for send_id lookups by post slug (avoid repeated queries)
        const sendIdCache = new Map<string, string | null>()

        // Get most recent send as fallback for clicks without UTM tracking
        const { data: recentSend } = await supabase
            .from('newsletter_sends')
            .select('id')
            .eq('status', SEND_STATUS.SENT)
            .order('sent_at', { ascending: false })
            .limit(1)
            .single()

        const fallbackSendId = recentSend?.id || null

        for (const event of events) {
            const { email, event: eventType, sg_message_id } = event

            switch (eventType) {
                // Note: 'open' events are now handled by our custom tracking pixel (track-open function)
                // SendGrid open tracking is unreliable, so we use our own implementation

                case EVENT_TYPES.DELIVERED:
                    // Update scheduled sends to 'sent' status (#274)
                    if (event.send_id) {
                        const { data: send } = await supabase
                            .from('newsletter_sends')
                            .select('status')
                            .eq('id', event.send_id)
                            .single()

                        // Only update if still scheduled (idempotent - multiple delivered events per send)
                        if (send?.status === SEND_STATUS.SCHEDULED) {
                            await supabase
                                .from('newsletter_sends')
                                .update({
                                    status: SEND_STATUS.SENT,
                                    sent_at: new Date(event.timestamp * 1000).toISOString()
                                })
                                .eq('id', event.send_id)
                            console.log(`Scheduled send ${event.send_id} marked as sent`)
                        }
                    }
                    break

                case EVENT_TYPES.CLICK:
                    // Increment click count
                    if (sg_message_id) {
                        clickCounts[sg_message_id] = (clickCounts[sg_message_id] || 0) + 1
                    }
                    console.log(`Click: ${email} - ${event.url}`)

                    // Try to find the correct send_id from UTM campaign (post slug)
                    let sendId = fallbackSendId
                    const postSlug = parseUtmCampaign(event.url)

                    if (postSlug) {
                        // Check cache first
                        if (sendIdCache.has(postSlug)) {
                            sendId = sendIdCache.get(postSlug) || fallbackSendId
                        } else {
                            // Look up post by slug (slug is the last part of the url)
                            const { data: post } = await supabase
                                .from('blog_posts')
                                .select('post_id')
                                .ilike('url', `%/${postSlug}`)
                                .limit(1)
                                .single()

                            if (post?.post_id) {
                                // Find the newsletter_sends for this post
                                const { data: send } = await supabase
                                    .from('newsletter_sends')
                                    .select('id')
                                    .eq('post_id', post.post_id)
                                    .eq('status', SEND_STATUS.SENT)
                                    .order('sent_at', { ascending: false })
                                    .limit(1)
                                    .single()

                                sendId = send?.id || fallbackSendId
                            }
                            sendIdCache.set(postSlug, sendId)
                            console.log(`UTM lookup: slug=${postSlug} -> send_id=${sendId}`)
                        }
                    }

                    // Ensure subscriber exists (auto-add as inactive if not)
                    // Uses upsert to handle race conditions when multiple clicks arrive simultaneously
                    // This is required for FK constraint on newsletter_clicks.email
                    await supabase.from('newsletter_subscribers').upsert({
                        email,
                        name: 'Auto-added (click tracking)',
                        is_active: false
                    }, { onConflict: 'email', ignoreDuplicates: true })

                    // Store individual click for tracking (with deduplication)
                    const { error: upsertError } = await supabase.from('newsletter_clicks').upsert({
                        email: email,
                        send_id: sendId,
                        url: event.url || 'unknown',
                        user_agent: event.useragent || null,
                        ip_address: event.ip || null,
                        sg_event_id: event.sg_event_id,
                        sg_timestamp: event.timestamp ? new Date(event.timestamp * 1000).toISOString() : null
                    }, { onConflict: 'sg_event_id', ignoreDuplicates: true })
                    if (upsertError) {
                        console.error('Failed to upsert click:', upsertError.message)
                    }
                    break

                case EVENT_TYPES.UNSUBSCRIBE:
                    // Mark subscriber as inactive
                    await supabase
                        .from('newsletter_subscribers')
                        .update({ is_active: false })
                        .eq('email', email)
                    console.log(`Unsubscribe: ${email}`)
                    break

                case EVENT_TYPES.BOUNCE:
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
        let rpcFailures = 0
        for (const [messageId, count] of Object.entries(clickCounts)) {
            const { error } = await supabase.rpc('increment_newsletter_clicks', {
                count_to_add: count
            })
            if (error) {
                console.log('Note: Could not update click count - function may not exist')
                rpcFailures++
            }
        }

        // Queue click notifications for batch processing (opens queued by track-open function)
        if (shouldNotify && RESEND_API_KEY) {
            const clickEvents = events.filter(e => e.event === EVENT_TYPES.CLICK)
            if (clickEvents.length > 0) {
                // Queue each click event for batch processing (use cached sendId from UTM lookup)
                const queueInserts = clickEvents.map(e => {
                    const slug = parseUtmCampaign(e.url)
                    const sendId = slug && sendIdCache.has(slug) ? sendIdCache.get(slug) : fallbackSendId
                    return {
                        event_type: EVENT_TYPES.CLICK as const,
                        email: e.email,
                        send_id: sendId,
                        url: e.url || null,
                        event_time: e.timestamp
                            ? new Date(e.timestamp * 1000).toISOString()
                            : new Date().toISOString()
                    }
                })

                const { error: queueError } = await supabase
                    .from('notification_queue')
                    .insert(queueInserts)

                if (queueError) {
                    console.error('Failed to queue click notifications:', queueError)
                } else {
                    console.log(`Queued ${clickEvents.length} click notifications for batch processing`)
                }
            }
        }

        return new Response(
            JSON.stringify({
                processed: events.length,
                clicks: Object.values(clickCounts).reduce((a, b) => a + b, 0),
                rpc_failures: rpcFailures > 0 ? rpcFailures : undefined
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Webhook error:', error)
        // Return 200 to prevent SendGrid from retrying
        return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
