/**
 * Custom Open Tracking Pixel Edge Function
 *
 * Returns a 1x1 transparent GIF and logs email opens to database.
 * Sends notification via Resend for new opens.
 *
 * Query params:
 * - s: send_id (UUID from newsletter_sends)
 * - e: URL-encoded base64 email address
 *
 * Deployed with --no-verify-jwt (public endpoint)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'
import { EVENT_TYPES } from '../_shared/constants.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

// 1x1 transparent GIF (43 bytes)
const TRANSPARENT_GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0))

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    // Always return the GIF, even on errors (fail silently for tracking)
    const gifResponse = () => new Response(TRANSPARENT_GIF, {
        headers: {
            ...corsHeaders,
            'Content-Type': 'image/gif',
            'Content-Length': TRANSPARENT_GIF.length.toString(),
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma': 'no-cache',
            'Expires': '0'
        }
    })

    try {
        const url = new URL(req.url)
        const sendId = url.searchParams.get('s')?.trim()
        const encodedEmail = url.searchParams.get('e')?.trim()

        // Validate params (trim handles whitespace-only values)
        if (!sendId || !encodedEmail) {
            console.log('Missing or empty params:', { sendId: !!sendId, encodedEmail: !!encodedEmail })
            return gifResponse()
        }

        // Decode email (URL-encoded base64)
        let email: string
        try {
            email = atob(decodeURIComponent(encodedEmail))
        } catch (e) {
            console.error('Failed to decode email:', e)
            return gifResponse()
        }

        console.log(`Open tracked: ${email} for send ${sendId}`)

        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        // Ensure subscriber exists (auto-add as inactive if not)
        // Uses upsert to handle race conditions when multiple opens arrive simultaneously
        // This is required for FK constraint on newsletter_opens.email
        await supabase.from('newsletter_subscribers').upsert({
            email,
            name: 'Auto-added (open tracking)',
            is_active: false
        }, { onConflict: 'email', ignoreDuplicates: true })

        // Insert open record (track every open, not just first)
        // Each open gets its own record with timestamp
        const { error: insertError } = await supabase.from('newsletter_opens').insert({
            email: email,
            send_id: sendId,
            opened_at: new Date().toISOString(),
            user_agent: req.headers.get('user-agent') || null,
            ip_address: req.headers.get('x-forwarded-for')?.split(',')[0] || null
        })

        if (insertError) {
            console.error('Failed to insert open:', insertError)
            return gifResponse()
        }

        console.log('Open recorded successfully')

        // Get config for notifications
        const { data: configData } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'newsletter_config')
            .single()

        const config = configData?.setting_value || {}
        const shouldNotify = config.use_resend_for_notifications && config.notification_email && RESEND_API_KEY

        if (shouldNotify) {
            // Queue the open event for batch processing
            // The process-notification-batches cron job will send aggregated notifications
            const { error: queueError } = await supabase
                .from('notification_queue')
                .insert({
                    event_type: EVENT_TYPES.OPEN,
                    email: email,
                    send_id: sendId,
                    event_time: new Date().toISOString()
                })

            if (queueError) {
                console.error('Failed to queue open notification:', queueError)
            } else {
                console.log('Open notification queued for batch processing')
            }
        }

        return gifResponse()

    } catch (error) {
        console.error('Track open error:', error)
        return gifResponse()
    }
})
