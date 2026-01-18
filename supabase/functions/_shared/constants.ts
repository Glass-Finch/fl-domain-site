/**
 * Shared Constants for Edge Functions
 * Centralizes magic strings to prevent typos and improve maintainability
 */

import { DOMAIN_CONFIG } from './domain-config.ts'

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
    IFRAME_URLS: 'iframe_urls',
    PORTFOLIO_CONTACT: 'portfolio_contact_config'
} as const

/**
 * Default values for notification emails
 * Centralized to avoid hardcoded strings in notification-utils.ts
 * Uses DOMAIN_CONFIG from generated domain-config.ts
 */
export const NOTIFICATION_DEFAULTS = {
    FROM_EMAIL: DOMAIN_CONFIG.emails.noreply,
    FROM_NAME: 'Mail Bot',
    BANNER_URL: DOMAIN_CONFIG.urls.newsletter_banner,
    BANNER_LINK: DOMAIN_CONFIG.urls.summer_blog,
    FOOTER_TEXT: 'This is an admin notification from your newsletter system.'
} as const

/**
 * Comment notification constants (notify-comment edge function)
 */
export const COMMENT_NOTIFICATION = {
    // Source labels shown in email
    SOURCE_MAKI: 'Maki Mode (Private)',
    SOURCE_MAQQI: 'Maqqi Mode (Contact)',
    // Self-destruct badge text (without HTML)
    SELF_DESTRUCT_BADGE: 'SELF-DESTRUCT 24H',
    // Subject emoji prefixes
    EMOJI_MAKI: '💬',
    EMOJI_MAQQI: '📧',
    EMOJI_EDIT: '✏️',
    // Skip response keys
    SKIP_SOFT_DELETE: 'soft_delete',
    SKIP_NO_MESSAGE_CHANGE: 'no_message_change',
    // From address (from centralized config)
    FROM_EMAIL: DOMAIN_CONFIG.emails.notify,
    FROM_NAME: 'FuckTheSeahawks'
} as const

/**
 * Portfolio contact notification constants (notify-portfolio-contact edge function)
 */
export const PORTFOLIO_NOTIFICATION = {
    EMOJI: '📬',
    FROM_EMAIL: DOMAIN_CONFIG.emails.frank_summer,
    FROM_NAME: 'FrankLisk.com Contact Form'
} as const

/**
 * Portfolio reply constants (reply-portfolio-contact edge function)
 */
export const PORTFOLIO_REPLY = {
    DEFAULT_FROM_EMAIL: DOMAIN_CONFIG.emails.contact,
    DEFAULT_FROM_NAME: 'Frank Lisk',
    SUBJECT_PREFIX: 'Re: Your message on FrankLisk.com'
} as const

/**
 * Test email detection and sink address
 * Used to redirect integration test emails away from real inbox
 */
export const TEST_EMAIL = {
    PATTERN: '@test.local',
    USER_AGENT_PATTERN: 'Vitest',
    SINK_ADDRESS: 'delivered@resend.dev'
} as const

/**
 * RSVP notification constants (notify-rsvp edge function)
 * Yu-Gi-Oh themed slumber party invitation responses
 */
export const RSVP_NOTIFICATION = {
    EMOJI_YES: '🎉',
    EMOJI_NEED_TIME: '🤔',
    FROM_EMAIL: DOMAIN_CONFIG.emails.frank_summer,
    FROM_NAME: 'RSVP Bot',
    RECIPIENT: 'makijurowski@gmail.com',
    // Raw date values (ISO format)
    DEADLINE: '2026-01-22',
    EVENT_DATE: '2026-02-03',
    // Display strings for email templates
    DISPLAY_DATE: 'February 3rd, 2026',
    DISPLAY_DEADLINE: 'January 22nd',
    DISPLAY_LOCATION: 'Vashon, WA'
} as const
