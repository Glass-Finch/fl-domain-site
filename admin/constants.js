/**
 * Admin Dashboard Constants
 * All user-facing strings and configuration values
 */

// Auth
export const AUTH = {
    PASSWORD_HINT: 'our goddess',
    SESSION_DURATION_MS: 24 * 60 * 60 * 1000, // 24 hours
    MESSAGES: {
        CHECKING_DEVICE: 'Checking device...',
        DEVICE_RECOGNIZED: 'Device recognized',
        SESSION_VALID: 'Session valid',
        ENTER_PASSWORD: 'Enter password to continue',
        INCORRECT_PASSWORD: 'Incorrect password',
        CHECKING: 'Checking...',
        SIGN_IN: 'Sign In'
    }
};

// Status bar
export const STATUS = {
    SAVING: 'Saving draft...',
    SAVED: 'Draft saved',
    ERROR: 'Error',
    FAILED_TO_SAVE: 'Failed to save',
    OFFLINE: 'Offline - using cached data',
    RESTORING: 'Restoring unsaved changes...',
    PUBLISH_HINT: 'Click Publish to make changes live'
};

// Info tooltips for technical fields
export const TOOLTIPS = {
    CANONICAL_URL: "The 'official' URL for this page. Tells Google which version to show in search results if your site is accessible from multiple URLs.",
    OPEN_GRAPH: "Controls how your site looks when shared on Facebook, LinkedIn, iMessage, etc. The preview card people see.",
    OG_TITLE: "The bold headline shown in social media previews when someone shares your link.",
    OG_DESCRIPTION: "The short text shown below the title in social media previews.",
    OG_SITE_NAME: "Your website's name as it appears in social previews (e.g. 'Frank Lisk').",
    OG_TYPE: "What kind of content this is. Use 'website' for a personal site or portfolio."
};

// Tab descriptions
export const TAB_DESCRIPTIONS = {
    NAV: "The menu links in the top-right corner. 'Private Links' only appear when you're viewing from your own device.",
    INTRO: "The first thing visitors see. Your name, main headline, and call-to-action button.",
    ABOUT: "Your resume: work history, education, skills, and projects. This is what potential clients or employers see.",
    SOCIAL: "Links to your social media profiles. These appear at the bottom of the page so visitors can follow you.",
    CONTACT: "Contact form submissions from your website.",
    FOOTER: "The copyright notice at the very bottom of the page, plus who gets notified when someone fills out your contact form.",
    SEO: "How your site appears in Google search results and when shared on social media. These don't show on the page itself, but help people find you."
};

// Local storage keys
export const STORAGE_KEYS = {
    SESSION: 'admin_session',
    CONFIG_BACKUP: 'fl-admin-config-backup'
};

// Timing
export const TIMING = {
    SAVE_DELAY_MS: 1500,
    PREVIEW_DEBOUNCE_MS: 300,
    STATUS_HIDE_DELAY_MS: 2000,
    DEPLOY_RESET_DELAY_MS: 3000
};

// Visibility toggles
export const VISIBILITY = {
    ABOUT_LABEL: 'Show About Section',
    ABOUT_HINT: 'When off, the About section and its nav link are hidden from visitors',
    CONTACT_LABEL: 'Show Contact Form',
    CONTACT_HINT: 'When off, the contact form and its nav link are hidden',
    SOCIAL_LABEL: 'Show Social Links',
    SOCIAL_HINT: 'When off, the social links section is hidden',
    SEARCH_ENGINES_LABEL: 'Visible to Search Engines',
    SEARCH_ENGINES_HINT: 'When off, asks Google and AI crawlers not to index your site'
};
