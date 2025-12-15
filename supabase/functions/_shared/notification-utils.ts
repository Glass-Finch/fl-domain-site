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
 * Format date for display (e.g., "Dec 4, 2025 at 9:45 AM")
 */
function formatDateTime(dateStr: string): string {
    const date = new Date(dateStr)
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    }) + ' at ' + date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    })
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
                from: `Newsletter <${fromEmail || 'noreply@summersavefile.com'}>`,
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
