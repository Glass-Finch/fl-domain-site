/**
 * Process Notification Batches Edge Function
 *
 * Aggregates queued notification events and sends summary emails.
 * Called via cron (every 15 min) or manually from dashboard.
 *
 * Issue #123: Batch notification emails to prevent spam
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { sendDigest, type SendDetails, type DigestItem } from '../_shared/notification-utils.ts'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'
import { EVENT_TYPES, type EventType } from '../_shared/constants.ts'
import { handleHealthCheck } from '../_shared/health-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface QueuedEvent {
    id: string
    event_type: EventType
    email: string
    send_id: string
    url: string | null
    event_time: string | null  // When the event actually happened
    created_at: string
}

// Cache for send details to avoid duplicate queries
const sendDetailsCache = new Map<string, SendDetails | null>()

serve(async (req) => {
    // Health check endpoint (before CORS, before anything)
    const healthResponse = handleHealthCheck(req, [
        'RESEND_API_KEY',
        'SUPABASE_SERVICE_ROLE_KEY'
    ], 'process-notification-batches')
    if (healthResponse) return healthResponse

    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    // Check for force parameter
    const url = new URL(req.url)
    const force = url.searchParams.get('force') === 'true'

    try {
        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        // Get config
        const { data: configData } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'newsletter_config')
            .single()

        const config = configData?.setting_value || {}
        const notificationEmail = config.notification_email
        const fromEmail = config.from_email

        if (!notificationEmail || !RESEND_API_KEY) {
            return new Response(
                JSON.stringify({ status: 'skipped', reason: 'Notifications not configured' }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Query all pending events
        const { data: events, error: queryError } = await supabase
            .from('notification_queue')
            .select('*')
            .order('created_at', { ascending: true })

        if (queryError) {
            throw new Error(`Failed to query queue: ${queryError.message}`)
        }

        if (!events || events.length === 0) {
            if (force) {
                console.log('Force requested but notification queue is empty')
            }
            return new Response(
                JSON.stringify({ status: 'ok', processed: 0, batches_sent: 0, forced: force }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log(`Processing ${events.length} queued events`)

        // Filter to only open and click events (skip bounces, unsubscribes, etc.)
        const validEvents = (events as QueuedEvent[]).filter(
            e => e.event_type === EVENT_TYPES.OPEN || e.event_type === EVENT_TYPES.CLICK
        )
        if (validEvents.length < events.length) {
            console.log(`Skipped ${events.length - validEvents.length} non-open/click events`)
        }

        // Build digest items with send details
        const digestItems: DigestItem[] = []
        const processedIds: string[] = []

        for (const event of validEvents) {
            const sendId = event.send_id || 'unknown'

            // Get send details (cached)
            let sendDetails: SendDetails | null = null
            if (sendId !== 'unknown' && !sendDetailsCache.has(sendId)) {
                const { data, error } = await supabase
                    .from('newsletter_sends')
                    .select('subject, sent_at, recipient_count, post_id, blog_posts(title)')
                    .eq('id', sendId)
                    .single()
                if (error) {
                    console.warn(`Failed to fetch send details for ${sendId}:`, error.message)
                }
                sendDetailsCache.set(sendId, data as SendDetails | null)
            }
            sendDetails = sendDetailsCache.get(sendId) || null

            digestItems.push({
                email: event.email,
                eventType: event.event_type === EVENT_TYPES.OPEN ? 'open' : 'click',
                eventTime: event.event_time || event.created_at,  // Fall back to created_at if no event_time
                url: event.url || undefined,
                sendDetails
            })

            processedIds.push(event.id)
        }

        // Send ONE consolidated digest email
        const result = await sendDigest(
            RESEND_API_KEY!,
            notificationEmail,
            digestItems,
            fromEmail
        )

        if (!result.success) {
            console.error('Failed to send digest:', result.error)
            return new Response(
                JSON.stringify({ status: 'error', error: result.error }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log(`Sent digest with ${digestItems.length} events`)

        // Delete processed events
        let deletionFailed = false
        if (processedIds.length > 0) {
            const { error: deleteError } = await supabase
                .from('notification_queue')
                .delete()
                .in('id', processedIds)

            if (deleteError) {
                console.error('Failed to delete processed events:', deleteError)
                deletionFailed = true
            } else {
                console.log(`Deleted ${processedIds.length} processed events`)
            }
        }

        return new Response(
            JSON.stringify({
                status: 'ok',
                processed: events.length,
                digest_sent: true,
                deletion_failed: deletionFailed,
                forced: force
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Process batches error:', error)
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
