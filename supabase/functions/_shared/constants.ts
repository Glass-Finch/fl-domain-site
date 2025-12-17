/**
 * Shared Constants for Edge Functions
 * Centralizes magic strings to prevent typos and improve maintainability
 */

/**
 * Newsletter/webhook event types
 */
export const EVENT_TYPES = {
    OPEN: 'open',
    CLICK: 'click',
    BOUNCE: 'bounce',
    UNSUBSCRIBE: 'unsubscribe',
    DELIVERED: 'delivered'
} as const

export type EventType = typeof EVENT_TYPES[keyof typeof EVENT_TYPES]

/**
 * Newsletter send status values
 */
export const SEND_STATUS = {
    PENDING: 'pending',
    SENT: 'sent',
    SCHEDULED: 'scheduled',
    FAILED: 'failed',
    TEST_SENT: 'test_sent'
} as const

export type SendStatus = typeof SEND_STATUS[keyof typeof SEND_STATUS]

/**
 * App settings keys (prevents typos in queries)
 */
export const CONFIG_KEYS = {
    NEWSLETTER: 'newsletter_config',
    SPORTS_BLOG: 'sports_blog_config',
    IFRAME_URLS: 'iframe_urls'
} as const

/**
 * Default values for notification emails
 * Centralized to avoid hardcoded strings in notification-utils.ts
 */
export const NOTIFICATION_DEFAULTS = {
    FROM_EMAIL: 'noreply@summersavefile.com',
    FROM_NAME: 'Mail Bot',
    BANNER_URL: 'https://summersavefile.com/assets/images/summer_save_file_banner.png',
    BANNER_LINK: 'https://www.summersavefile.com/updates',
    FOOTER_TEXT: 'This is an admin notification from your newsletter system.'
} as const
