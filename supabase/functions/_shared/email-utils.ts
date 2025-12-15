/**
 * Shared Email Utilities
 * Used by send-newsletter and preview-newsletter-content edge functions
 */

/**
 * Process WordPress content for email compatibility
 * - Simplifies complex srcset images
 * - Converts video embeds to links
 * - Ensures figures/captions render properly
 */
export function processWordPressContent(content: string): string {
    let processed = content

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
        '<img$1 style="max-width: 100%; height: auto; display: block; margin: 0 auto; border-radius: 8px;">'
    )

    // Convert WordPress video embeds to clickable placeholders
    // iframe embeds (YouTube, Vimeo, etc.)
    processed = processed.replace(
        /<iframe[^>]*src="([^"]*)"[^>]*>.*?<\/iframe>/gi,
        (match, src) => {
            const videoUrl = src.replace('/embed/', '/watch?v=').replace('player.vimeo.com/video/', 'vimeo.com/')
            return `<div class="video-placeholder">
                <p style="color: #fff; margin: 0 0 12px 0;">🎬 Video</p>
                <a href="${videoUrl}" style="color: #fff;">Watch on original site &rarr;</a>
            </div>`
        }
    )

    // WordPress video blocks
    processed = processed.replace(
        /<figure class="wp-block-video"[^>]*>.*?<video[^>]*src="([^"]*)"[^>]*>.*?<\/video>.*?<\/figure>/gis,
        (match, src) => {
            return `<div class="video-placeholder">
                <p style="color: #fff; margin: 0 0 12px 0;">🎬 Video</p>
                <a href="${src}" style="color: #fff;">Watch video &rarr;</a>
            </div>`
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

    return processed
}
