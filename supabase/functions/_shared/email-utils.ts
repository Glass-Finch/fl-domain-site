/**
 * Shared Email Utilities
 * Used by send-newsletter, preview-newsletter-content, notify-comment,
 * and generate-newsletter-summary edge functions
 */

import { DOMAIN_CONFIG } from './domain-config.ts'

/**
 * Escape HTML special characters to prevent XSS and broken markup
 */
export function escapeHtml(text: string | null): string {
    if (!text) return ''
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
}

/**
 * Replace backticks with apostrophes (legacy font workaround cleanup)
 */
export function replaceBackticks(text: string): string {
    return text.replace(/`/g, "'")
}

/**
 * Strip HTML tags from content for plain text processing (e.g., AI input)
 */
export function stripHtml(html: string): string {
    return html
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/\s+/g, ' ')
        .trim()
}

/**
 * Build UTM parameters for newsletter link tracking
 * @param campaign - Post slug (identifies which email)
 * @param content - Element type (banner, read_more, inline, etc.)
 */
function buildUtmParams(campaign: string, content: string): string {
    return `utm_source=newsletter&utm_medium=email&utm_campaign=${encodeURIComponent(campaign)}&utm_content=${content}`
}

/**
 * Append UTM parameters to URL for click tracking
 */
function addUtmTracking(url: string, campaign: string, content: string): string {
    if (!url) return url
    const separator = url.includes('?') ? '&' : '?'
    return `${url}${separator}${buildUtmParams(campaign, content)}`
}

/**
 * Fetch VideoPress thumbnail via WordPress oEmbed API
 */
async function fetchVideoPressThumb(videoId: string): Promise<{ url: string; title: string } | null> {
    try {
        const videoUrl = `https://videopress.com/v/${videoId}`
        const oembedUrl = `https://public-api.wordpress.com/oembed/?url=${encodeURIComponent(videoUrl)}&format=json&for=summersavefile.com`
        const response = await fetch(oembedUrl)
        if (response.ok) {
            const data = await response.json()
            if (data.thumbnail_url) {
                return { url: data.thumbnail_url, title: data.title || 'Video' }
            }
        }
    } catch (e) {
        console.error('oEmbed fetch failed:', e)
    }
    return null
}

/**
 * Process WordPress content for email compatibility
 * - Simplifies complex srcset images
 * - Converts video embeds to links with thumbnails
 * - Ensures figures/captions render properly
 */
export async function processWordPressContent(content: string, postSlug: string = ''): Promise<string> {
    // Replace backticks with apostrophes (legacy font workaround cleanup)
    let processed = replaceBackticks(content)

    // Pre-fetch VideoPress thumbnails (async operation before sync replacements)
    const videopressIds = [...content.matchAll(/videopress\.com\/embed\/([^?&"]+)/gi)]
        .map(m => m[1])
        .filter((id, i, arr) => arr.indexOf(id) === i) // unique
    const videopressThumbs: Map<string, { url: string; title: string }> = new Map()
    await Promise.all(videopressIds.map(async (videoId) => {
        const thumb = await fetchVideoPressThumb(videoId)
        if (thumb) videopressThumbs.set(videoId, thumb)
    }))

    // Remove srcset (email clients don't support it well) and use a reasonable size
    processed = processed.replace(
        /<img([^>]*?)srcset="[^"]*"([^>]*?)>/gi,
        '<img$1$2>'
    )

    // Remove sizes attribute
    processed = processed.replace(
        /<img([^>]*?)sizes="[^"]*"([^>]*?)>/gi,
        '<img$1$2>'
    )

    // Remove data attributes from images (they clutter and aren't needed)
    // Run multiple times to catch all data attributes
    for (let i = 0; i < 5; i++) {
        processed = processed.replace(
            /<img([^>]*?)data-[a-z-]+="[^"]*"([^>]*?)>/gi,
            '<img$1$2>'
        )
    }

    // Add inline styles to images for email compatibility
    processed = processed.replace(
        /<img([^>]*?)>/gi,
        '<img$1 style="max-width: 100%; width: 100%; height: auto; display: block; margin: 0 auto; border-radius: 8px;">'
    )

    // Convert WordPress video embeds to clickable thumbnail placeholders
    // FIRST: Handle WordPress embed FIGURE blocks (YouTube) - preserves figcaption
    processed = processed.replace(
        /<figure[^>]*class="[^"]*wp-block-embed[^"]*youtube[^"]*"[^>]*>([\s\S]*?)<\/figure>/gi,
        (match, innerContent) => {
            // Extract iframe src
            const iframeMatch = innerContent.match(/<iframe[^>]*src=['"]([^'"]*youtube[^'"]*)['""][^>]*>/i)
            if (!iframeMatch) return match

            const src = iframeMatch[1]
            const youtubeMatch = src.match(/youtube\.com\/embed\/([^?&"]+)/)
            if (!youtubeMatch) return match

            // Extract figcaption if present
            const captionMatch = innerContent.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)
            const caption = captionMatch ? captionMatch[1].trim() : ''

            const videoId = youtubeMatch[1]
            const videoUrl = postSlug
                ? addUtmTracking(`https://www.youtube.com/watch?v=${videoId}`, postSlug, 'video_youtube')
                : `https://www.youtube.com/watch?v=${videoId}`
            const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`

            // Simple clickable thumbnail with caption preserved
            return `<figure style="margin: 24px 0; padding: 0;">
                <a href="${videoUrl}" style="display: block; text-align: center;">
                    <img src="${thumbnailUrl}" alt="Video thumbnail" style="max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 0 auto;">
                </a>
                ${caption ? `<figcaption style="font-size: 14px; color: #6b7280; text-align: center; margin-top: 8px; font-style: italic;">${caption}</figcaption>` : ''}
            </figure>`
        }
    )

    // SECOND: Handle standalone iframe embeds (YouTube, Vimeo, etc.) - for iframes not in figure blocks
    // Also removes any following script tags (VideoPress includes a script after iframe)
    processed = processed.replace(
        /<iframe[^>]*src=['"]([^'"]*)['""][^>]*>.*?<\/iframe>(?:<script[^>]*>.*?<\/script>)?/gi,
        (match, src) => {
            // Extract YouTube video ID for thumbnail
            const youtubeMatch = src.match(/youtube\.com\/embed\/([^?&"]+)/)
            if (youtubeMatch) {
                const videoId = youtubeMatch[1]
                const videoUrl = postSlug
                    ? addUtmTracking(`https://www.youtube.com/watch?v=${videoId}`, postSlug, 'video_youtube')
                    : `https://www.youtube.com/watch?v=${videoId}`
                const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
                // Simple clickable thumbnail - no overlay (email clients don't support position:absolute well)
                return `<div style="margin: 24px 0; text-align: center;">
                    <a href="${videoUrl}" style="display: block;">
                        <img src="${thumbnailUrl}" alt="Video thumbnail" style="max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 0 auto;">
                    </a>
                </div>`
            }

            // Vimeo
            const vimeoMatch = src.match(/player\.vimeo\.com\/video\/([^?&"]+)/)
            if (vimeoMatch) {
                const vimeoId = vimeoMatch[1]
                const videoUrl = postSlug
                    ? addUtmTracking(`https://vimeo.com/${vimeoId}`, postSlug, 'video_vimeo')
                    : `https://vimeo.com/${vimeoId}`
                return `<div class="video-placeholder">
                    <p style="color: #fff; margin: 0 0 12px 0;">🎬 Vimeo Video</p>
                    <a href="${videoUrl}" style="color: #fff;">Watch on Vimeo &rarr;</a>
                </div>`
            }

            // VideoPress (WordPress video hosting) - use pre-fetched thumbnails
            const videopressMatch = src.match(/videopress\.com\/embed\/([^?&"]+)/)
            if (videopressMatch) {
                const videoId = videopressMatch[1]
                const videoUrl = postSlug
                    ? addUtmTracking(`https://videopress.com/v/${videoId}`, postSlug, 'video_videopress')
                    : `https://videopress.com/v/${videoId}`
                const thumb = videopressThumbs.get(videoId)
                if (thumb) {
                    // Simple clickable thumbnail - no overlay (email clients don't support position:absolute)
                    return `<div style="margin: 24px 0; text-align: center;">
                        <a href="${videoUrl}" style="display: block;">
                            <img src="${thumb.url}" alt="${thumb.title}" style="max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 0 auto;">
                        </a>
                    </div>`
                }
                // Fallback to styled placeholder if thumbnail fetch failed
                return `<div class="video-placeholder">
                    <p style="color: #fff; margin: 0 0 12px 0;">🎬 Video</p>
                    <a href="${videoUrl}" style="color: #fff;">Watch Video &rarr;</a>
                </div>`
            }

            // Generic iframe fallback
            const genericUrl = src.replace('/embed/', '/watch?v=')
            const videoUrl = postSlug
                ? addUtmTracking(genericUrl, postSlug, 'video_other')
                : genericUrl
            return `<div class="video-placeholder">
                <p style="color: #fff; margin: 0 0 12px 0;">🎬 Video</p>
                <a href="${videoUrl}" style="color: #fff;">Watch video &rarr;</a>
            </div>`
        }
    )

    // WordPress video blocks (self-hosted videos) - preserves figcaption
    processed = processed.replace(
        /<figure class="wp-block-video"[^>]*>([\s\S]*?)<\/figure>/gis,
        (match, innerContent) => {
            // Extract video src
            const videoMatch = innerContent.match(/<video[^>]*src="([^"]*)"[^>]*>/i)
            if (!videoMatch) return match

            // Extract figcaption if present
            const captionMatch = innerContent.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)
            const caption = captionMatch ? captionMatch[1].trim() : ''

            const videoUrl = postSlug
                ? addUtmTracking(videoMatch[1], postSlug, 'video_selfhosted')
                : videoMatch[1]

            return `<figure style="margin: 24px 0; padding: 0;">
                <div class="video-placeholder">
                    <p style="color: #fff; margin: 0 0 12px 0;">🎬 Video</p>
                    <a href="${videoUrl}" style="color: #fff; font-weight: 600;">Watch video &rarr;</a>
                </div>
                ${caption ? `<figcaption style="font-size: 14px; color: #6b7280; text-align: center; margin-top: 8px; font-style: italic;">${caption}</figcaption>` : ''}
            </figure>`
        }
    )

    // Ensure figure tags have proper styling
    processed = processed.replace(
        /<figure([^>]*)>/gi,
        '<figure$1 style="margin: 24px 0; padding: 0;">'
    )

    // Style figcaptions
    processed = processed.replace(
        /<figcaption([^>]*)>/gi,
        '<figcaption$1 style="font-size: 14px; color: #6b7280; text-align: center; margin-top: 8px; font-style: italic;">'
    )

    // Remove loading="lazy" and decoding="async" (not needed in email)
    processed = processed.replace(/\s*loading="[^"]*"/gi, '')
    processed = processed.replace(/\s*decoding="[^"]*"/gi, '')

    // Clean up multiple spaces in tags
    processed = processed.replace(/<([^>]*)\s{2,}([^>]*)>/g, '<$1 $2>')

    // Remove empty WordPress embed wrapper divs (left after iframe replacement)
    processed = processed.replace(/<div class="wp-block-embed__wrapper">\s*<\/div>/gi, '')

    // Remove empty divs with only whitespace
    processed = processed.replace(/<div[^>]*>\s*<\/div>/gi, '')

    // Add UTM tracking to remaining inline links (if postSlug provided)
    if (postSlug) {
        processed = processed.replace(
            /<a\s+href="([^"]+)"/gi,
            (match, url) => {
                // Skip if already has utm params, is mailto/tel, or is a tracking pixel
                if (url.includes('utm_') || url.startsWith('mailto:') || url.startsWith('tel:') || url.includes('track-open')) {
                    return match
                }
                return `<a href="${addUtmTracking(url, postSlug, 'inline')}"`
            }
        )
    }

    return processed
}

/**
 * Build email HTML with proper formatting and footer
 * Handles WordPress content: figures, images, videos, captions
 * Used by both send-newsletter and preview-newsletter-content
 *
 * @param sendId - Optional send_id for tracking pixel (omit for previews)
 * @param postSlug - Optional post slug for UTM campaign tracking
 */
export async function buildEmailHtml(
    content: string,
    permalink: string | null,
    config: any,
    isSummary: boolean,
    introText?: string,
    sendId?: string,
    publishedAt?: string,
    postSlug?: string
): Promise<string> {
    // Process WordPress content for email compatibility (async for VideoPress thumbnails)
    let processedContent = await processWordPressContent(content, postSlug || '')

    // Format published date in Pacific Time
    let formattedDate = ''
    if (publishedAt) {
        try {
            const date = new Date(publishedAt)
            const datePart = date.toLocaleString('en-US', {
                timeZone: 'America/Los_Angeles',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            })
            const timePart = date.toLocaleString('en-US', {
                timeZone: 'America/Los_Angeles',
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
            })
            formattedDate = `${datePart} @ ${timePart} PT`
        } catch (e) {
            console.error('Failed to format date:', e)
        }
    }

    // Date pill: Centered pill before content (image > date > text flow)
    if (formattedDate) {
        const dateHtml = `
            <div style="text-align: center; margin-bottom: 24px;">
                <span class="date-pill" style="display: inline-block; font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 1px; background-color: #f3f4f6; padding: 6px 14px; border-radius: 16px;">
                    Posted ${formattedDate}
                </span>
            </div>`
        // Insert at the very beginning of content (before image)
        processedContent = dateHtml + processedContent
    }

    const readMoreUrl = permalink && postSlug
        ? addUtmTracking(permalink, postSlug, 'read_more')
        : permalink
    const readMoreLink = readMoreUrl
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top: 32px;">
            <tr>
                <td style="background-color: #4F46E5; border-radius: 6px; padding: 12px 24px;">
                    <a href="${readMoreUrl}" style="color: #ffffff; text-decoration: none; font-weight: 600; display: inline-block;">Read the full post &rarr;</a>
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

    // URLs from config with fallbacks (add UTM tracking if postSlug provided)
    // Using centralized DOMAIN_CONFIG for correct URLs (was /updates, should be /blog)
    const bannerImageUrl = config.banner_image_url || DOMAIN_CONFIG.urls.newsletter_banner
    const bannerLinkBase = config.banner_link_url || DOMAIN_CONFIG.urls.summer_blog
    const bannerLinkUrl = postSlug ? addUtmTracking(bannerLinkBase, postSlug, 'banner') : bannerLinkBase
    const unsubscribeBase = config.unsubscribe_url || DOMAIN_CONFIG.urls.summer_blog
    const unsubscribeUrl = postSlug ? addUtmTracking(unsubscribeBase, postSlug, 'unsubscribe') : unsubscribeBase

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
            .notification-section { background-color: #00A080 !important; border-bottom-color: #c2fff3 !important; }
            .notification-section p { color: #FFFFFF !important; }
            .intro-section { background-color: #374151 !important; border-bottom-color: #4b5563 !important; }
            .intro-section p { color: #d1d5db !important; }
            .date-pill { color: #d1d5db !important; background-color: #374151 !important; }
        }
        /* Responsive */
        @media only screen and (max-width: 600px) {
            .email-container { width: 100% !important; padding: 16px !important; }
            .email-content { padding: 24px 16px !important; }
            .email-content p { font-size: 15px !important; }
            .email-content img { width: 100% !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5;">
    <!-- Preheader (hidden preview text for email clients) -->
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">
        ${config.notification_tagline ? escapeHtml(config.notification_tagline).substring(0, 150) : (config.default_preheader || 'Progress saved. Your file has been updated. Click to respawn for your story to continue.')}
        &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847; &#8199;&#65279;&#847;
    </div>
    <table role="presentation" class="email-wrapper" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5;">
        <tr>
            <td align="center" style="padding: 24px 16px;">
                <!--[if mso]>
                <table role="presentation" align="center" style="width:600px;">
                <tr>
                <td>
                <![endif]-->
                <table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                    <!-- Banner -->
                    <tr>
                        <td style="padding: 0; background-color: #CAC4F8;">
                            <a href="${bannerLinkUrl}" style="display: block;">
                                <img src="${bannerImageUrl}"
                                     alt="${escapeHtml(config.default_preheader || 'Progress saved. Your file has been updated. Click to respawn and your story will continue.')}"
                                     width="600"
                                     style="display: block; width: 100%; max-width: 600px; height: auto;">
                            </a>
                        </td>
                    </tr>
                    <!-- Notification Tagline (teal callout banner) -->
                    ${config.notification_tagline ? `
                    <tr>
                        <td class="notification-section" style="padding: 16px 32px; background-color: #c2fff3; border-bottom: 2px solid #00C49C;">
                            <p style="font-size: 15px; color: #004D3D; font-style: italic; font-weight: 500; margin: 0; line-height: 1.5;">
                                ${escapeHtml(config.notification_tagline)}
                            </p>
                        </td>
                    </tr>
                    ` : ''}
                    <!-- Intro Section (gray divider bar) -->
                    ${introText ? `
                    <tr>
                        <td class="intro-section" style="padding: 20px 32px; background-color: #f9fafb; border-bottom: 1px solid #e5e7eb;">
                            <p style="font-size: 16px; color: #4b5563; margin: 0; line-height: 1.6;">
                                ${escapeHtml(introText).replace(/\n/g, '<br>')}
                            </p>
                        </td>
                    </tr>
                    ` : ''}
                    <!-- Content (featured image > date > text) -->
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
                                        <p style="margin: 0;"><a href="${unsubscribeUrl}" style="color: #6b7280;">Unsubscribe</a></p>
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
    ${sendId ? `<!-- Open tracking pixel - {{TRACKING_EMAIL}} replaced per-recipient by SendGrid -->
    <img src="${Deno.env.get('SUPABASE_URL')}/functions/v1/track-open?s=${sendId}&e={{TRACKING_EMAIL}}" width="1" height="1" style="display:none;width:1px;height:1px;" alt="">` : ''}
</body>
</html>
`.trim()
}
