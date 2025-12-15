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

        // Get recipients with rate limit filtering
        // Rate limit: no email address can receive more than 1 email per hour
        const rateLimitMinutes = config.rate_limit_minutes || 60
        const cutoffTime = new Date(Date.now() - rateLimitMinutes * 60 * 1000).toISOString()

        let recipients: { email: string; name?: string }[]
        let rateLimitedCount = 0

        if (test_only && test_email) {
            // For test sends, check if test email was recently sent to
            const { data: testSubscriber } = await supabase
                .from('newsletter_subscribers')
                .select('email, name, last_email_sent_at')
                .eq('email', test_email)
                .single()

            if (testSubscriber?.last_email_sent_at && testSubscriber.last_email_sent_at > cutoffTime) {
                const lastSentAt = new Date(testSubscriber.last_email_sent_at)
                const minutesAgo = Math.round((Date.now() - lastSentAt.getTime()) / 60000)
                console.error(`Rate limit: ${test_email} was sent to ${minutesAgo} minutes ago`)
                throw new Error(`Rate limit: ${test_email} received an email ${minutesAgo} minutes ago. Wait ${rateLimitMinutes - minutesAgo} more minutes.`)
            }
            recipients = [{ email: test_email }]
        } else {
            // For production sends, filter out recently-emailed subscribers
            const { data: allSubscribers } = await supabase
                .from('newsletter_subscribers')
                .select('email, name, last_email_sent_at')
                .eq('is_active', true)

            const eligibleRecipients: { email: string; name?: string }[] = []
            const rateLimitedEmails: string[] = []

            for (const sub of allSubscribers || []) {
                if (sub.last_email_sent_at && sub.last_email_sent_at > cutoffTime) {
                    rateLimitedEmails.push(sub.email)
                } else {
                    eligibleRecipients.push({ email: sub.email, name: sub.name })
                }
            }

            if (rateLimitedEmails.length > 0) {
                console.error(`Rate limit: ${rateLimitedEmails.length} subscribers skipped (received email within ${rateLimitMinutes} minutes): ${rateLimitedEmails.join(', ')}`)
                rateLimitedCount = rateLimitedEmails.length
            }

            recipients = eligibleRecipients
        }

        if (recipients.length === 0) {
            throw new Error(`No eligible recipients. ${rateLimitedCount > 0 ? `${rateLimitedCount} subscribers were rate-limited.` : ''}`)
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

        // Update last_email_sent_at for all recipients (for rate limiting)
        // Do this for both test and production sends
        const recipientEmails = recipients.map(r => r.email)
        const { error: updateError } = await supabase
            .from('newsletter_subscribers')
            .update({ last_email_sent_at: new Date().toISOString() })
            .in('email', recipientEmails)

        if (updateError) {
            console.error('Failed to update last_email_sent_at:', updateError)
            // Don't fail - email was sent, rate limit tracking is secondary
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
                recipient_count: recipients.length,
                rate_limited_count: rateLimitedCount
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
