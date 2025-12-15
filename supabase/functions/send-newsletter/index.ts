/**
 * Send Newsletter Edge Function
 * Sends blog posts to subscribers via SendGrid
 * Supports full HTML or AI summary format, scheduling, and test sends
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { processWordPressContent } from '../_shared/email-utils.ts'

const SENDGRID_API_KEY = Deno.env.get('SENDGRID_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface SendRequest {
    post_id: number
    format: 'full' | 'summary'
    subject: string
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
        const { post_id, format, subject, test_only, test_email, scheduled_for } = body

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
            .select('title, content, permalink')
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
                htmlContent = buildEmailHtml(summaryData.summary_text, post.permalink, config, true)
            } else {
                throw new Error('No cached summary found. Generate summary first.')
            }
        } else {
            htmlContent = buildEmailHtml(post.content, post.permalink, config, false)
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

/**
 * Build email HTML with proper formatting and footer
 * Handles WordPress content: figures, images, videos, captions
 */
function buildEmailHtml(
    content: string,
    permalink: string | null,
    config: any,
    isSummary: boolean
): string {
    // Process WordPress content for email compatibility
    const processedContent = processWordPressContent(content)

    const readMoreLink = permalink
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top: 32px;">
            <tr>
                <td style="background-color: #4F46E5; border-radius: 6px; padding: 12px 24px;">
                    <a href="${permalink}" style="color: #ffffff; text-decoration: none; font-weight: 600; display: inline-block;">Read the full post &rarr;</a>
                </td>
            </tr>
        </table>`
        : ''

    const address = [
        config.company_address,
        config.company_address_2,
        [config.city, config.state, config.zip].filter(Boolean).join(', '),
        config.country
    ].filter(Boolean).join('<br>')

    // Using hybrid email approach for maximum compatibility
    return `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="x-apple-disable-message-reformatting">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <title>Newsletter</title>
    <!--[if mso]>
    <noscript>
        <xml>
            <o:OfficeDocumentSettings>
                <o:PixelsPerInch>96</o:PixelsPerInch>
            </o:OfficeDocumentSettings>
        </xml>
    </noscript>
    <![endif]-->
    <style>
        :root {
            color-scheme: light dark;
            supported-color-schemes: light dark;
        }
        body {
            margin: 0 !important;
            padding: 0 !important;
            -webkit-text-size-adjust: 100%;
            -ms-text-size-adjust: 100%;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            background-color: #f4f4f5;
        }
        table {
            border-spacing: 0;
            border-collapse: collapse;
            mso-table-lspace: 0pt;
            mso-table-rspace: 0pt;
        }
        td {
            padding: 0;
        }
        img {
            border: 0;
            height: auto;
            line-height: 100%;
            outline: none;
            text-decoration: none;
            -ms-interpolation-mode: bicubic;
            max-width: 100% !important;
        }
        a {
            color: #4F46E5;
            text-decoration: underline;
        }
        /* Content styles */
        .email-content p {
            margin: 0 0 16px 0;
            line-height: 1.6;
            font-size: 16px;
            color: #1f2937;
        }
        .email-content h1, .email-content h2, .email-content h3 {
            margin: 24px 0 12px 0;
            color: #111827;
            line-height: 1.3;
        }
        .email-content h1 { font-size: 28px; }
        .email-content h2 { font-size: 22px; }
        .email-content h3 { font-size: 18px; }
        /* Figure/image with caption */
        .email-content figure {
            margin: 24px 0;
            padding: 0;
        }
        .email-content figcaption {
            font-size: 14px;
            color: #6b7280;
            text-align: center;
            margin-top: 8px;
            font-style: italic;
        }
        /* Blockquote */
        .email-content blockquote {
            margin: 24px 0;
            padding: 16px 24px;
            border-left: 4px solid #4F46E5;
            background-color: #f9fafb;
            font-style: italic;
        }
        /* Video placeholder */
        .video-placeholder {
            background: linear-gradient(135deg, #1f2937 0%, #374151 100%);
            border-radius: 8px;
            padding: 40px 20px;
            text-align: center;
            margin: 24px 0;
        }
        .video-placeholder a {
            color: #ffffff;
            font-weight: 600;
        }
        /* Dark mode */
        @media (prefers-color-scheme: dark) {
            body, .email-wrapper { background-color: #1f2937 !important; }
            .email-container { background-color: #111827 !important; }
            .email-content p, .email-content li { color: #e5e7eb !important; }
            .email-content h1, .email-content h2, .email-content h3 { color: #f9fafb !important; }
            .email-content blockquote { background-color: #1f2937 !important; }
            .email-content figcaption { color: #9ca3af !important; }
            .footer-text { color: #9ca3af !important; }
        }
        /* Responsive */
        @media only screen and (max-width: 600px) {
            .email-container { width: 100% !important; padding: 16px !important; }
            .email-content { padding: 24px 16px !important; }
            .email-content p { font-size: 15px !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5;">
    <table role="presentation" class="email-wrapper" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5;">
        <tr>
            <td align="center" style="padding: 24px 16px;">
                <!--[if mso]>
                <table role="presentation" align="center" style="width:600px;">
                <tr>
                <td>
                <![endif]-->
                <table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                    <!-- Content -->
                    <tr>
                        <td class="email-content" style="padding: 32px;">
                            ${processedContent}
                            ${isSummary ? readMoreLink : ''}
                        </td>
                    </tr>
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 24px 32px; background-color: #f9fafb; border-top: 1px solid #e5e7eb;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                    <td align="center" class="footer-text" style="font-size: 13px; color: #6b7280; line-height: 1.5;">
                                        <p style="margin: 0 0 8px 0; font-weight: 600;">${config.from_name || 'Newsletter'}</p>
                                        <p style="margin: 0 0 16px 0;">${address}</p>
                                        <p style="margin: 0;"><a href="{{{unsubscribe}}}" style="color: #6b7280;">Unsubscribe</a></p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                </table>
                <!--[if mso]>
                </td>
                </tr>
                </table>
                <![endif]-->
            </td>
        </tr>
    </table>
</body>
</html>
`.trim()
}

// processWordPressContent is imported from ../\_shared/email-utils.ts
