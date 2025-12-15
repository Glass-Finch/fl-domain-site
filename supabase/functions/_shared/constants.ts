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
