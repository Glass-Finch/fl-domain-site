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
    PORTFOLIO_CONTACT: 'portfolio_contact_config',
    RSVP: 'rsvp_config'
} as const

/**
 * Shared email labels used across notification functions
 * Centralizes UI strings to avoid hardcoding in templates
 */
export const EMAIL_LABELS = {
    // Common metadata labels
    FROM: 'From',
    SENDER: 'Sender',
    EMAIL: 'Email',
    TIME: 'Time',
    LOCAL: 'Local',
    TIMEZONE: 'Timezone',
    EDITED: 'Edited',
    // Device/location labels
    DEVICE_LOCATION: 'Device & Location',
    IP: 'IP',
    LOCATION: 'Location',
    DEVICE: 'Device',
    SCREEN: 'Screen',
    BROWSER: 'Browser',
    OS: 'OS',
    REFERRER: 'Referrer',
    DIRECT_VISIT: 'Direct visit',
    // Message labels
    EDITED_MESSAGE: 'Edited Message',
    ORIGINAL: 'Original',
    // Generic
    UNKNOWN: 'Unknown',
    NO_EMAIL: 'No email',
    NO_EMAIL_PROVIDED: 'No email provided'
} as const

/**
 * Comment notification constants (notify-comment edge function)
 * NOTE: FROM_EMAIL and FROM_NAME moved to EMAIL_BRAND_CONFIG.brands.seahawks
 */
export const COMMENT_NOTIFICATION = {
    // Source labels shown in email
    SOURCE_MAKI: 'Maki Mode (Private)',
    SOURCE_MAQQI: 'Maqqi Mode (Contact)',
    // Self-destruct badge text (without HTML)
    SELF_DESTRUCT_BADGE: 'SELF-DESTRUCT 24H',
    // Skip response keys
    SKIP_SOFT_DELETE: 'soft_delete',
    SKIP_NO_MESSAGE_CHANGE: 'no_message_change',
    // Email titles
    TITLE_NEW: 'New Comment',
    TITLE_EDITED: 'Comment Edited',
    SUBTITLE: 'FuckTheSeahawks.com',
    // Supabase dashboard link (derived from SUPABASE_URL at runtime)
    VIEW_IN_SUPABASE: 'View in Supabase'
} as const

/**
 * Portfolio contact notification constants (notify-portfolio-contact edge function)
 * NOTE: FROM_EMAIL and FROM_NAME moved to EMAIL_BRAND_CONFIG.brands.franklisk
 */
export const PORTFOLIO_NOTIFICATION = {
    EMOJI: '📬',
    // Email titles
    TITLE: 'New Contact Form Submission',
    SUBTITLE: 'FrankLisk.com'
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
 * Check if request is from integration tests
 * Used to redirect test emails to Resend's sink address
 * Checks both email pattern and user agent for consistent detection
 */
export function isTestRequest(email?: string | null, userAgent?: string | null): boolean {
    return email?.endsWith(TEST_EMAIL.PATTERN) ||
           userAgent?.includes(TEST_EMAIL.USER_AGENT_PATTERN) ||
           false
}

/**
 * RSVP notification
 * All config and strings are stored in Supabase rsvp_config
 * FROM_EMAIL and FROM_NAME are in EMAIL_BRAND_CONFIG.brands.rsvp
 */
// No constants here - all RSVP config is in Supabase
