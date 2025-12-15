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
import { sendNotification, type SendDetails, type ClickInfo } from '../_shared/notification-utils.ts'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'
import { EVENT_TYPES, type EventType } from '../_shared/constants.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface QueuedEvent {
    id: string
    event_type: EventType
    email: string
    send_id: string
    url: string | null
    created_at: string
}

interface BatchGroup {
    send_id: string
    opens: string[]
    clicks: ClickInfo[]
}

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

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
            return new Response(
                JSON.stringify({ status: 'ok', processed: 0, batches_sent: 0 }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log(`Processing ${events.length} queued events`)

        // Group events by send_id
        const groups = new Map<string, BatchGroup>()

        for (const event of events as QueuedEvent[]) {
            const sendId = event.send_id || 'unknown'

            if (!groups.has(sendId)) {
                groups.set(sendId, { send_id: sendId, opens: [], clicks: [] })
            }

            const group = groups.get(sendId)!

            if (event.event_type === EVENT_TYPES.OPEN) {
                group.opens.push(event.email)
            } else if (event.event_type === EVENT_TYPES.CLICK) {
                group.clicks.push({ email: event.email, url: event.url || undefined })
            }
        }

        console.log(`Grouped into ${groups.size} batches`)

        // Process each group
        let batchesSent = 0
        const processedIds: string[] = []

        for (const [sendId, group] of groups) {
            // Get send details
            let sendDetails: SendDetails | null = null
            if (sendId !== 'unknown') {
                const { data } = await supabase
                    .from('newsletter_sends')
                    .select('subject, sent_at, recipient_count, post_id, blog_posts(title)')
                    .eq('id', sendId)
                    .single()
                sendDetails = data as SendDetails | null
            }

            // Send opens notification if any
            if (group.opens.length > 0) {
                const result = await sendNotification(
                    RESEND_API_KEY!,
                    notificationEmail,
                    'open',
                    group.opens,
                    fromEmail,
                    sendDetails
                )
                if (result.success) {
                    console.log(`Sent opens batch for ${sendId}: ${group.opens.length} opens`)
                    batchesSent++
                } else {
                    console.error(`Failed to send opens batch:`, result.error)
                }
            }

            // Send clicks notification if any
            if (group.clicks.length > 0) {
                const result = await sendNotification(
                    RESEND_API_KEY!,
                    notificationEmail,
                    'click',
                    group.clicks.map(c => c.email),
                    fromEmail,
                    sendDetails,
                    group.clicks
                )
                if (result.success) {
                    console.log(`Sent clicks batch for ${sendId}: ${group.clicks.length} clicks`)
                    batchesSent++
                } else {
                    console.error(`Failed to send clicks batch:`, result.error)
                }
            }

            // Collect IDs for deletion
            processedIds.push(...events
                .filter((e: QueuedEvent) => (e.send_id || 'unknown') === sendId)
                .map((e: QueuedEvent) => e.id)
            )
        }

        // Delete processed events
        if (processedIds.length > 0) {
            const { error: deleteError } = await supabase
                .from('notification_queue')
                .delete()
                .in('id', processedIds)

            if (deleteError) {
                console.error('Failed to delete processed events:', deleteError)
            } else {
                console.log(`Deleted ${processedIds.length} processed events`)
            }
        }

        return new Response(
            JSON.stringify({
                status: 'ok',
                processed: events.length,
                batches_sent: batchesSent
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
