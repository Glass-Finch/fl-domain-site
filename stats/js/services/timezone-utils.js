// Timezone Utilities for Stats Dashboard
// Centralized timezone handling to avoid duplication

// Timezone abbreviation to IANA mapping
const TIMEZONE_MAP = {
    'CT': 'America/Chicago',
    'PT': 'America/Los_Angeles',
    'ET': 'America/New_York',
    'MT': 'America/Denver',
    'auto': Intl.DateTimeFormat().resolvedOptions().timeZone
};

/**
 * Get IANA timezone from abbreviation
 * @param {string} tz - Timezone abbreviation ('CT', 'PT', etc.) or IANA name
 * @returns {string} IANA timezone name
 */
export function getIANATimezone(tz) {
    return TIMEZONE_MAP[tz] || tz || 'America/Chicago';
}

/**
 * Get hour (0-23) in specified timezone
 * Handles DST correctly using Intl.DateTimeFormat
 * @param {Date|string} timestamp - Date object or ISO string
 * @param {string} timezone - 'CT', 'PT', or IANA timezone
 * @returns {number} Hour (0-23)
 */
export function getHourInTimezone(timestamp, timezone = 'CT') {
    const ianaTimezone = getIANATimezone(timezone);
    const dateObj = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;

    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: ianaTimezone,
        hour: 'numeric',
        hour12: false
    });

    const parts = formatter.formatToParts(dateObj);
    const hourPart = parts.find(p => p.type === 'hour');
    return parseInt(hourPart?.value || '0');
}

/**
 * Get date string (YYYY-MM-DD) in specified timezone
 * Handles DST correctly using Intl.DateTimeFormat
 * @param {Date|string} timestamp - Date object or ISO string
 * @param {string} timezone - 'CT', 'PT', or IANA timezone
 * @returns {string} Date string in YYYY-MM-DD format
 */
export function getDateInTimezone(timestamp, timezone = 'CT') {
    const ianaTimezone = getIANATimezone(timezone);
    const dateObj = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;

    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: ianaTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });

    const parts = formatter.formatToParts(dateObj);
    const year = parts.find(p => p.type === 'year')?.value;
    const month = parts.find(p => p.type === 'month')?.value;
    const day = parts.find(p => p.type === 'day')?.value;

    return `${year}-${month}-${day}`;
}

/**
 * Format timestamp in specified timezone with various formats
 * @param {Date|string} date - Date object or ISO string
 * @param {string} timezone - 'CT', 'PT', or IANA timezone
 * @param {string} format - 'time', 'date', 'datetime', 'full'
 * @returns {string} Formatted timestamp
 */
export function formatTimezone(date, timezone = 'CT', format = 'time') {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    const ianaTimezone = getIANATimezone(timezone);

    // Helper to extract time components in target timezone
    const getTimeComponents = () => {
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: ianaTimezone,
            hour: 'numeric',
            minute: '2-digit',
            hour12: false
        });
        const parts = formatter.formatToParts(dateObj);
        const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0');
        const minute = parts.find(p => p.type === 'minute')?.value || '00';
        return { hour, minute };
    };

    const formatTime = () => {
        const { hour, minute } = getTimeComponents();
        const ampm = hour >= 12 ? 'pm' : 'am';
        const displayHours = hour % 12 || 12;
        return `${displayHours}:${minute}${ampm}`;
    };

    switch (format) {
        case 'time':
            // Just time: "3:45pm"
            return formatTime();

        case 'date':
            // Just date: "10/9/2025"
            return dateObj.toLocaleDateString('en-US', { timeZone: ianaTimezone });

        case 'datetime':
            // Date and time: "10/9/2025, 3:45pm"
            const dateStr = dateObj.toLocaleDateString('en-US', { timeZone: ianaTimezone });
            return `${dateStr}, ${formatTime()}`;

        case 'full':
            // Full with timezone: "10/9/2025, 3:45pm CT"
            const fullDateStr = dateObj.toLocaleDateString('en-US', { timeZone: ianaTimezone });
            return `${fullDateStr}, ${formatTime()} ${timezone}`;

        default:
            return formatTime();
    }
}

/**
 * Calculate hours since a given timestamp
 * @param {Date|string} timestamp - Date object or ISO string
 * @returns {number} Hours since timestamp
 */
export function calculateHoursSince(timestamp) {
    const then = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
    const now = new Date();
    return (now - then) / (1000 * 60 * 60);
}

/**
 * Parse date/time string with timezone
 * @param {string} dateStr - Date string (e.g., "2025-01-15")
 * @param {string} timeStr - Time string (e.g., "14:30")
 * @param {string} timezone - Timezone abbreviation
 * @returns {Date} Date object
 */
export function parseTimestampWithTZ(dateStr, timeStr, timezone = 'PT') {
    const dateTimeStr = `${dateStr} ${timeStr}`;
    const date = new Date(dateTimeStr);

    if (isNaN(date.getTime())) {
        throw new Error(`Invalid date/time: ${dateTimeStr}`);
    }

    return date;
}
