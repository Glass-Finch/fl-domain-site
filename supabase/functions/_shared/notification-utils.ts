/**
 * Shared Notification Utilities
 * Used by track-open and newsletter-webhook edge functions
 */

import {
    getFromName,
    getFromEmail,
    getSubjectPrefix,
    formatDateTime
} from './email-template.ts'
import { EMAIL_BRAND_CONFIG } from './email-brand-config.ts'

export interface SendDetails {
    subject: string
    sent_at: string
    recipient_count: number
    post_id: number
    blog_posts?: { title: string }
}

export interface ClickInfo {
    email: string
    url?: string
}

export interface DigestItem {
    email: string
    eventType: 'open' | 'click'
    eventTime?: string  // ISO timestamp of when the event actually happened
    url?: string
    sendDetails?: SendDetails | null
}

/**
 * Format relative time (e.g., "3 hours ago")
 */
function formatTimeSince(sentAt: string): string {
    const sent = new Date(sentAt)
    const now = new Date()
    const diffMs = now.getTime() - sent.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''}`
    if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? 's' : ''}`
    if (diffMins > 0) return `${diffMins} minute${diffMins > 1 ? 's' : ''}`
    return 'just now'
}

/**
 * Format time only in Pacific Time (e.g., "4:07:30 AM PT")
 */
function formatTimeOnly(dateStr: string): string {
    const date = new Date(dateStr)
    return date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        timeZone: 'America/Los_Angeles'
    }) + ' PT'
}

/**
 * Parse utm_content from URL and return a human-readable label
 * NOTE: This function is duplicated in stats/js/newsletter.js for frontend use.
 * Keep both in sync when modifying.
 */
function parseUtmContent(url: string | undefined): string | null {
    if (!url) return null
    try {
        const urlObj = new URL(url)
        const utmContent = urlObj.searchParams.get('utm_content')
        if (utmContent) {
            const labels: Record<string, string> = {
                'banner': 'Banner',
                'read_more': 'Read More',
                'unsubscribe': 'Unsubscribe',
                'video_youtube': 'YouTube',
                'video_vimeo': 'Vimeo',
                'video_videopress': 'VideoPress',
                'video_selfhosted': 'Video',
                'video_other': 'Video',
                'inline': 'Link'
            }
            return labels[utmContent] || utmContent
        }
    } catch {
        // Invalid URL, return null
    }
    return null
}

/**
 * Send email via Resend API (shared helper to avoid code duplication)
 */
async function sendViaResend(
    apiKey: string,
    payload: { from: string; to: string; subject: string; html: string },
    logPrefix: string
): Promise<{ success: boolean; error?: string; response?: any }> {
    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        })

        const responseText = await response.text()
        let responseData
        try {
            responseData = JSON.parse(responseText)
        } catch {
            responseData = responseText
        }

        if (!response.ok) {
            console.error(`Resend ${logPrefix} error:`, responseText)
            return { success: false, error: responseText }
        } else {
            console.log(`${logPrefix} sent to`, payload.to)
            return { success: true, response: responseData }
        }
    } catch (error) {
        console.error(`Failed to send ${logPrefix}:`, error)
        return { success: false, error: String(error) }
    }
}

/**
 * Send notification email via Resend for opens or clicks
 */
export async function sendNotification(
    apiKey: string,
    toEmail: string,
    eventType: 'open' | 'click',
    emails: string[],
    fromEmail?: string,
    sendDetails?: SendDetails | null,
    clickInfos?: ClickInfo[]
): Promise<{ success: boolean; error?: string; response?: any }> {
    const uniqueEmails = [...new Set(emails)]
    const now = new Date()

    // Get brand config (summersavefile for newsletter notifications)
    const brand = EMAIL_BRAND_CONFIG.brands.summersavefile
    const { colors } = brand

    // Build subject and header text
    const postTitle = sendDetails?.blog_posts?.title || sendDetails?.subject || 'your newsletter'
    const timeSince = sendDetails?.sent_at ? formatTimeSince(sendDetails.sent_at) : null
    const sentDate = sendDetails?.sent_at ? formatDateTime(sendDetails.sent_at) : null
    const eventDate = formatDateTime(now.toISOString())

    let itemsHtml: string
    let subjectLine: string
    let headerEmoji: string
    let headerText: string

    if (eventType === 'click' && clickInfos) {
        headerEmoji = '🔗'
        headerText = `${clickInfos.length} Click${clickInfos.length > 1 ? 's' : ''}`
        subjectLine = `${getSubjectPrefix('summersavefile')} ${clickInfos[0].email} clicked a link`

        itemsHtml = clickInfos.map(click => `
            <div class="item">
                <div class="item-email">${click.email}</div>
                <div class="item-detail">Clicked: <a href="${click.url}">${click.url?.substring(0, 60)}${(click.url?.length || 0) > 60 ? '...' : ''}</a></div>
                <div class="item-detail">${eventDate}</div>
            </div>
        `).join('')
    } else {
        headerEmoji = '📬'
        headerText = `${uniqueEmails.length}/${sendDetails?.recipient_count || '?'} Open${uniqueEmails.length > 1 ? 's' : ''}`
        subjectLine = timeSince
            ? `${getSubjectPrefix('summersavefile')} ${uniqueEmails[0]} read your email`
            : `${getSubjectPrefix('summersavefile')} ${uniqueEmails.length} open${uniqueEmails.length !== 1 ? 's' : ''}`

        itemsHtml = uniqueEmails.map(email => {
            const timeText = timeSince ? ` read your email ${timeSince} after it was sent` : ''
            return `
                <div class="item">
                    <div class="item-email">${email}${timeText}</div>
                    ${sentDate ? `<div class="item-detail">Sent on ${sentDate}</div>` : ''}
                    <div class="item-detail">Read on ${eventDate}</div>
                </div>
            `
        }).join('')
    }

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 16px; background: ${colors.wrapper_bg}; }
        .card { background: ${colors.card_bg}; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .header { font-size: 18px; font-weight: 600; margin-bottom: 8px; color: ${colors.text_dark}; }
        .subheader { font-size: 14px; color: ${colors.text_muted}; margin-bottom: 16px; }
        .item { padding: 12px 0; border-bottom: 1px solid ${colors.border}; }
        .item:last-child { border-bottom: none; }
        .item-email { font-size: 14px; font-weight: 500; margin-bottom: 4px; color: ${colors.text_dark}; }
        .item-detail { font-size: 12px; color: ${colors.text_muted}; margin-left: 16px; }
        .item-detail a { color: ${colors.accent}; }
        .stats { margin-top: 16px; padding-top: 12px; border-top: 1px solid ${colors.border}; font-size: 12px; color: ${colors.text_muted}; }
    </style>
</head>
<body>
    <div class="card">
        <div class="header">${headerEmoji} ${headerText}</div>
        <div class="subheader">${postTitle}</div>
        ${itemsHtml}
        ${sendDetails ? `
        <div class="stats">
            Subject: ${sendDetails.subject}<br>
            Sent to ${sendDetails.recipient_count} recipients on ${sentDate}
        </div>
        ` : ''}
    </div>
</body>
</html>
`.trim()

    return sendViaResend(apiKey, {
        from: `${getFromName()} <${fromEmail || getFromEmail('summersavefile')}>`,
        to: toEmail,
        subject: subjectLine,
        html: emailHtml
    }, `${eventType} notification`)
}

/**
 * Send a consolidated digest email with all events
 * Uses same styling as newsletter emails (banner, card, etc.)
 */
export async function sendDigest(
    apiKey: string,
    toEmail: string,
    items: DigestItem[],
    fromEmail?: string,
    bannerUrl?: string
): Promise<{ success: boolean; error?: string; response?: any }> {
    if (items.length === 0) {
        return { success: true }
    }

    const opens = items.filter(i => i.eventType === 'open')
    const clicks = items.filter(i => i.eventType === 'click')

    // Build subject with standardized prefix from config
    const subjectLine = `${getSubjectPrefix('summersavefile')} ${opens.length} open${opens.length !== 1 ? 's' : ''}${clicks.length > 0 ? `, ${clicks.length} click${clicks.length !== 1 ? 's' : ''}` : ''}`

    // Build items HTML grouped by newsletter → email → events (no repeating emails)
    interface EventItem { type: 'open' | 'click'; time?: string; url?: string }
    interface EmailGroup { events: EventItem[] }
    interface NewsletterGroup { details: SendDetails | null; emails: Map<string, EmailGroup> }
    const sendGroups = new Map<string, NewsletterGroup>()

    for (const item of items) {
        const key = item.sendDetails?.subject || 'Unknown Newsletter'
        if (!sendGroups.has(key)) {
            sendGroups.set(key, { details: item.sendDetails || null, emails: new Map() })
        }
        const newsletter = sendGroups.get(key)!

        if (!newsletter.emails.has(item.email)) {
            newsletter.emails.set(item.email, { events: [] })
        }
        const emailGroup = newsletter.emails.get(item.email)!

        emailGroup.events.push({
            type: item.eventType,
            time: item.eventTime,
            url: item.eventType === 'click' ? item.url : undefined
        })
    }

    // Sort events by time within each email group
    for (const [, newsletter] of sendGroups) {
        for (const [, emailGroup] of newsletter.emails) {
            emailGroup.events.sort((a, b) => {
                if (!a.time || !b.time) return 0
                return new Date(a.time).getTime() - new Date(b.time).getTime()
            })
        }
    }

    // Get brand config for SummerSaveFile (all colors/URLs from Supabase config)
    const brand = EMAIL_BRAND_CONFIG.brands.summersavefile
    const { colors, dark } = brand

    // Build newsletter sections using config colors
    let sectionsHtml = ''
    for (const [subject, newsletter] of sendGroups) {
        const sentDate = newsletter.details?.sent_at ? formatDateTime(newsletter.details.sent_at) : null
        const recipientCount = newsletter.details?.recipient_count || '?'

        sectionsHtml += `
                                    <tr>
                                        <td style="padding: 24px 32px; border-bottom: 1px solid ${colors.border};">
                                            <p style="margin: 0 0 4px 0; font-size: 16px; font-weight: 600; color: ${colors.text_dark};">${subject}</p>
                                            ${sentDate ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: ${colors.text_muted};">Sent ${sentDate} to ${recipientCount} subscribers</p>` : ''}
        `

        // List each email with their events nested below
        for (const [email, emailGroup] of newsletter.emails) {
            sectionsHtml += `
                                            <p style="margin: 16px 0 8px 0; font-size: 14px; font-weight: 600; color: ${colors.text_medium};">${email}</p>
            `

            for (const event of emailGroup.events) {
                const timeStr = event.time ? formatTimeOnly(event.time) : ''

                if (event.type === 'open') {
                    sectionsHtml += `
                                            <p style="margin: 0 0 4px 0; padding-left: 16px; font-size: 13px; color: ${colors.text_muted};">• ${timeStr} <span style="color: ${colors.text_muted};">(open)</span></p>
                    `
                } else {
                    // Parse UTM content for click label
                    const clickLabel = parseUtmContent(event.url) || 'click'
                    sectionsHtml += `
                                            <p style="margin: 0 0 4px 0; padding-left: 16px; font-size: 13px; color: ${colors.text_muted};">• ${timeStr} — <span style="color: ${colors.accent}; font-weight: 500;">${clickLabel}</span></p>
                    `
                }
            }
        }

        sectionsHtml += `
                                        </td>
                                    </tr>
        `
    }

    // Get banner URLs from brand config (bannerUrl param overrides config)
    const bannerImageUrl = bannerUrl || brand.banner_url
    const bannerLink = brand.banner_link
    const footerText = brand.footer_text

    // Build dark mode CSS (only if brand has dark config)
    const darkModeCss = dark ? `
        @media (prefers-color-scheme: dark) {
            body, .email-wrapper { background-color: ${dark.wrapper_bg} !important; }
            .email-container { background-color: ${dark.card_bg} !important; }
            .content-text { color: ${dark.text_medium} !important; }
            .header-text { color: ${dark.text_dark} !important; }
            .muted-text { color: ${dark.text_muted} !important; }
        }
    ` : ''

    const emailHtml = `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="color-scheme" content="light dark">
    <title>Newsletter Activity Digest</title>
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
    <table role="presentation" class="email-wrapper" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${colors.wrapper_bg};">
        <tr>
            <td align="center" style="padding: 24px 16px;">
                <table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: ${colors.card_bg}; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                    <!-- Banner -->
                    <tr>
                        <td style="padding: 0; background-color: ${colors.banner_bg};">
                            <a href="${bannerLink}" style="display: block;">
                                <img src="${bannerImageUrl}" alt="Summer Save File" width="600" style="display: block; width: 100%; max-width: 600px; height: auto;">
                            </a>
                        </td>
                    </tr>
                    <!-- Summary -->
                    <tr>
                        <td style="padding: 20px 32px; background-color: ${colors.footer_bg}; border-bottom: 1px solid ${colors.border};">
                            <p class="muted-text" style="margin: 0; font-size: 14px; color: ${colors.text_muted};">
                                ${opens.length} open${opens.length !== 1 ? 's' : ''}${clicks.length > 0 ? `, ${clicks.length} click${clicks.length !== 1 ? 's' : ''}` : ''} • ${formatDateTime(new Date().toISOString())}
                            </p>
                        </td>
                    </tr>
                    <!-- Newsletter Sections -->
                    ${sectionsHtml}
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 24px 32px; background-color: ${colors.footer_bg}; border-top: 1px solid ${colors.border};">
                            <p class="muted-text" style="margin: 0; font-size: 13px; color: ${colors.text_muted}; text-align: center;">
                                ${footerText}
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

    return sendViaResend(apiKey, {
        from: `${getFromName()} <${fromEmail || getFromEmail('summersavefile')}>`,
        to: toEmail,
        subject: subjectLine,
        html: emailHtml
    }, 'Digest notification')
}
