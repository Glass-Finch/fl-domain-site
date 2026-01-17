/**
 * RSVP Utility Functions
 * Pure logic extracted for testing
 *
 * Functions accept config as parameter to support:
 * 1. Runtime config from Supabase app_settings
 * 2. Fallback to hardcoded RSVP_DEFAULTS
 * 3. Easy testing with mock config
 */

import { RSVP_DEFAULTS } from '/js/supabase-config.js';

/**
 * Calculate the wait time message based on selected date vs original date
 * @param {string} preferredDateStr - ISO date string (YYYY-MM-DD)
 * @param {Object} config - RSVP config object (defaults to RSVP_DEFAULTS)
 * @returns {Object} { isEarlier: boolean, message: string }
 */
export function calculateWaitTime(preferredDateStr, config = RSVP_DEFAULTS) {
    const MSG = config.messages;

    // Use UTC (Z suffix) to avoid timezone drift when Frank travels
    const originalDate = new Date(config.eventDate + 'T00:00:00Z');
    const selectedDate = new Date(preferredDateStr + 'T00:00:00Z');
    const diffMs = selectedDate - originalDate;
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
        // Selected date is BEFORE event date - earlier arrival!
        const daysEarlier = Math.abs(diffDays);
        let earlierTime;
        if (daysEarlier === 1) {
            earlierTime = MSG.aDayEarlier;
        } else if (daysEarlier < 7) {
            earlierTime = MSG.daysEarlier.replace('{n}', daysEarlier);
        } else {
            earlierTime = MSG.evenSooner;
        }
        return { isEarlier: true, message: earlierTime };
    } else {
        // Selected date is event date or later - countdown message
        let waitTime;
        if (diffDays === 0) {
            waitTime = MSG.aBitLonger;
        } else if (diffDays === 1) {
            waitTime = MSG.oneMoreDay;
        } else if (diffDays < 7) {
            waitTime = MSG.moreDays.replace('{n}', diffDays);
        } else if (diffDays < 10) {
            waitTime = MSG.oneMoreWeek;
        } else if (diffDays < 14) {
            waitTime = MSG.anotherWeekOrSo;
        } else if (diffDays < 18) {
            waitTime = MSG.twoMoreWeeks;
        } else if (diffDays < 24) {
            waitTime = MSG.threeMoreWeeks;
        } else {
            waitTime = MSG.aFewMoreWeeks;
        }
        return { isEarlier: false, message: waitTime };
    }
}

/**
 * Generate the full confirmation message HTML
 * @param {boolean} isYes - Whether the response was "Yes"
 * @param {string|null} preferredDateStr - ISO date string if "Need time" response
 * @param {Object} config - RSVP config object (defaults to RSVP_DEFAULTS)
 * @returns {string} HTML string for confirmation message
 */
export function generateConfirmationMessage(isYes, preferredDateStr = null, config = RSVP_DEFAULTS) {
    const MSG = config.messages;

    if (isYes) {
        return MSG.yesResponse;
    }

    const { isEarlier, message } = calculateWaitTime(preferredDateStr, config);

    if (isEarlier) {
        return MSG.earlierTemplate.replace('{time}', message);
    } else {
        return MSG.laterTemplate.replace('{time}', message);
    }
}

/**
 * Get the event date from config
 * @param {Object} config - RSVP config object (defaults to RSVP_DEFAULTS)
 * @returns {string} Event date in YYYY-MM-DD format
 */
export function getEventDate(config = RSVP_DEFAULTS) {
    return config.eventDate;
}

// Re-export RSVP_DEFAULTS for backward compatibility
export { RSVP_DEFAULTS };
