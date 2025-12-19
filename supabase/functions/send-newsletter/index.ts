/**
 * Send Newsletter Edge Function
 * Sends blog posts to subscribers via SendGrid
 * Supports full HTML or AI summary format, scheduling, and test sends
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { buildEmailHtml } from '../_shared/email-utils.ts'
import { corsHeaders, handleCors } from '../_shared/cors-utils.ts'
import { SEND_STATUS } from '../_shared/constants.ts'

const SENDGRID_API_KEY = Deno.env.get('SENDGRID_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

/**
 * Decode HTML entities in text (for email subjects)
 * Handles common entities like &nbsp;, &amp;, &lt;, &gt;, &quot;, &#39;
 */
function decodeHtmlEntities(text: string): string {
    return text
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)))
}

interface SendRequest {
    post_id: number
    format: 'full' | 'summary'
    subject: string
    notification_tagline?: string
    intro_text?: string
    test_only?: boolean
    test_email?: string
    scheduled_for?: string // ISO date string
}

serve(async (req) => {
    // Handle CORS preflight
    const corsResponse = handleCors(req)
    if (corsResponse) return corsResponse

    try {
        if (!SENDGRID_API_KEY) {
            throw new Error('SENDGRID_API_KEY not configured')
        }

        const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)

        const body: SendRequest = await req.json()
        const { post_id, format, subject, notification_tagline, intro_text, test_only, test_email, scheduled_for } = body

        if (!post_id || !format || !subject) {
            throw new Error('Missing required fields: post_id, format, subject')
        }

        // Input validation
        if (typeof post_id !== 'number' || post_id <= 0) {
            throw new Error('Invalid post_id: must be a positive number')
        }
        if (format !== 'full' && format !== 'summary') {
            throw new Error('Invalid format: must be "full" or "summary"')
        }
        if (typeof subject !== 'string' || subject.trim().length === 0) {
            throw new Error('Invalid subject: must be a non-empty string')
        }

        // Get newsletter config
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

        // Get post content
        const { data: post, error: postError } = await supabase
            .from('blog_posts')
            .select('title, content, url, published_at')
            .eq('post_id', post_id)
            .single()

        if (postError || !post) {
            throw new Error(`Post not found: ${post_id}`)
        }

        // Get email content based on format
        // Note: sendId is added later after we create the send record
        let emailContent: string
        if (format === 'summary') {
            // Get cached summary or generate new one
            const { data: summaryData } = await supabase
                .from('newsletter_summaries')
                .select('summary_text')
                .eq('post_id', post_id)
                .single()

            if (summaryData?.summary_text) {
                emailContent = summaryData.summary_text
            } else {
                throw new Error('No cached summary found. Generate summary first.')
            }
        } else {
            emailContent = post.content
        }

        // Get recipients with rate limit filtering
        // Rate limit: no email address can receive more than 1 email per hour
        // For scheduled sends, use scheduled time as reference (not current time)
        const rateLimitMinutes = config.rate_limit_minutes || 60
        const referenceTime = scheduled_for ? new Date(scheduled_for).getTime() : Date.now()
        const cutoffTime = new Date(referenceTime - rateLimitMinutes * 60 * 1000).toISOString()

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

        // SendGrid API limits to 1000 personalizations per request
        if (recipients.length > 1000) {
            throw new Error(`Too many recipients (${recipients.length}). SendGrid API limits to 1000 per request.`)
        }

        // For non-test sends, create send record FIRST to get sendId for tracking pixel
        let sendId: string | undefined
        if (!test_only) {
            // Store recipient emails for tracking who opened/didn't open
            const recipientEmails = recipients.map(r => r.email)

            const { data: sendRecord, error: sendError } = await supabase
                .from('newsletter_sends')
                .insert({
                    post_id: post_id,
                    format: format,
                    subject: decodeHtmlEntities(subject),
                    recipient_count: recipients.length,
                    recipients: recipientEmails,
                    scheduled_for: scheduled_for || null,
                    status: SEND_STATUS.PENDING
                })
                .select('id')
                .single()

            if (sendError) {
                console.error('Failed to create send record:', sendError)
                // Continue without tracking pixel
            } else {
                sendId = sendRecord.id
                console.log('Created send record:', sendId)
            }
        }

        // Build email HTML with tracking pixel (if sendId available)
        const isSummary = format === 'summary'
        // Extract post slug from URL for UTM campaign tracking
        const postSlug = post.url?.split('/').filter(Boolean).pop() || `post-${post_id}`
        const htmlContent = await buildEmailHtml(emailContent, post.url, config, isSummary, intro_text, sendId, post.published_at, postSlug)

        // Save HTML content to send record for debugging
        if (sendId) {
            const { error: htmlError } = await supabase
                .from('newsletter_sends')
                .update({ html_content: htmlContent })
                .eq('id', sendId)
            if (htmlError) {
                console.error('Failed to save html_content:', htmlError)
            }
        }

        // Build SendGrid request with per-recipient substitutions for tracking pixel
        const sendgridPayload: any = {
            personalizations: recipients.map(r => ({
                to: [{ email: r.email, name: r.name || undefined }],
                // Substitution for tracking pixel - URL-encoded base64 of email
                substitutions: sendId ? {
                    '{{TRACKING_EMAIL}}': encodeURIComponent(btoa(r.email))
                } : undefined
            })),
            from: {
                email: config.from_email || 'newsletter@example.com',
                name: config.from_name || 'Newsletter'
            },
            reply_to: config.reply_to ? { email: config.reply_to } : undefined,
            subject: decodeHtmlEntities(subject),
            content: [{ type: 'text/html', value: htmlContent }],
            tracking_settings: {
                click_tracking: { enable: true },
                open_tracking: { enable: false }  // Disabled SendGrid's - using our own custom tracking pixel
            }
        }

        // Add scheduling if specified (convert to UNIX timestamp in seconds)
        if (scheduled_for && !test_only) {
            const scheduledDate = new Date(scheduled_for)
            if (isNaN(scheduledDate.getTime())) {
                throw new Error('Invalid scheduled_for date format')
            }
            const scheduledTime = Math.round(scheduledDate.getTime() / 1000)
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
            // Mark send as failed if we have a sendId
            if (sendId) {
                await supabase
                    .from('newsletter_sends')
                    .update({ status: SEND_STATUS.FAILED })
                    .eq('id', sendId)
            }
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

        // Update send record status (unless test - test sends don't have a record)
        if (sendId) {
            const { error: statusError } = await supabase
                .from('newsletter_sends')
                .update({
                    sent_at: scheduled_for ? null : new Date().toISOString(),
                    status: scheduled_for ? SEND_STATUS.SCHEDULED : SEND_STATUS.SENT
                })
                .eq('id', sendId)

            if (statusError) {
                console.error('Failed to update send status:', statusError)
            }
        }

        return new Response(
            JSON.stringify({
                status: test_only ? SEND_STATUS.TEST_SENT : (scheduled_for ? SEND_STATUS.SCHEDULED : SEND_STATUS.SENT),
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
