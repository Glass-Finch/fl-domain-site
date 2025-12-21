/**
 * Delete Newsletter Send Edge Function
 * Atomically deletes a newsletter send and all associated records
 * Uses database function for transactional deletion (all-or-nothing)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface DeleteRequest {
    send_id: string
}

interface DeleteResponse {
    deleted: {
        sends: number
        opens: number
        clicks: number
        queue: number
    }
}

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    // Only accept POST
    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({ error: 'Method not allowed' }),
            { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

    // Validate environment
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
        return new Response(
            JSON.stringify({ error: 'Missing required environment variables' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

    try {
        const { send_id }: DeleteRequest = await req.json()

        if (!send_id) {
            return new Response(
                JSON.stringify({ error: 'send_id is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get counts before deletion for response
        const [opensResult, clicksResult, queueResult] = await Promise.all([
            supabase.from('newsletter_opens').select('id', { count: 'exact', head: true }).eq('send_id', send_id),
            supabase.from('newsletter_clicks').select('id', { count: 'exact', head: true }).eq('send_id', send_id),
            supabase.from('notification_queue').select('id', { count: 'exact', head: true }).eq('send_id', send_id)
        ])

        const counts = {
            opens: opensResult.count || 0,
            clicks: clicksResult.count || 0,
            queue: queueResult.count || 0
        }

        // Use RPC for atomic transaction
        const { error } = await supabase.rpc('delete_newsletter_send', { p_send_id: send_id })

        if (error) {
            console.error('Delete failed:', error)
            return new Response(
                JSON.stringify({ error: error.message }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const response: DeleteResponse = {
            deleted: {
                sends: 1,
                opens: counts.opens,
                clicks: counts.clicks,
                queue: counts.queue
            }
        }

        console.log(`Deleted send ${send_id}:`, response.deleted)

        return new Response(
            JSON.stringify(response),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Unexpected error:', error)
        return new Response(
            JSON.stringify({ error: error.message || 'Unexpected error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
