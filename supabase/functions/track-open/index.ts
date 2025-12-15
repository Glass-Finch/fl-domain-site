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
import { sendNotification, type SendDetails } from '../_shared/notification-utils.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

// 1x1 transparent GIF (43 bytes)
const TRANSPARENT_GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0))

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
}

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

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
        const sendId = url.searchParams.get('s')
        const encodedEmail = url.searchParams.get('e')

        // Validate params
        if (!sendId || !encodedEmail) {
            console.log('Missing params:', { sendId: !!sendId, encodedEmail: !!encodedEmail })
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

        // Check if this open already exists (deduplication)
        const { data: existingOpen } = await supabase
            .from('newsletter_opens')
            .select('id')
            .eq('send_id', sendId)
            .eq('email', email)
            .single()

        if (existingOpen) {
            console.log('Duplicate open ignored:', email)
            return gifResponse()
        }

        // Insert new open record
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
            // Get send details for notification
            const { data: sendDetails } = await supabase
                .from('newsletter_sends')
                .select('subject, sent_at, recipient_count, post_id, blog_posts(title)')
                .eq('id', sendId)
                .single()

            await sendNotification(
                RESEND_API_KEY!,
                config.notification_email,
                'open',
                [email],
                config.from_email,
                sendDetails as SendDetails | null
            )
        }

        return gifResponse()

    } catch (error) {
        console.error('Track open error:', error)
        return gifResponse()
    }
})
