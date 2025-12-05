// Session UI Module - Backwards Compatibility Layer
// This file now re-exports from the session-ui/ subdirectory modules

// Re-export everything from the index
export {
    hideAllVisualizations,
    showOverview,
    escapeHtml,
    renderSessionNavigator,
    renderEventsTable,
    extractCommentIdFromUrl,
    extractDomain,
    calculateSessionExtension,
    getEventTypeBadge,
    getDeviceLabelBadge,
    getConfidenceBadge
} from './session-ui/index.js';
