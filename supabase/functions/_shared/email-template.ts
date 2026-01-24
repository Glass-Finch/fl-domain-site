/**
 * Shared Email Template Builder
 *
 * Creates consistent, branded HTML emails for all notification types.
 * Uses EMAIL_BRAND_CONFIG for colors, images, and text (no hardcoded strings).
 *
 * Based on the SummerSaveFile digest template structure:
 * - Table-based layout for email client compatibility
 * - Dark mode support via @media (prefers-color-scheme: dark)
 * - Mobile responsive via @media (max-width: 600px)
 */

import { EMAIL_BRAND_CONFIG, BrandKey } from './email-brand-config.ts'

/**
 * Options for building an email
 */
export interface EmailTemplateOptions {
    /** Brand key from EMAIL_BRAND_CONFIG.brands */
    brand: BrandKey
    /** Main email title (shown in header) */
    title: string
    /** Optional subtitle (shown below title) */
    subtitle?: string
    /** Main content HTML (inserted into body section) */
    bodyHtml: string
    /** Optional footer text override (defaults to brand's footer_text) */
    footerText?: string
    /** Optional preheader text (hidden preview text in email clients) */
    preheaderText?: string
}

/**
 * Get the from name from config
 */
export function getFromName(): string {
    return EMAIL_BRAND_CONFIG.from_name
}

/**
 * Get the from email for a specific brand
 */
export function getFromEmail(brand: BrandKey): string {
    return EMAIL_BRAND_CONFIG.brands[brand].from_email
}

/**
 * Get the subject prefix for a specific brand
 */
export function getSubjectPrefix(brand: BrandKey): string {
    return EMAIL_BRAND_CONFIG.brands[brand].subject_prefix
}

/**
 * Get the full "From" header string for a brand
 * Format: "Mail Bot <email@domain.com>"
 */
export function getFromHeader(brand: BrandKey): string {
    return `${getFromName()} <${getFromEmail(brand)}>`
}

/**
 * Build a complete HTML email using the shared template structure.
 *
 * The output matches the SummerSaveFile digest format for consistency.
 * All colors come from EMAIL_BRAND_CONFIG - no hardcoded values.
 */
export function buildEmailHtml(options: EmailTemplateOptions): string {
    const { brand, title, subtitle, bodyHtml, footerText, preheaderText } = options
    const brandConfig = EMAIL_BRAND_CONFIG.brands[brand]
    const { dark, banner_url, banner_link, footer_text } = brandConfig
    // Extract colors separately to avoid TypeScript narrowing issues with conditionals
    const colors = brandConfig.colors

    // Use provided footer or fall back to brand default
    const finalFooterText = footerText ?? footer_text

    // Build dark mode CSS rules (only if brand has dark mode colors)
    const darkModeCss = dark ? `
        @media (prefers-color-scheme: dark) {
            body, .email-wrapper { background-color: ${dark.wrapper_bg} !important; }
            .email-container { background-color: ${dark.card_bg} !important; }
            .content-text { color: ${dark.text_medium} !important; }
            .header-text { color: ${dark.text_dark} !important; }
            .muted-text { color: ${dark.text_muted} !important; }
        }
    ` : ''

    // Build banner section (only if brand has banner_url)
    // Note: All current brands have banner_url, but we support fallback for future brands
    let bannerSection: string
    if (banner_url) {
        bannerSection = `
                    <!-- Banner -->
                    <tr>
                        <td style="padding: 0; background-color: ${colors.banner_bg};">
                            ${banner_link ? `<a href="${banner_link}" style="display: block;">` : ''}
                                <img src="${banner_url}" alt="${title}" width="600" style="display: block; width: 100%; max-width: 600px; height: auto;">
                            ${banner_link ? '</a>' : ''}
                        </td>
                    </tr>
        `
    } else {
        bannerSection = `
                    <!-- Header (no banner) -->
                    <tr>
                        <td style="padding: 24px 32px; background-color: ${colors.banner_bg};">
                            <h1 class="header-text" style="margin: 0; font-size: 20px; font-weight: 600; color: ${colors.text_on_banner};">${title}</h1>
                            ${subtitle ? `<p class="muted-text" style="margin: 8px 0 0 0; font-size: 14px; color: ${colors.text_on_banner}; opacity: 0.9;">${subtitle}</p>` : ''}
                        </td>
                    </tr>
        `
    }

    // Build title section (only shown if banner exists, since no-banner puts title in header)
    const titleSection = banner_url ? `
                    <!-- Title -->
                    <tr>
                        <td style="padding: 20px 32px; background-color: ${colors.footer_bg}; border-bottom: 1px solid ${colors.border};">
                            <h1 class="header-text" style="margin: 0; font-size: 18px; font-weight: 600; color: ${colors.text_dark};">${title}</h1>
                            ${subtitle ? `<p class="muted-text" style="margin: 4px 0 0 0; font-size: 14px; color: ${colors.text_muted};">${subtitle}</p>` : ''}
                        </td>
                    </tr>
    ` : ''

    // Build preheader (hidden preview text)
    const preheaderHtml = preheaderText ? `
    <!-- Preheader (hidden preview text) -->
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">
        ${preheaderText}
    </div>
    ` : ''

    return `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="color-scheme" content="light dark">
    <title>${escapeHtml(title)}</title>
    <style>
        :root { color-scheme: light dark; }
        body {
            margin: 0 !important;
            padding: 0 !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            background-color: ${colors.wrapper_bg};
        }
        table { border-spacing: 0; border-collapse: collapse; }
        td { padding: 0; }
        img { border: 0; max-width: 100% !important; }
        a { color: ${colors.accent}; text-decoration: none; }
        ${darkModeCss}
        @media only screen and (max-width: 600px) {
            .email-container { width: 100% !important; }
            .content-cell { padding: 16px !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: ${colors.wrapper_bg};">
    ${preheaderHtml}
    <table role="presentation" class="email-wrapper" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${colors.wrapper_bg};">
        <tr>
            <td align="center" style="padding: 24px 16px;">
                <table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: ${colors.card_bg}; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                    ${bannerSection}
                    ${titleSection}
                    <!-- Body Content -->
                    <tr>
                        <td class="content-cell" style="padding: 24px 32px;">
                            ${bodyHtml}
                        </td>
                    </tr>
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 24px 32px; background-color: ${colors.footer_bg}; border-top: 1px solid ${colors.border};">
                            <p class="muted-text" style="margin: 0; font-size: 13px; color: ${colors.text_muted}; text-align: center;">
                                ${finalFooterText}
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
`.trim()
}

/**
 * Escape HTML special characters to prevent XSS
 */
export function escapeHtml(text: string): string {
    const escapeMap: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }
    return text.replace(/[&<>"']/g, char => escapeMap[char])
}

/**
 * Format a date in Pacific Time for display
 * Example: "Jan 24, 2026 at 2:30:45 PM PT"
 */
export function formatDateTime(dateStr: string): string {
    const date = new Date(dateStr)
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'America/Los_Angeles'
    }) + ' at ' + date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'America/Los_Angeles'
    }) + ' PT'
}
