/**
 * Preview Newsletter Content Edge Function
 * Returns processed HTML for newsletter preview
 * Single source of truth for email content processing (shared with send-newsletter)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { processWordPressContent } from '../_shared/email-utils.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface PreviewRequest {
    post_id: number
    format: 'full' | 'summary'
}

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    try {
        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        const body: PreviewRequest = await req.json()
        const { post_id, format } = body

        if (!post_id || !format) {
            throw new Error('Missing required fields: post_id, format')
        }

        // Get post content
        const { data: post, error: postError } = await supabase
            .from('blog_posts')
            .select('title, content')
            .eq('post_id', post_id)
            .single()

        if (postError || !post) {
            throw new Error(`Post not found: ${post_id}`)
        }

        let htmlContent: string

        if (format === 'summary') {
            // Get cached summary
            const { data: summaryData } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', post_id)
                .single()

            if (summaryData?.summary_text) {
                // Process summary for email-safe styling (same as full content)
                htmlContent = processWordPressContent(summaryData.summary_text)
            } else {
                throw new Error('No cached summary found. Generate summary first.')
            }
        } else {
            // Process full content for email
            htmlContent = processWordPressContent(post.content)
        }

        return new Response(
            JSON.stringify({
                processed_html: htmlContent,
                title: post.title
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Preview content error:', error)
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
