// Dashboard Configuration
// Local dashboard config with settings imported from centralized source

import supabaseConfig, { DASHBOARD_CONFIG as BASE_CONFIG } from '../js/supabase-config.js';

// Re-export Supabase connection details for newsletter module
export const SUPABASE_URL = supabaseConfig.supabaseUrl;
export const SUPABASE_ANON_KEY = supabaseConfig.supabaseKey;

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
        },
        draft: {
            found: 'You have unsaved changes from {time}',
            restore: 'Restore Draft',
            discard: 'Discard',
            restored: 'Draft restored',
            discarded: 'Draft discarded',
            pipelineWarning: 'You have unsaved changes. The pipeline will run on the saved version, not your edits. Continue?'
        },
        newsletter: {
            loading: 'Loading...',
            noSubscribers: 'No subscribers yet',
            noPosts: 'No posts found',
            noSends: 'No sends yet',
            noOpens: 'No opens recorded yet',
            failedToLoad: 'Failed to load',
            enterEmail: 'Please enter an email address',
            invalidEmail: 'Please enter a valid email address',
            alreadySubscribed: 'This email is already subscribed',
            failedToAdd: 'Failed to add subscriber',
            removeConfirm: 'Remove this subscriber?',
            noRecipients: 'No subscribers to send to',
            sendConfirm: 'Send newsletter to {count} subscribers?',
            enterSubject: 'Please enter a subject line',
            setTestEmail: 'Please set a test email address in settings first',
            testSent: 'Test email sent!',
            scheduled: 'Newsletter scheduled!',
            sent: 'Newsletter sent!',
            sendFailed: 'Failed to send newsletter',
            generatingSummary: 'Generating summary...',
            regeneratingSummary: 'Regenerating summary...',
            summaryFailed: 'Failed to generate summary',
            loadingPreview: 'Loading preview...',
            previewFailed: 'Failed to load preview',
            saved: 'Saved',
            saveFailed: 'Failed to save setting',
            // Button states
            sending: 'Sending...',
            adding: 'Adding...',
            removing: 'Removing...',
            sendToAll: 'Send to All',
            sendTest: 'Send Test',
            add: 'Add',
            remove: 'Remove',
            preview: 'Preview',
            // History & stats labels
            sentBadge: 'Sent',
            scheduledStatus: 'Scheduled',
            unknownSubject: 'Unknown',
            recipients: 'recipients',
            opens: 'opens',
            clicks: 'clicks',
            // Recent activity labels
            noClicks: 'No clicks recorded yet',
            recentClicks: 'Recent Clicks',
            recentOpens: 'Recent Opens',
            // Regenerate button
            regenerate: 'Regenerate',
            // Validation
            schedulePast: 'Schedule time must be in the future',
            // Formatting fallbacks
            notAvailable: 'N/A',
            // Settings form
            savingSettings: 'Saving...',
            saveSettings: 'Save Settings',
            // Send details
            noRecipientData: 'No recipient data (older send)',
            failedLoadDetails: 'Failed to load details',
            scheduledPrefix: 'Scheduled: ',
            openedCount: 'Opened {count}x',
            notOpened: 'Not opened',
            // Notification batching
            processNotifications: 'Process Queued Notifications',
            processingBatches: 'Processing...',
            noQueuedNotifications: 'No queued notifications',
            processedEvents: 'Processed {processed} events, digest sent',
            skipped: 'Skipped',
            unknownError: 'Unknown error',
            processFailedPrefix: 'Failed to process: ',
            // Activity log
            noActivity: 'No activity found',
            noDataToExport: 'No data to export',
            exportedCsv: 'Exported to CSV'
        }
    }
};

// Make it globally available for backward compatibility
if (typeof window !== 'undefined') {
    window.DASHBOARD_CONFIG = DASHBOARD_CONFIG;
}

export default DASHBOARD_CONFIG;
export { DASHBOARD_CONFIG };