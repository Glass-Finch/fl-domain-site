// Session UI Module Index
// Re-exports all session UI components

// Re-export visibility functions
export { hideAllVisualizations, showOverview, escapeHtml } from './visibility.js';

// Re-export session navigator
export { renderSessionNavigator } from './session-navigator.js';

// Re-export events table
export { renderEventsTable } from './events-table.js';

// Re-export helpers for direct use
export {
    extractCommentIdFromUrl,
    extractDomain,
    calculateSessionExtension,
    getEventTypeBadge,
    getDeviceLabelBadge,
    getConfidenceBadge
} from './session-helpers.js';
