/**
 * Preview Newsletter Content Edge Function
 * Returns processed HTML for newsletter preview
 * Single source of truth for email content processing (shared with send-newsletter)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { buildEmailHtml } from '../_shared/email-utils.ts'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface PreviewRequest {
    post_id: number
    format: 'full' | 'summary'
    notification_tagline?: string
    intro_text?: string
}

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    try {
        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        const body: PreviewRequest = await req.json()
        const { post_id, format, notification_tagline, intro_text } = body

        if (!post_id || !format) {
            throw new Error('Missing required fields: post_id, format')
        }

        // Input validation (matches send-newsletter)
        if (typeof post_id !== 'number' || post_id <= 0) {
            throw new Error('Invalid post_id: must be a positive number')
        }
        if (format !== 'full' && format !== 'summary') {
            throw new Error('Invalid format: must be "full" or "summary"')
        }

        // Get post content (include url for "Read More" link, published_at for date display)
        const { data: post, error: postError } = await supabase
            .from('blog_posts')
            .select('title, content, url, published_at')
            .eq('post_id', post_id)
            .single()

        if (postError || !post) {
            throw new Error(`Post not found: ${post_id}`)
        }

        // Get newsletter config for email template (footer, sender info)
        const { data: configData } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'newsletter_config')
            .single()

        const config = configData?.setting_value || {}

        // Override config values with request params if provided
        if (notification_tagline !== undefined) {
            config.notification_tagline = notification_tagline
        }

        let htmlContent: string
        const isSummary = format === 'summary'
        // Extract post slug from URL for UTM campaign tracking (preview shows how links will look)
        const postSlug = post.url?.split('/').filter(Boolean).pop() || `post-${post_id}`

        if (isSummary) {
            // Get cached summary
            const { data: summaryData } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', post_id)
                .single()

            if (summaryData?.summary_text) {
                // Use full email template for preview (matches what's actually sent)
                // Pass undefined for sendId (no tracking in preview), but include published_at and postSlug
                htmlContent = await buildEmailHtml(summaryData.summary_text, post.url, config, true, intro_text, undefined, post.published_at, postSlug)
            } else {
                throw new Error('No cached summary found. Generate summary first.')
            }
        } else {
            // Use full email template for preview (matches what's actually sent)
            // Pass undefined for sendId (no tracking in preview), but include published_at and postSlug
            htmlContent = await buildEmailHtml(post.content, post.url, config, false, intro_text, undefined, post.published_at, postSlug)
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
