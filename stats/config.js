// Dashboard Configuration
// Local dashboard config with settings imported from centralized source

import { DASHBOARD_CONFIG as BASE_CONFIG } from '../js/supabase-config.js';

// Dashboard credentials - for local development only
// In production, use proper authentication (Supabase Auth, etc.)
const DASHBOARD_CONFIG = {
    ...BASE_CONFIG,
    credentials: {
        username: 'admin',
        password: 'franklisk2025'
    },
    // UI strings for blog management (avoids hard-coded text in JS)
    strings: {
        blog: {
            deleteConfirm: 'Are you sure you want to delete this post? This cannot be undone.',
            deleteFailed: 'Failed to delete post',
            visibilityFailed: 'Failed to update post visibility',
            saveFailed: 'Failed to save post',
            settingFailed: 'Failed to save setting',
            generateSuccess: 'Post generated successfully!',
            generateSkipped: 'Post generation skipped',
            generateFailed: 'Failed to generate post'
        },
        pipeline: {
            busy: 'Please wait for current pipeline to complete',
            background: 'Processing continues in background',
            success: 'Post updated to v',
            complete: 'Pipeline complete: v',
            failed: 'Pipeline failed. See modal for details.',
            cancelled: 'Pipeline cancelled'
        },
        status: {
            published: 'Published',
            pending: 'Pending'
        },
        version: {
            restoreConfirm: 'Restore to v{version}? This will create a new version.',
            restoreFailed: 'Failed to restore version',
            restored: 'Restored to v',
            noHistory: 'No version history',
            noDifferences: 'No differences found',
            clearButton: '× Clear',
            comparing: 'Comparing',
            withCurrent: 'with current',
            loading: 'Loading...',
            duplicate: '(Duplicate)'
        }
    }
};

console.log('Config module loaded, DASHBOARD_CONFIG:', DASHBOARD_CONFIG);

// Make it globally available for backward compatibility
if (typeof window !== 'undefined') {
    window.DASHBOARD_CONFIG = DASHBOARD_CONFIG;
    console.log('Set window.DASHBOARD_CONFIG:', window.DASHBOARD_CONFIG);
}

export default DASHBOARD_CONFIG;
export { DASHBOARD_CONFIG };