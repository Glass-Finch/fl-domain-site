/**
 * Shared Notification Utilities
 * Used by track-open and newsletter-webhook edge functions
 */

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
 * Format date for display in Pacific Time (e.g., "Dec 4, 2025 at 9:45 AM PT")
 */
function formatDateTime(dateStr: string): string {
    const date = new Date(dateStr)
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'America/Los_Angeles'
    }) + ' at ' + date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'America/Los_Angeles'
    }) + ' PT'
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
        subjectLine = `🔗 ${clickInfos[0].email} clicked a link in your newsletter`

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
            ? `📬 ${uniqueEmails[0]} read your email ${timeSince} after it was sent`
            : `📬 Newsletter opened by ${uniqueEmails.length} subscriber(s)`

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
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 16px; background: #f5f5f5; }
        .card { background: white; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .header { font-size: 18px; font-weight: 600; margin-bottom: 8px; }
        .subheader { font-size: 14px; color: #666; margin-bottom: 16px; }
        .item { padding: 12px 0; border-bottom: 1px solid #eee; }
        .item:last-child { border-bottom: none; }
        .item-email { font-size: 14px; font-weight: 500; margin-bottom: 4px; }
        .item-detail { font-size: 12px; color: #888; margin-left: 16px; }
        .item-detail a { color: #4F46E5; }
        .stats { margin-top: 16px; padding-top: 12px; border-top: 1px solid #eee; font-size: 12px; color: #888; }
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

    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: `Mail Bot <${fromEmail || 'noreply@summersavefile.com'}>`,
                to: toEmail,
                subject: subjectLine,
                html: emailHtml
            })
        })

        const responseText = await response.text()
        let responseData
        try {
            responseData = JSON.parse(responseText)
        } catch {
            responseData = responseText
        }

        if (!response.ok) {
            console.error('Resend notification error:', responseText)
            return { success: false, error: responseText }
        } else {
            console.log(`${eventType} notification sent to`, toEmail)
            return { success: true, response: responseData }
        }
    } catch (error) {
        console.error('Failed to send notification:', error)
        return { success: false, error: String(error) }
    }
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

    const subjectLine = `Summer Save File: ${opens.length} open${opens.length !== 1 ? 's' : ''}${clicks.length > 0 ? `, ${clicks.length} click${clicks.length !== 1 ? 's' : ''}` : ''}`

    // Build items HTML grouped by newsletter (priority: newsletter → who → time)
    interface OpenItem { email: string; time?: string }
    interface ClickItem { email: string; url?: string; time?: string }
    const sendGroups = new Map<string, { details: SendDetails | null; opens: OpenItem[]; clicks: ClickItem[] }>()

    for (const item of items) {
        const key = item.sendDetails?.subject || 'Unknown Newsletter'
        if (!sendGroups.has(key)) {
            sendGroups.set(key, { details: item.sendDetails || null, opens: [], clicks: [] })
        }
        const group = sendGroups.get(key)!
        if (item.eventType === 'open') {
            group.opens.push({ email: item.email, time: item.eventTime })
        } else {
            group.clicks.push({ email: item.email, url: item.url, time: item.eventTime })
        }
    }

    // Build newsletter sections
    let sectionsHtml = ''
    for (const [subject, group] of sendGroups) {
        const sentDate = group.details?.sent_at ? formatDateTime(group.details.sent_at) : null
        const recipientCount = group.details?.recipient_count || '?'

        sectionsHtml += `
                                    <tr>
                                        <td style="padding: 24px 32px; border-bottom: 1px solid #e5e7eb;">
                                            <p style="margin: 0 0 4px 0; font-size: 16px; font-weight: 600; color: #111827;">${subject}</p>
                                            ${sentDate ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: #6b7280;">Sent ${sentDate} to ${recipientCount} subscribers</p>` : ''}
        `

        // Only show labels if we have both opens AND clicks (otherwise redundant with summary)
        const showLabels = group.opens.length > 0 && group.clicks.length > 0

        if (group.opens.length > 0) {
            if (showLabels) {
                sectionsHtml += `
                                            <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px;">Opens</p>
                `
            }
            for (const open of group.opens) {
                const timeStr = open.time ? formatDateTime(open.time) : ''
                sectionsHtml += `
                                            <p style="margin: 0 0 4px 0; font-size: 14px; color: #374151;">${open.email}${timeStr ? ` <span style="color: #9ca3af;">• ${timeStr}</span>` : ''}</p>
                `
            }
        }

        if (group.clicks.length > 0) {
            if (showLabels) {
                sectionsHtml += `
                                            <p style="margin: 16px 0 8px 0; font-size: 12px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px;">Clicks</p>
                `
            }
            for (const click of group.clicks) {
                const timeStr = click.time ? formatDateTime(click.time) : ''
                const urlDisplay = click.url ? click.url.replace(/^https?:\/\//, '').substring(0, 50) + (click.url.length > 50 ? '...' : '') : ''
                sectionsHtml += `
                                            <p style="margin: 0 0 4px 0; font-size: 14px; color: #374151;">
                                                ${click.email}${timeStr ? ` <span style="color: #9ca3af;">• ${timeStr}</span>` : ''}
                                                ${click.url ? `<br><a href="${click.url}" style="color: #4F46E5; font-size: 13px;">→ ${urlDisplay}</a>` : ''}
                                            </p>
                `
            }
        }

        sectionsHtml += `
                                        </td>
                                    </tr>
        `
    }

    // Use same banner as newsletter emails
    const bannerImageUrl = bannerUrl || 'https://summersavefile.com/assets/images/summer_save_file_banner.png'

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
            background-color: #f4f4f5;
        }
        table { border-spacing: 0; border-collapse: collapse; }
        td { padding: 0; }
        img { border: 0; max-width: 100% !important; }
        a { color: #4F46E5; text-decoration: none; }
        @media (prefers-color-scheme: dark) {
            body, .email-wrapper { background-color: #1f2937 !important; }
            .email-container { background-color: #111827 !important; }
            .content-text { color: #e5e7eb !important; }
            .header-text { color: #f9fafb !important; }
            .muted-text { color: #9ca3af !important; }
        }
        @media only screen and (max-width: 600px) {
            .email-container { width: 100% !important; }
            .content-cell { padding: 16px !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5;">
    <table role="presentation" class="email-wrapper" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5;">
        <tr>
            <td align="center" style="padding: 24px 16px;">
                <table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                    <!-- Banner -->
                    <tr>
                        <td style="padding: 0; background-color: #CAC4F8;">
                            <a href="https://www.summersavefile.com/updates" style="display: block;">
                                <img src="${bannerImageUrl}" alt="Summer Save File" width="600" style="display: block; width: 100%; max-width: 600px; height: auto;">
                            </a>
                        </td>
                    </tr>
                    <!-- Summary -->
                    <tr>
                        <td style="padding: 20px 32px; background-color: #f9fafb; border-bottom: 1px solid #e5e7eb;">
                            <p class="muted-text" style="margin: 0; font-size: 14px; color: #6b7280;">
                                ${opens.length} open${opens.length !== 1 ? 's' : ''}${clicks.length > 0 ? `, ${clicks.length} click${clicks.length !== 1 ? 's' : ''}` : ''} • ${formatDateTime(new Date().toISOString())}
                            </p>
                        </td>
                    </tr>
                    <!-- Newsletter Sections -->
                    ${sectionsHtml}
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 24px 32px; background-color: #f9fafb; border-top: 1px solid #e5e7eb;">
                            <p class="muted-text" style="margin: 0; font-size: 13px; color: #6b7280; text-align: center;">
                                This is an admin notification from your newsletter system.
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

    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: `Mail Bot <${fromEmail || 'noreply@summersavefile.com'}>`,
                to: toEmail,
                subject: subjectLine,
                html: emailHtml
            })
        })

        const responseText = await response.text()
        let responseData
        try {
            responseData = JSON.parse(responseText)
        } catch {
            responseData = responseText
        }

        if (!response.ok) {
            console.error('Resend digest error:', responseText)
            return { success: false, error: responseText }
        } else {
            console.log('Digest notification sent to', toEmail)
            return { success: true, response: responseData }
        }
    } catch (error) {
        console.error('Failed to send digest:', error)
        return { success: false, error: String(error) }
    }
}
