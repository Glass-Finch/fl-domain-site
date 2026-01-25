// Session Detection Module
// Handles session detection and comment-to-session matching

import { DateTime } from 'https://cdn.jsdelivr.net/npm/luxon@3/build/es6/luxon.js';
import { DEVICE_CONFIG } from '../../../config/device-config.js';

// Session detection constants
export const ENHANCED_SESSION_GAP_MINUTES = 60; // Session gap set to 60 minutes (1 hour)

// Extract hostname from config URL for internal domain detection
const FRANK_URL = new URL(DEVICE_CONFIG.frank_url);
export const INTERNAL_DOMAIN = FRANK_URL.hostname;

// Extract domain from URL
export function extractDomain(url) {
    try {
        const urlObj = new URL(url);
        return urlObj.hostname;
    } catch {
        return null;
    }
}

// Normalize timestamp from CSV and convert to UTC for consistent storage
// Handles various CSV formats (MM/DD/YYYY or YYYY-MM-DD, with/without seconds)
// Converts from source timezone (CT/PT/ET/MT) to UTC for database consistency
// NOTE: Uses standard time offsets (CST/PST/EST/MST) - does NOT handle DST automatically
// For DST periods, times may be off by 1 hour. For precise DST handling, use a library like date-fns-tz
export function normalizeTimestampWithTimezone(timestampStr, sourceTimezone = 'America/Chicago') {
    if (!timestampStr) {return timestampStr;}

    // If already ISO format with timezone, return as-is
    if (timestampStr.includes('Z') || (timestampStr.includes('T') && timestampStr.match(/[+-]\d{2}:\d{2}$/))) {
        return timestampStr;
    }

    try {
        let normalized = timestampStr.trim();

        // Normalize date separators: MM/DD/YYYY → MM-DD-YYYY
        normalized = normalized.replace(/\//g, '-');

        // Check if we have seconds
        const hasSeconds = (normalized.match(/:/g) || []).length === 2;

        // Split date and time parts
        let dateTimeParts;
        if (normalized.includes(' ')) {
            dateTimeParts = normalized.split(' ');
        } else if (normalized.includes('T')) {
            dateTimeParts = normalized.split('T');
        } else {
            console.warn(`Unexpected timestamp format: ${timestampStr}`);
            return timestampStr;
        }

        if (dateTimeParts.length !== 2) {
            console.warn(`Cannot parse timestamp: ${timestampStr}`);
            return timestampStr;
        }

        let [datePart, timePart] = dateTimeParts;

        // Add seconds if missing
        if (!hasSeconds) {
            timePart += ':00';
        }

        // Convert MM-DD-YYYY to YYYY-MM-DD if needed
        const dateParts = datePart.split('-');
        if (dateParts.length === 3 && dateParts[0].length <= 2) {
            // MM-DD-YYYY format, convert to YYYY-MM-DD
            datePart = `${dateParts[2]}-${dateParts[0].padStart(2, '0')}-${dateParts[1].padStart(2, '0')}`;
        } else if (dateParts.length === 3) {
            // Already YYYY-MM-DD, ensure zero-padding
            datePart = `${dateParts[0]}-${dateParts[1].padStart(2, '0')}-${dateParts[2].padStart(2, '0')}`;
        }

        // Create a local datetime string (not yet timezone-aware)
        const localDateTime = `${datePart}T${timePart}`;

        // If source is already UTC, we're done
        if (sourceTimezone === 'UTC') {
            return `${localDateTime}.000Z`;
        }

        // Parse as local time in source timezone and convert to UTC using luxon
        // Luxon correctly handles DST automatically

        // Extract date/time components
        const match = localDateTime.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/);
        if (!match) {
            console.warn(`Invalid datetime format: ${localDateTime}`);
            return `${localDateTime}.000Z`;
        }

        const [, year, month, day, hour, minute, second] = match;
        const yearNum = parseInt(year);
        const monthNum = parseInt(month);
        const dayNum = parseInt(day);
        const hourNum = parseInt(hour);
        const minuteNum = parseInt(minute);
        const secondNum = parseInt(second);

        // Create DateTime in source timezone, then convert to UTC
        const dt = DateTime.fromObject(
            {
                year: yearNum,
                month: monthNum,
                day: dayNum,
                hour: hourNum,
                minute: minuteNum,
                second: secondNum
            },
            { zone: sourceTimezone }
        );

        if (!dt.isValid) {
            console.warn(`Invalid datetime: ${localDateTime} in ${sourceTimezone}`, dt.invalidReason);
            return `${localDateTime}.000Z`;
        }

        return dt.toUTC().toISO();

    } catch (error) {
        console.error(`Error normalizing timestamp "${timestampStr}":`, error);
        return timestampStr; // Return original on error
    }
}

// Extract post slug from URL for matching comments to posts
// Example: https://franklisk.shubadub.com/2025/09/02/life-update-for-august/comment-page-1/
//       -> "life-update-for-august"
// Handles URL encoding and emoji normalization
export function extractPostSlug(url) {
    if (!url) {return null;}
    const match = url.match(/\/(\d{4})\/(\d{2})\/(\d{2})\/([^/]+)/);
    if (!match) {return null;}

    let slug = match[4];

    // Decode URL encoding (handles %f0%9f%8e%89 -> emoji)
    try {
        slug = decodeURIComponent(slug);
    } catch {
        // If decode fails, use as-is
    }

    // Normalize: remove emojis and special chars, keep only alphanumeric and hyphens
    slug = slug.replace(/[^\w-]/g, '-');

    // Collapse multiple hyphens into one
    slug = slug.replace(/-+/g, '-');

    // Trim hyphens from start/end
    slug = slug.replace(/^-+|-+$/g, '');

    return slug.toLowerCase();
}

// Detect sessions from events
// Enhanced session detection with catmoodyisabusive.com referral, 60min gap, and tiered comment assignment
export function detectSessions(events, comments = []) {
    if (events.length === 0 && comments.length === 0) {return { events: [], comments: [] };}

    // STEP 1: Session detection for page visit events only
    const sessionizedEvents = [];
    let sessionNumber = 1;
    let lastEventTime = null;

    // Sort events by timestamp
    const sortedEvents = [...events].sort((a, b) =>
        new Date(a.timestamp) - new Date(b.timestamp)
    );

    sortedEvents.forEach(event => {
        const currentTime = new Date(event.timestamp);

        if (lastEventTime) {
            const minutesSinceLastEvent = (currentTime - lastEventTime) / (1000 * 60);

            // Start new session if:
            // 1. Gap > 60 minutes, OR
            // 2. Referral is from external domain (not franklisk.shubadub.com - indicates return visit)
            if (minutesSinceLastEvent > ENHANCED_SESSION_GAP_MINUTES) {
                sessionNumber++;
            } else if (event.referral_url) {
                const referralDomain = extractDomain(event.referral_url);
                if (referralDomain && referralDomain !== INTERNAL_DOMAIN) {
                    sessionNumber++; // External referral triggers new session
                }
            }
        }

        sessionizedEvents.push({
            ...event,
            session_number: sessionNumber
        });
        lastEventTime = currentTime;
    });

    // STEP 2: Tiered confidence comment assignment
    // Group events by session for easier matching
    const sessionsByNumber = {};
    sessionizedEvents.forEach(event => {
        const sn = event.session_number;
        if (!sessionsByNumber[sn]) {
            sessionsByNumber[sn] = [];
        }
        sessionsByNumber[sn].push(event);
    });

    // Assign each comment with confidence scoring
    const sessionizedComments = comments.map((comment, idx) => {
        const commentTime = new Date(comment.comment_timestamp);
        const commentUrl = comment.post_url;

        let bestMatch = null;
        let bestConfidence = 'none';
        let bestGapMinutes = Infinity;
        const debugInfo = {
            commentUrl,
            commentTime: commentTime.toISOString(),
            totalSessions: Object.keys(sessionsByNumber).length,
            sessionChecks: []
        };

        // OPTIMIZATION: Extract comment slug ONCE before looping through sessions
        // This handles cases where comment URL is /post-slug/comment-page-1/ vs visited URL /post-slug/
        const commentSlug = extractPostSlug(commentUrl);

        // DEBUG: Log slug extraction for problem comments (ONCE per comment, not per session)
        if (idx < 5 || commentSlug === null) {
            console.log(`[Comment #${idx + 1}] commentUrl: ${commentUrl}`);
            console.log(`[Comment #${idx + 1}] extracted commentSlug: "${commentSlug}"`);
        }

        // Search through all sessions to find the best match
        Object.keys(sessionsByNumber).forEach(sn => {
            const sessionEvents = sessionsByNumber[sn];
            const sessionStart = new Date(sessionEvents[0].timestamp);
            const sessionEnd = new Date(sessionEvents[sessionEvents.length - 1].timestamp);

            // Calculate time gap first (cheap operation)
            const gapMinutes = (commentTime - sessionEnd) / (1000 * 60);

            // EARLY EXIT #1: Skip sessions way in the future (comment before session started)
            // If comment is more than 90 minutes before session, skip entirely
            if (gapMinutes < -90) {
                return;
            }

            // Now calculate URL match (expensive operation - loops through all session events)
            const urlMatch = commentSlug && sessionEvents.some(e => {
                const visitedSlug = extractPostSlug(e.landed_url);
                const match = visitedSlug === commentSlug;

                // DEBUG: Log each comparison for first few comments
                if (idx < 5 && visitedSlug) {
                    console.log(`  [Session ${sn}] "${visitedSlug}" === "${commentSlug}" ? ${match}`);
                }

                return match;
            });

            // EARLY EXIT #2: Skip sessions outside 60-minute window
            // Comments can only be 0-60 min after session end, regardless of URL match
            if (gapMinutes > 60 || gapMinutes < -90) {
                return; // Skip this session entirely
            }

            // Also calculate if comment is WITHIN the session
            const gapFromStart = (commentTime - sessionStart) / (1000 * 60);
            const isWithinSession = commentTime >= sessionStart && commentTime <= sessionEnd;

            // DEBUG: Log confidence calculation for every 4th comment
            if (idx % 4 === 0) {
                console.log(`[Comment #${idx + 1}] [Session ${sn}] urlMatch=${urlMatch}, gapFromStart=${Math.round(gapFromStart)}min, gapFromEnd=${Math.round(gapMinutes)}min, isWithinSession=${isWithinSession}`);
            }

            // Determine confidence level
            let confidence = 'none';

            // HIGH confidence: URL match AND comment within 60 min of session start
            // Frank must visit the page before commenting (can't comment at exact start time)
            // Measured from session START (not end) so session length doesn't affect confidence
            if (urlMatch && commentTime > sessionStart && gapFromStart <= 60) {
                confidence = 'high';
            // MEDIUM confidence: URL match AND comment 60-120 min after session start
            // Frank visited the page in a previous session, then commented later
            } else if (urlMatch && commentTime > sessionStart && gapFromStart > 60 && gapFromStart <= 120) {
                confidence = 'medium';
            // LOW confidence: No URL match but close time proximity
            // Comments must be within session OR 0-60 min AFTER session end (never before session start)
            } else if (!urlMatch && (isWithinSession || (gapMinutes >= 0 && gapMinutes <= 60))) {
                confidence = 'low';
            }

            // DEBUG: Log confidence result for every 4th comment
            if (idx % 4 === 0) {
                console.log(`[Comment #${idx + 1}] [Session ${sn}] → confidence="${confidence}"`);
            }

            // Store debug info for this session check
            debugInfo.sessionChecks.push({
                session: sn,
                sessionStart: sessionStart.toISOString(),
                sessionEnd: sessionEnd.toISOString(),
                urlMatch,
                visitedUrls: sessionEvents.map(e => e.landed_url).filter(Boolean),
                gapMinutes: Math.round(gapMinutes),
                gapFromStart: Math.round(gapFromStart),
                isWithinSession,
                confidence
            });

            // Update best match based on confidence priority, then timestamp
            const confidenceRank = { high: 3, medium: 2, low: 1, none: 0 };
            const currentRank = confidenceRank[confidence];
            const bestRank = confidenceRank[bestConfidence];

            // Better match if:
            // 1. Higher confidence rank, OR
            // 2. Same confidence → prefer closest to session end (smallest absolute gap)
            if (currentRank > bestRank) {
                bestMatch = sn;
                bestConfidence = confidence;
                bestGapMinutes = gapMinutes;
                // DEBUG: Log selection updates for every 4th comment
                if (idx % 4 === 0) {
                    console.log(`[Comment #${idx + 1}] [Session ${sn}] ✓ NEW BEST (higher rank): bestConfidence="${bestConfidence}", bestMatch=${bestMatch}`);
                }
            } else if (currentRank === bestRank && currentRank > 0) {
                // For same confidence: choose closest to session end (smallest absolute gap)
                if (Math.abs(gapMinutes) < Math.abs(bestGapMinutes)) {
                    bestMatch = sn;
                    bestConfidence = confidence;
                    bestGapMinutes = gapMinutes;
                    // DEBUG: Log selection updates for every 4th comment
                    if (idx % 4 === 0) {
                        console.log(`[Comment #${idx + 1}] [Session ${sn}] ✓ NEW BEST (closer gap): bestConfidence="${bestConfidence}", bestMatch=${bestMatch}`);
                    }
                }
            }
        });

        // DEBUG: Log final assignment for every 4th comment
        if (idx % 4 === 0) {
            console.log(`[Comment #${idx + 1}] FINAL ASSIGNMENT: bestConfidence="${bestConfidence}", bestMatch=${bestMatch}, bestGap=${Math.round(bestGapMinutes)}min`);
        }

        // Log detailed info for unmatched or low-confidence comments
        if (bestConfidence === 'none' || bestConfidence === 'low') {
            console.group(`🔍 Comment #${idx + 1} - Confidence: ${bestConfidence}`);
            console.log('Comment URL:', commentUrl);
            console.log('Comment Time:', commentTime.toLocaleString());
            console.log('Comment Text:', comment.comment_text?.substring(0, 100));
            console.log('Best Match:', bestMatch ? `Session ${bestMatch}` : 'NONE');
            console.log('Best Gap:', bestGapMinutes !== Infinity ? `${Math.round(bestGapMinutes)}min` : 'N/A');

            // Show top 3 closest sessions by time
            const sortedByTime = [...debugInfo.sessionChecks]
                .sort((a, b) => Math.abs(a.gapMinutes) - Math.abs(b.gapMinutes))
                .slice(0, 3);
            console.log('Closest sessions by time:');
            sortedByTime.forEach(s => {
                console.log(`  Session ${s.session}: ${s.gapMinutes}min gap, URL match: ${s.urlMatch}, within: ${s.isWithinSession}`);
                console.log(`    Visited URLs:`, s.visitedUrls);
            });
            console.groupEnd();
        }

        return {
            ...comment,
            session_number: bestMatch ? parseInt(bestMatch) : null,
            assignment_confidence: bestConfidence,
            assignment_gap_minutes: bestMatch ? Math.round(bestGapMinutes) : null
        };
    });

    return { events: sessionizedEvents, comments: sessionizedComments };
}
