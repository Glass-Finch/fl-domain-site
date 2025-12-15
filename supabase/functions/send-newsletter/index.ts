/**
 * Send Newsletter Edge Function
 * Sends blog posts to subscribers via SendGrid
 * Supports full HTML or AI summary format, scheduling, and test sends
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { buildEmailHtml } from '../_shared/email-utils.ts'

const SENDGRID_API_KEY = Deno.env.get('SENDGRID_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface SendRequest {
    post_id: number
    format: 'full' | 'summary'
    subject: string
    intro_text?: string
    test_only?: boolean
    test_email?: string
    scheduled_for?: string // ISO date string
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
        if (!SENDGRID_API_KEY) {
            throw new Error('SENDGRID_API_KEY not configured')
        }

        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        const body: SendRequest = await req.json()
        const { post_id, format, subject, intro_text, test_only, test_email, scheduled_for } = body

        if (!post_id || !format || !subject) {
            throw new Error('Missing required fields: post_id, format, subject')
        }

        // Get newsletter config
        const { data: configData } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'newsletter_config')
            .single()

        const config = configData?.setting_value || {}

        // Get post content
        const { data: post, error: postError } = await supabase
            .from('blog_posts')
            .select('title, content, url')
            .eq('post_id', post_id)
            .single()

        if (postError || !post) {
            throw new Error(`Post not found: ${post_id}`)
        }

        // Get email content based on format
        let htmlContent: string
        if (format === 'summary') {
            // Get cached summary or generate new one
            const { data: summaryData } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', post_id)
                .single()

            if (summaryData?.summary_text) {
                htmlContent = await buildEmailHtml(summaryData.summary_text, post.url, config, true, intro_text)
            } else {
                throw new Error('No cached summary found. Generate summary first.')
            }
        } else {
            htmlContent = await buildEmailHtml(post.content, post.url, config, false, intro_text)
        }

        // Get recipients
        let recipients: { email: string; name?: string }[]
        if (test_only && test_email) {
            recipients = [{ email: test_email }]
        } else {
            const { data: subscribers } = await supabase
                .from('newsletter_subscribers')
                .select('email, name')
                .eq('is_active', true)

            recipients = subscribers || []
        }

        if (recipients.length === 0) {
            throw new Error('No recipients to send to')
        }

        // Build SendGrid request
        const sendgridPayload: any = {
            personalizations: recipients.map(r => ({
                to: [{ email: r.email, name: r.name || undefined }]
            })),
            from: {
                email: config.from_email || 'newsletter@example.com',
                name: config.from_name || 'Newsletter'
            },
            reply_to: config.reply_to ? { email: config.reply_to } : undefined,
            subject: subject,
            content: [{ type: 'text/html', value: htmlContent }],
            tracking_settings: {
                click_tracking: { enable: true },
                open_tracking: { enable: true }
            }
        }

        // Add scheduling if specified (convert to UNIX timestamp in seconds)
        if (scheduled_for && !test_only) {
            const scheduledTime = Math.round(new Date(scheduled_for).getTime() / 1000)
            sendgridPayload.send_at = scheduledTime
        }

        // Send via SendGrid
        const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${SENDGRID_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(sendgridPayload)
        })

        if (!response.ok) {
            const error = await response.text()
            throw new Error(`SendGrid error: ${error}`)
        }

        // Record send in database (unless test)
        if (!test_only) {
            const { error: insertError } = await supabase.from('newsletter_sends').insert({
                post_id: post_id,
                format: format,
                subject: subject,
                recipient_count: recipients.length,
                scheduled_for: scheduled_for || null,
                sent_at: scheduled_for ? null : new Date().toISOString(),
                status: scheduled_for ? 'scheduled' : 'sent'
            })
            if (insertError) {
                console.error('Failed to record newsletter send:', insertError)
                // Don't fail the request - email was sent successfully
                // but log the error for debugging
            }
        }

        return new Response(
            JSON.stringify({
                status: test_only ? 'test_sent' : (scheduled_for ? 'scheduled' : 'sent'),
                recipient_count: recipients.length
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('Send newsletter error:', error)
        return new Response(
            JSON.stringify({ error: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
