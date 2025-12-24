/**
 * Newsletter Management Module
 * Handles subscriber management, post preview, and sending via SendGrid
 */

import { SUPABASE_URL, SUPABASE_ANON_KEY } from '/stats/config.js';
import DASHBOARD_CONFIG from '/stats/config.js';
import { DOMUtils } from '../../shared/utils.js';
import supabaseConfig from '../../js/supabase-config.js';
import { getBlockedEmails } from './utils.js';

// Use shared escapeHtml utility
const escapeHtml = (text) => text ? DOMUtils.escapeHtml(text) : '';

/**
 * Apply email blocklist filter to a REST API URL
 * @param {string} url - The base URL
 * @param {string} emailField - The email field name (default: 'email')
 * @param {string[]} blockedList - Optional blocked emails array for testing (defaults to getBlockedEmails())
 * @returns {string} - URL with blocklist filter applied
 */
function applyEmailBlocklist(url, emailField = 'email', blockedList = null) {
    const blocked = blockedList !== null ? blockedList : getBlockedEmails();
    if (blocked.length > 0) {
        const separator = url.includes('?') ? '&' : '?';
        // PostgREST format: email=not.in.("email1","email2")
        return `${url}${separator}${emailField}=not.in.("${blocked.join('","')}")`;
    }
    return url;
}

// UI strings from config
const STRINGS = DASHBOARD_CONFIG.strings.newsletter;

// Field mappings for settings form (DOM element ID -> config key)
const SETTINGS_FIELD_MAP = {
    'newsletterFromName': 'from_name',
    'newsletterFromEmail': 'from_email',
    'newsletterReplyTo': 'reply_to',
    'newsletterTestEmail': 'test_email',
    'newsletterNotificationEmail': 'notification_email',
    'newsletterSubjectPrefix': 'subject_prefix',
    'newsletterPreheader': 'default_preheader',
    'newsletterNotificationTagline': 'notification_tagline',
    'newsletterDefaultIntro': 'default_intro_text',
    'newsletterMinWords': 'summary_min_words',
    'newsletterMaxWords': 'summary_max_words',
    'newsletterSummaryPrompt': 'summary_prompt'
};

/**
 * Create consistent status HTML for loading/error/empty states
 * @param {string} message - Message to display
 * @param {'muted'|'error'} type - Style type
 */
function createStatusHtml(message, type = 'muted') {
    const colorClass = type === 'error' ? 'text-red-500' : 'text-dark-muted';
    return `<div class="text-sm ${colorClass} text-center py-4">${message}</div>`;
}

// Safe toast wrapper (football-blog.js may not be loaded yet)
function showToast(message, type) {
    if (window.showToast && typeof window.showToast === 'function') {
        window.showToast(message, type);
    } else {
        console.log(`[${type}] ${message}`);
    }
}

/**
 * Get headers for Supabase API calls with authenticated session
 * @param {boolean} isEdgeFunction - If true, omit apikey (edge functions use Authorization only)
 */
async function getSupabaseHeaders(isEdgeFunction = false) {
    // Get session token for authenticated requests (RLS requires this)
    let token = SUPABASE_ANON_KEY;
    try {
        const supabase = await supabaseConfig.getClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
            token = session.access_token;
        }
    } catch (e) {
        console.warn('Could not get session, using anon key:', e);
    }

    return isEdgeFunction ? {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    } : {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
}

/**
 * Set button to loading state and return restore function
 * @param {string} selector - CSS selector for the button
 * @param {string} loadingText - Text to show while loading
 * @returns {{ btn: HTMLElement|null, restore: Function }}
 */
function setButtonLoading(selector, loadingText) {
    const btn = document.querySelector(selector);
    if (!btn) return { btn: null, restore: () => {} };
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = loadingText;
    return {
        btn,
        restore: () => { btn.disabled = false; btn.textContent = originalText; }
    };
}

/**
 * Throw an error if response is not ok
 * @param {Response} response - Fetch response
 * @param {string} [context] - Optional context for error message
 */
async function throwIfNotOk(response, context = '') {
    if (!response.ok) {
        let errorMsg = `HTTP ${response.status}`;
        try {
            const error = await response.json();
            errorMsg = error.message || error.error || errorMsg;
        } catch {
            // Response wasn't JSON, use status code
        }
        throw new Error(context ? `${context}: ${errorMsg}` : errorMsg);
    }
}

/**
 * Safely format a date string, returning fallback if invalid
 * @param {string|null} dateString - ISO date string
 * @param {boolean} includeTime - Include time in output
 * @returns {string}
 */
export function formatDate(dateString, includeTime = false) {
    if (!dateString) return STRINGS.notAvailable;
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return STRINGS.notAvailable;
    return includeTime ? date.toLocaleString() : date.toLocaleDateString();
}

// State
let newsletterConfig = {};
let subscribers = [];
let posts = [];
let postSendStatus = {}; // Map of post_id -> { sent_at, status }
let sendHistory = [];
let currentPreviewPost = null;
let currentPreviewFormat = 'full';
let currentPreviewTheme = 'light';
let cachedSummary = null;
let cachedPreviewHtml = null; // Store original HTML for theme switching
let recentOpens = [];
let recentClicks = [];
let previewAbortController = null; // For canceling stale preview requests
let realtimeChannel = null; // Realtime subscription for live updates (#346)
let scheduledSendPoller = null; // Polling for scheduled send status updates (#346)

/**
 * Initialize newsletter module
 */
export async function init() {
    // Load config first - other functions depend on newsletterConfig
    await loadConfig();
    await Promise.all([
        loadSubscribers(),
        loadPosts(),
        loadSendHistory(),
        loadRecentOpens(),
        loadRecentClicks(),
        loadActivityLog()
    ]);

    // Set up realtime subscriptions for live updates (#346)
    setupNewsletterRealtime();

    // Start polling for scheduled sends (#346)
    startScheduledSendPolling();
}

/**
 * Set up Supabase realtime subscriptions for newsletter tables (#346)
 * Subscribes to changes on newsletter_sends, newsletter_opens, newsletter_clicks
 * to update the dashboard without manual refresh.
 */
async function setupNewsletterRealtime() {
    try {
        const supabase = await supabaseConfig.getClient();

        // Unsubscribe from existing channel if any
        if (realtimeChannel) {
            supabase.removeChannel(realtimeChannel);
        }

        realtimeChannel = supabase
            .channel('newsletter_dashboard')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'newsletter_sends' },
                () => {
                    console.log('Realtime: newsletter_sends changed');
                    loadSendHistory();
                    loadPosts(); // Update sent badges
                }
            )
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'newsletter_opens' },
                () => {
                    console.log('Realtime: newsletter_opens INSERT');
                    loadSendHistory(); // Update open counts
                    loadRecentOpens();
                    loadActivityLog();
                }
            )
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'newsletter_clicks' },
                () => {
                    console.log('Realtime: newsletter_clicks INSERT');
                    loadSendHistory(); // Update click counts
                    loadRecentClicks();
                    loadActivityLog();
                }
            )
            .subscribe((status) => {
                console.log('Newsletter realtime subscription status:', status);
            });

    } catch (error) {
        console.error('Failed to set up newsletter realtime:', error);
    }
}

/**
 * Clean up realtime subscription when leaving newsletter tab
 */
export async function cleanup() {
    stopScheduledSendPolling();
    if (realtimeChannel) {
        try {
            const supabase = await supabaseConfig.getClient();
            supabase.removeChannel(realtimeChannel);
            realtimeChannel = null;
            console.log('Newsletter realtime subscription cleaned up');
        } catch (error) {
            console.error('Failed to clean up newsletter realtime:', error);
        }
    }
}

/**
 * Start polling for scheduled sends that have passed their time (#346)
 * Polls every 2 minutes - only checks if there are scheduled sends
 */
function startScheduledSendPolling() {
    if (scheduledSendPoller) return;

    scheduledSendPoller = setInterval(async () => {
        const hasScheduled = sendHistory.some(s => s.status === 'scheduled');
        if (hasScheduled) {
            const updated = await updateScheduledToSent();
            if (updated) {
                renderSendHistory();
                loadPosts();
            }
        }
    }, 120000); // 2 minutes
}

/**
 * Stop polling for scheduled sends
 */
function stopScheduledSendPolling() {
    if (scheduledSendPoller) {
        clearInterval(scheduledSendPoller);
        scheduledSendPoller = null;
    }
}

/**
 * Reload all blocklist-filtered data when blocklist changes (#267)
 * Subscribers intentionally excluded - blocked emails remain visible for management
 */
export async function reloadBlockedEmailData() {
    await Promise.all([
        loadPosts(),
        loadSendHistory(),
        loadRecentOpens(),
        loadRecentClicks(),
        loadActivityLog()
    ]);
}

/**
 * Load newsletter config from app_settings
 */
async function loadConfig() {
    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/app_settings?setting_key=eq.newsletter_config&select=setting_value`,
            { headers: await getSupabaseHeaders() }
        );
        await throwIfNotOk(response);
        const data = await response.json();
        if (data.length > 0) {
            newsletterConfig = data[0].setting_value;
            populateSettings();
        }
    } catch (error) {
        console.error('Failed to load newsletter config:', error);
    }
}

/**
 * Populate settings inputs with current config
 */
function populateSettings() {
    for (const [elementId, configKey] of Object.entries(SETTINGS_FIELD_MAP)) {
        const element = document.getElementById(elementId);
        if (element && newsletterConfig[configKey] !== undefined) {
            element.value = newsletterConfig[configKey];
        }
    }

    // Handle checkbox
    const notifyCheckbox = document.getElementById('newsletterUseResendNotify');
    if (notifyCheckbox) {
        notifyCheckbox.checked = newsletterConfig.use_resend_for_notifications || false;
    }
}

/**
 * Save a newsletter setting
 */
export async function saveNewsletterSetting(key, value) {
    newsletterConfig[key] = value;

    try {
        await fetch(
            `${SUPABASE_URL}/rest/v1/app_settings?setting_key=eq.newsletter_config`,
            {
                method: 'PATCH',
                headers: await getSupabaseHeaders(),
                body: JSON.stringify({ setting_value: newsletterConfig })
            }
        );
        showToast(STRINGS.saved, 'success');
    } catch (error) {
        console.error('Failed to save newsletter setting:', error);
        showToast(STRINGS.saveFailed, 'error');
    }
}

/**
 * Save all newsletter settings at once
 */
export async function saveAllNewsletterSettings() {
    const { restore } = setButtonLoading('button[onclick="saveAllNewsletterSettings()"]', STRINGS.savingSettings);

    // Collect all values from form
    for (const [elementId, configKey] of Object.entries(SETTINGS_FIELD_MAP)) {
        const element = document.getElementById(elementId);
        if (element) {
            const value = element.type === 'number' ? parseInt(element.value, 10) || null : element.value;
            newsletterConfig[configKey] = value;
        }
    }

    // Handle checkbox separately
    const notifyCheckbox = document.getElementById('newsletterUseResendNotify');
    if (notifyCheckbox) {
        newsletterConfig.use_resend_for_notifications = notifyCheckbox.checked;
    }

    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/app_settings?setting_key=eq.newsletter_config`,
            {
                method: 'PATCH',
                headers: await getSupabaseHeaders(),
                body: JSON.stringify({ setting_value: newsletterConfig })
            }
        );

        await throwIfNotOk(response, 'Save failed');

        showToast(STRINGS.saved, 'success');
    } catch (error) {
        console.error('Failed to save newsletter settings:', error);
        showToast(STRINGS.saveFailed + ': ' + error.message, 'error');
    } finally {
        restore();
    }
}

/**
 * Load subscribers from database
 */
async function loadSubscribers() {
    const list = document.getElementById('subscriberList');
    if (list) list.innerHTML = createStatusHtml(STRINGS.loading);

    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/newsletter_subscribers?is_active=eq.true&order=added_at.desc`,
            { headers: await getSupabaseHeaders() }
        );
        await throwIfNotOk(response);
        subscribers = await response.json();
        renderSubscribers();
    } catch (error) {
        console.error('Failed to load subscribers:', error);
        if (list) list.innerHTML = createStatusHtml(STRINGS.failedToLoad, 'error');
    }
}

/**
 * Render subscriber list
 */
function renderSubscribers() {
    const list = document.getElementById('subscriberList');
    const count = document.getElementById('newsletterSubscriberCount');

    if (count) count.textContent = subscribers.length;

    if (!list) return;

    if (subscribers.length === 0) {
        list.innerHTML = createStatusHtml(STRINGS.noSubscribers);
        return;
    }

    list.innerHTML = subscribers.map(sub => `
        <div class="flex items-center justify-between py-2 px-3 bg-dark-elevated rounded-lg">
            <div>
                <span class="text-sm text-dark-text">${escapeHtml(sub.email)}</span>
                ${sub.name ? `<span class="text-xs text-dark-muted ml-2">(${escapeHtml(sub.name)})</span>` : ''}
            </div>
            <button onclick="removeSubscriber('${sub.id}')" data-subscriber-id="${sub.id}" class="text-xs text-dark-muted hover:text-red-500">
                ${STRINGS.remove}
            </button>
        </div>
    `).join('');
}

/**
 * Add a new subscriber
 */
export async function addSubscriber() {
    const emailInput = document.getElementById('newSubscriberEmail');
    const nameInput = document.getElementById('newSubscriberName');

    const email = emailInput.value.trim();
    const name = nameInput.value.trim();

    if (!email) {
        showToast(STRINGS.enterEmail, 'warning');
        return;
    }

    // Validate email format using HTML5 validation
    if (!emailInput.checkValidity()) {
        showToast(STRINGS.invalidEmail, 'warning');
        return;
    }

    // Show loading state
    const { restore } = setButtonLoading('button[onclick="addSubscriber()"]', STRINGS.adding);

    try {
        // Use upsert to reactivate existing subscribers or add new ones
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/newsletter_subscribers?on_conflict=email`,
            {
                method: 'POST',
                headers: {
                    ...(await getSupabaseHeaders()),
                    'Prefer': 'return=representation,resolution=merge-duplicates'
                },
                body: JSON.stringify({
                    email,
                    name: name || null,
                    is_active: true  // Reactivate if previously removed
                })
            }
        );

        await throwIfNotOk(response);

        emailInput.value = '';
        nameInput.value = '';
        await loadSubscribers();
    } catch (error) {
        console.error('Failed to add subscriber:', error);
        showToast(STRINGS.failedToAdd, 'error');
    } finally {
        restore();
    }
}

/**
 * Remove a subscriber (soft delete)
 */
export async function removeSubscriber(id) {
    if (!confirm(STRINGS.removeConfirm)) return;

    const { restore } = setButtonLoading(`button[data-subscriber-id="${id}"]`, STRINGS.removing);

    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/newsletter_subscribers?id=eq.${id}`,
            {
                method: 'PATCH',
                headers: await getSupabaseHeaders(),
                body: JSON.stringify({ is_active: false })
            }
        );
        await throwIfNotOk(response);
        await loadSubscribers();
    } catch (error) {
        console.error('Failed to remove subscriber:', error);
        restore();
    }
}

/**
 * Load posts from blog_posts table
 */
async function loadPosts() {
    const list = document.getElementById('newsletterPostsList');
    if (list) list.innerHTML = createStatusHtml(STRINGS.loading);

    try {
        // Fetch posts and send status in parallel
        const [postsResponse, sendsResponse] = await Promise.all([
            fetch(
                `${SUPABASE_URL}/rest/v1/blog_posts?select=post_id,title,published_at,content&order=published_at.desc&limit=20`,
                { headers: await getSupabaseHeaders() }
            ),
            fetch(
                `${SUPABASE_URL}/rest/v1/newsletter_sends?select=post_id,sent_at,status&status=eq.sent`,
                { headers: await getSupabaseHeaders() }
            )
        ]);

        if (!postsResponse.ok) {
            throw new Error(`HTTP ${postsResponse.status}`);
        }
        if (!sendsResponse.ok) {
            throw new Error(`HTTP ${sendsResponse.status}`);
        }
        posts = await postsResponse.json();
        const sends = await sendsResponse.json();

        // Build post send status map (most recent send per post)
        postSendStatus = {};
        for (const send of sends) {
            if (!postSendStatus[send.post_id] || new Date(send.sent_at) > new Date(postSendStatus[send.post_id].sent_at)) {
                postSendStatus[send.post_id] = { sent_at: send.sent_at, status: send.status };
            }
        }

        renderPosts();
    } catch (error) {
        console.error('Failed to load posts:', error);
        if (list) list.innerHTML = createStatusHtml(STRINGS.failedToLoad, 'error');
    }
}

/**
 * Render posts list
 */
function renderPosts() {
    const list = document.getElementById('newsletterPostsList');
    if (!list) return;

    if (posts.length === 0) {
        list.innerHTML = createStatusHtml(STRINGS.noPosts);
        return;
    }

    list.innerHTML = posts.map(post => {
        const date = formatDate(post.published_at);
        const sendStatus = postSendStatus[post.post_id];
        const sentBadge = sendStatus
            ? `<span class="text-xs text-brand-green ml-2">${STRINGS.sentBadge} ${formatDate(sendStatus.sent_at)}</span>`
            : '';
        return `
            <div class="flex items-center justify-between py-2 px-3 bg-dark-elevated rounded-lg">
                <div class="flex-1 min-w-0">
                    <div class="text-sm text-dark-text truncate">${escapeHtml(post.title)}${sentBadge}</div>
                    <div class="text-xs text-dark-muted">${date}</div>
                </div>
                <button onclick="openNewsletterPreview(${post.post_id})" class="px-3 py-1 text-xs bg-brand-purple hover:bg-purple-600 text-white rounded ml-2">
                    ${STRINGS.preview}
                </button>
            </div>
        `;
    }).join('');
}

/**
 * Load send history
 */
async function loadSendHistory() {
    const list = document.getElementById('newsletterSendHistory');
    if (list) list.innerHTML = createStatusHtml(STRINGS.loading);

    try {
        const response = await fetch(
            `${SUPABASE_URL}/rest/v1/newsletter_sends?select=*,blog_posts(title)&order=created_at.desc&limit=10`,
            { headers: await getSupabaseHeaders() }
        );
        await throwIfNotOk(response);
        sendHistory = await response.json();

        // Update any scheduled sends that are past their scheduled time (#346)
        await updateScheduledToSent();

        renderSendHistory();
    } catch (error) {
        console.error('Failed to load send history:', error);
        if (list) list.innerHTML = createStatusHtml(STRINGS.failedToLoad, 'error');
    }
}

/**
 * Update scheduled sends to 'sent' status if their scheduled time has passed (#346)
 * SendGrid doesn't notify when it actually sends a scheduled email,
 * so we update the status when the dashboard loads.
 */
async function updateScheduledToSent() {
    const now = Date.now();
    let anyUpdated = false;

    for (const send of sendHistory) {
        if (send.status === 'scheduled' && send.scheduled_for) {
            const scheduledTime = new Date(send.scheduled_for).getTime();
            if (now > scheduledTime) {
                try {
                    const response = await fetch(
                        `${SUPABASE_URL}/rest/v1/newsletter_sends?id=eq.${send.id}`,
                        {
                            method: 'PATCH',
                            headers: await getSupabaseHeaders(),
                            body: JSON.stringify({
                                status: 'sent',
                                sent_at: send.scheduled_for
                            })
                        }
                    );

                    if (response.ok) {
                        // Update local state
                        send.status = 'sent';
                        send.sent_at = send.scheduled_for;
                        anyUpdated = true;
                        console.log(`Updated scheduled send ${send.id} to sent`);
                    }
                } catch (error) {
                    console.error(`Failed to update scheduled send ${send.id}:`, error);
                }
            }
        }
    }

    return anyUpdated;
}

/**
 * Render send history
 */
function renderSendHistory() {
    const list = document.getElementById('newsletterSendHistory');
    if (!list) return;

    if (sendHistory.length === 0) {
        list.innerHTML = createStatusHtml(STRINGS.noSends);
        return;
    }

    list.innerHTML = sendHistory.map(send => {
        const date = send.sent_at ? formatDate(send.sent_at, true) : (send.scheduled_for ? `${STRINGS.scheduledPrefix}${formatDate(send.scheduled_for, true)}` : STRINGS.scheduledStatus);
        const statusColor = send.status === 'sent' ? 'text-brand-green' : send.status === 'failed' ? 'text-red-500' : 'text-brand-orange';
        const opensCount = send.opens || 0;
        const clicksCount = send.clicks || 0;
        const openRate = send.recipient_count > 0 ? Math.round((opensCount / send.recipient_count) * 100) : 0;
        return `
            <div class="send-history-item" data-send-id="${send.id}">
                <div class="flex items-center justify-between py-2 px-3 bg-dark-elevated rounded-lg cursor-pointer hover:bg-dark-border transition-colors" onclick="toggleSendDetails('${send.id}')">
                    <div class="flex-1 min-w-0">
                        <div class="text-sm text-dark-text truncate">${escapeHtml(send.subject)}</div>
                        <div class="text-xs text-dark-muted">${date} · ${send.recipient_count} ${STRINGS.recipients}</div>
                    </div>
                    <div class="flex items-center space-x-4 text-xs">
                        <span class="${statusColor}">${send.status}</span>
                        <span class="text-dark-muted">${opensCount} ${STRINGS.opens} (${openRate}%)</span>
                        <span class="text-dark-muted">${clicksCount} ${STRINGS.clicks}</span>
                        <svg class="w-4 h-4 text-dark-muted transform transition-transform send-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                    </div>
                </div>
                <div id="send-details-${send.id}" class="hidden mt-2 ml-3 pl-3 border-l-2 border-dark-border">
                    <div class="text-xs text-dark-muted py-2">Loading...</div>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Toggle send details (recipient list with open status)
 */
async function toggleSendDetails(sendId) {
    const detailsDiv = document.getElementById(`send-details-${sendId}`);
    const item = detailsDiv?.closest('.send-history-item');
    const chevron = item?.querySelector('.send-chevron');

    if (!detailsDiv) return;

    // Toggle visibility
    const isHidden = detailsDiv.classList.contains('hidden');
    detailsDiv.classList.toggle('hidden');
    chevron?.classList.toggle('rotate-180');

    // If expanding and not yet loaded, fetch the data
    if (isHidden && detailsDiv.dataset.loaded !== 'true') {
        await loadSendDetails(sendId, detailsDiv);
    }
}
window.toggleSendDetails = toggleSendDetails;

/**
 * Load recipient details for a send
 */
async function loadSendDetails(sendId, detailsDiv) {
    try {
        // Fetch the send record (for recipients list) and opens for this send
        const opensUrl = applyEmailBlocklist(`${SUPABASE_URL}/rest/v1/newsletter_opens?send_id=eq.${sendId}&select=email,opened_at`);
        const [sendResponse, opensResponse] = await Promise.all([
            fetch(`${SUPABASE_URL}/rest/v1/newsletter_sends?id=eq.${sendId}&select=recipients`, { headers: await getSupabaseHeaders() }),
            fetch(opensUrl, { headers: await getSupabaseHeaders() })
        ]);

        if (!sendResponse.ok || !opensResponse.ok) {
            throw new Error('Failed to fetch details');
        }

        const [sendData] = await sendResponse.json();
        const opens = await opensResponse.json();

        const recipients = sendData?.recipients || [];

        // Group opens by email (track every open, not just first)
        const opensByEmail = {};
        for (const open of opens) {
            if (!opensByEmail[open.email]) {
                opensByEmail[open.email] = [];
            }
            opensByEmail[open.email].push(open.opened_at);
        }

        if (recipients.length === 0) {
            detailsDiv.innerHTML = `<div class="text-xs text-dark-muted py-2">${STRINGS.noRecipientData}</div>`;
        } else {
            // Sort: most opens first, then by email
            const sorted = [...recipients].sort((a, b) => {
                const aOpens = opensByEmail[a]?.length || 0;
                const bOpens = opensByEmail[b]?.length || 0;
                if (aOpens !== bOpens) return bOpens - aOpens;
                return a.localeCompare(b);
            });

            detailsDiv.innerHTML = sorted.map(email => {
                const emailOpens = opensByEmail[email] || [];
                const openCount = emailOpens.length;

                if (openCount === 0) {
                    return `
                        <div class="py-1 text-xs">
                            <div class="flex items-center justify-between">
                                <span class="text-dark-text truncate">${escapeHtml(email)}</span>
                                <span class="text-dark-muted">— ${STRINGS.notOpened}</span>
                            </div>
                        </div>
                    `;
                }

                // Sort opens by time (most recent first)
                const sortedOpens = [...emailOpens].sort((a, b) => new Date(b) - new Date(a));
                const openTimesHtml = sortedOpens.map(t => `<div class="text-dark-muted ml-4">• ${formatDate(t, true)}</div>`).join('');

                return `
                    <div class="py-1 text-xs">
                        <div class="flex items-center justify-between">
                            <span class="text-dark-text truncate">${escapeHtml(email)}</span>
                            <span class="text-brand-green">✓ ${STRINGS.openedCount.replace('{count}', openCount)}</span>
                        </div>
                        ${openTimesHtml}
                    </div>
                `;
            }).join('');
        }

        // Add delete button at bottom
        detailsDiv.innerHTML += `
            <div class="mt-4 pt-3 border-t border-dark-border">
                <button onclick="confirmDeleteSend('${sendId}')"
                        class="text-xs text-red-400 hover:text-red-300 flex items-center gap-1">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                    </svg>
                    Delete this send
                </button>
            </div>
        `;

        detailsDiv.dataset.loaded = 'true';
    } catch (error) {
        console.error('Failed to load send details:', error);
        detailsDiv.innerHTML = `<div class="text-xs text-red-500 py-2">${STRINGS.failedLoadDetails}</div>`;
    }
}

/**
 * Load recent opens from database
 */
async function loadRecentOpens() {
    const list = document.getElementById('newsletterRecentOpens');
    if (list) list.innerHTML = createStatusHtml(STRINGS.loading);

    try {
        const url = applyEmailBlocklist(`${SUPABASE_URL}/rest/v1/newsletter_opens?select=*,newsletter_sends(subject)&order=opened_at.desc&limit=20`);
        const response = await fetch(url, { headers: await getSupabaseHeaders() });
        await throwIfNotOk(response);
        recentOpens = await response.json();
        renderRecentOpens();
    } catch (error) {
        console.error('Failed to load recent opens:', error);
        if (list) list.innerHTML = createStatusHtml(STRINGS.failedToLoad, 'error');
    }
}

/**
 * Render recent opens
 */
function renderRecentOpens() {
    const list = document.getElementById('newsletterRecentOpens');
    if (!list) return;

    // Safety check in case API returns non-array (e.g., error object)
    if (!Array.isArray(recentOpens) || recentOpens.length === 0) {
        list.innerHTML = createStatusHtml(STRINGS.noOpens);
        return;
    }

    list.innerHTML = recentOpens.map(open => {
        const date = formatDate(open.opened_at, true);
        const subject = open.newsletter_sends?.subject || STRINGS.unknownSubject;
        return `
            <div class="flex items-center justify-between py-2 px-3 bg-dark-elevated rounded-lg">
                <div class="flex-1 min-w-0">
                    <div class="text-sm text-dark-text">${escapeHtml(open.email)}</div>
                    <div class="text-xs text-dark-muted truncate">${escapeHtml(subject)}</div>
                </div>
                <div class="text-xs text-dark-muted">
                    ${date}
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Load recent clicks from database
 */
async function loadRecentClicks() {
    const list = document.getElementById('newsletterRecentClicks');
    if (list) list.innerHTML = createStatusHtml(STRINGS.loading);

    try {
        const url = applyEmailBlocklist(`${SUPABASE_URL}/rest/v1/newsletter_clicks?select=*,newsletter_sends(subject)&order=clicked_at.desc&limit=20`);
        const response = await fetch(url, { headers: await getSupabaseHeaders() });
        await throwIfNotOk(response);
        recentClicks = await response.json();
        renderRecentClicks();
    } catch (error) {
        console.error('Failed to load recent clicks:', error);
        if (list) list.innerHTML = createStatusHtml(STRINGS.failedToLoad, 'error');
    }
}

/**
 * Parse UTM content from URL and return display label
 * NOTE: This function is duplicated in supabase/functions/_shared/notification-utils.ts
 * for edge function use. Keep both in sync when modifying.
 * @param {string} url - Full URL with potential UTM params
 * @returns {string | null} - Human-readable label or null if no utm_content
 */
export function parseUtmContent(url) {
    if (!url) return null;
    try {
        const urlObj = new URL(url);
        const utmContent = urlObj.searchParams.get('utm_content');
        if (utmContent) {
            const labels = {
                'banner': 'Banner',
                'read_more': 'Read More',
                'unsubscribe': 'Unsubscribe',
                'video_youtube': 'YouTube',
                'video_vimeo': 'Vimeo',
                'video_videopress': 'VideoPress',
                'video_selfhosted': 'Video',
                'video_other': 'Video',
                'inline': 'Link'
            };
            return labels[utmContent] || utmContent;
        }
    } catch (e) {
        // Invalid URL, ignore
    }
    return null;
}

/**
 * Render recent clicks
 */
function renderRecentClicks() {
    const list = document.getElementById('newsletterRecentClicks');
    if (!list) return;

    // Safety check in case API returns non-array (e.g., error object)
    if (!Array.isArray(recentClicks) || recentClicks.length === 0) {
        list.innerHTML = createStatusHtml(STRINGS.noClicks);
        return;
    }

    list.innerHTML = recentClicks.map(click => {
        const date = formatDate(click.clicked_at, true);
        const utmLabel = parseUtmContent(click.url);

        // If UTM tracking present, show badge; otherwise show URL
        let displayContent;
        if (utmLabel) {
            displayContent = `<span class="inline-block px-2 py-0.5 text-xs font-medium bg-brand-purple/20 text-brand-purple rounded">${escapeHtml(utmLabel)}</span>`;
        } else {
            // Extract just the path from the full URL for display
            let displayUrl = click.url;
            try {
                const urlObj = new URL(click.url);
                displayUrl = urlObj.pathname + urlObj.search;
            } catch (e) {
                // Keep original if not a valid URL
            }
            displayContent = `<span class="text-xs text-brand-purple truncate" title="${escapeHtml(click.url)}">${escapeHtml(displayUrl)}</span>`;
        }

        return `
            <div class="flex items-center justify-between py-2 px-3 bg-dark-elevated rounded-lg">
                <div class="flex-1 min-w-0">
                    <div class="text-sm text-dark-text">${escapeHtml(click.email)}</div>
                    <div class="mt-1">${displayContent}</div>
                </div>
                <div class="text-xs text-dark-muted">
                    ${date}
                </div>
            </div>
        `;
    }).join('');
}

// ============================================================================
// ACTIVITY LOG
// ============================================================================

/** Activity log state */
let activityLogData = [];
let activityLogAllEvents = []; // All events before pagination
let activityLogPage = 0;
let activityLogTotalCount = 0;
const ACTIVITY_LOG_PAGE_SIZE = 50;
let activitySearchTimeout = null;
let activitySortColumn = 'timestamp'; // 'type', 'email', 'timestamp'
let activitySortDirection = 'desc'; // 'asc' or 'desc'

/**
 * Debounce activity log email search
 */
export function debounceActivitySearch() {
    if (activitySearchTimeout) clearTimeout(activitySearchTimeout);
    activitySearchTimeout = setTimeout(() => loadActivityLog(), 300);
}

/**
 * Sort activity log by column
 * @param {string} column - 'type', 'email', or 'timestamp'
 */
export function sortActivityLog(column) {
    // Toggle direction if same column, else default to desc for timestamp, asc for others
    if (activitySortColumn === column) {
        activitySortDirection = activitySortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        activitySortColumn = column;
        activitySortDirection = column === 'timestamp' ? 'desc' : 'asc';
    }

    // Reset to first page when sorting changes
    activityLogPage = 0;

    // Re-sort and render (no need to re-fetch)
    applyActivitySort();
}

/**
 * Apply current sort to activity log data and render
 */
function applyActivitySort() {
    // Sort all events
    const sorted = [...activityLogAllEvents].sort((a, b) => {
        let cmp = 0;
        if (activitySortColumn === 'timestamp') {
            cmp = new Date(a.timestamp) - new Date(b.timestamp);
        } else if (activitySortColumn === 'email') {
            cmp = (a.email || '').localeCompare(b.email || '');
        } else if (activitySortColumn === 'type') {
            cmp = (a.type || '').localeCompare(b.type || '');
        }
        return activitySortDirection === 'asc' ? cmp : -cmp;
    });

    activityLogTotalCount = sorted.length;

    // Paginate
    const start = activityLogPage * ACTIVITY_LOG_PAGE_SIZE;
    activityLogData = sorted.slice(start, start + ACTIVITY_LOG_PAGE_SIZE);

    renderActivityLog();
    updateActivityPagination();
    updateActivitySortIndicators();
}

/**
 * Update sort indicator icons in column headers
 */
function updateActivitySortIndicators() {
    const columns = ['type', 'email', 'timestamp'];
    columns.forEach(col => {
        const el = document.getElementById(`activitySort${col.charAt(0).toUpperCase() + col.slice(1)}`);
        if (el) {
            if (activitySortColumn === col) {
                el.textContent = activitySortDirection === 'asc' ? '↑' : '↓';
                el.classList.remove('opacity-50');
            } else {
                el.textContent = '';
                el.classList.add('opacity-50');
            }
        }
    });
}

/**
 * Load activity log with filters
 * @param {string} direction - 'prev' or 'next' for pagination, or omit to reload
 */
export async function loadActivityLog(direction) {
    const resultsEl = document.getElementById('activityLogResults');
    const paginationEl = document.getElementById('activityLogPagination');

    // Handle pagination direction
    if (direction === 'prev' && activityLogPage > 0) {
        activityLogPage--;
    } else if (direction === 'next') {
        activityLogPage++;
    } else if (!direction) {
        activityLogPage = 0; // Reset to first page on filter change
    }

    if (resultsEl) resultsEl.innerHTML = createStatusHtml(STRINGS.loading);

    // Get filter values
    const dateRange = document.getElementById('activityLogDateRange')?.value || '7d';
    const eventType = document.getElementById('activityLogType')?.value || 'all';
    const emailSearch = document.getElementById('activityLogEmail')?.value?.trim() || '';

    // Calculate date filter
    let dateFilter = '';
    const now = new Date();
    if (dateRange === '24h') {
        const yesterday = new Date(now - 24 * 60 * 60 * 1000);
        dateFilter = yesterday.toISOString();
    } else if (dateRange === '7d') {
        const lastWeek = new Date(now - 7 * 24 * 60 * 60 * 1000);
        dateFilter = lastWeek.toISOString();
    } else if (dateRange === '30d') {
        const lastMonth = new Date(now - 30 * 24 * 60 * 60 * 1000);
        dateFilter = lastMonth.toISOString();
    }
    // 'all' = no date filter

    try {
        // Fetch opens and clicks in parallel if needed
        const opensPromise = (eventType === 'all' || eventType === 'opens')
            ? fetchActivityOpens(dateFilter, emailSearch)
            : Promise.resolve([]);
        const clicksPromise = (eventType === 'all' || eventType === 'clicks')
            ? fetchActivityClicks(dateFilter, emailSearch)
            : Promise.resolve([]);

        const [opens, clicks] = await Promise.all([opensPromise, clicksPromise]);

        // Merge events
        activityLogAllEvents = [
            ...opens.map(o => ({ ...o, type: 'open', timestamp: o.opened_at })),
            ...clicks.map(c => ({ ...c, type: 'click', timestamp: c.clicked_at }))
        ];

        // Apply current sort and pagination
        applyActivitySort();
    } catch (error) {
        console.error('Failed to load activity log:', error);
        if (resultsEl) resultsEl.innerHTML = createStatusHtml(STRINGS.failedToLoad, 'error');
    }
}

/**
 * Fetch opens for activity log
 */
async function fetchActivityOpens(dateFilter, emailSearch) {
    let url = `${SUPABASE_URL}/rest/v1/newsletter_opens?select=*,newsletter_sends(subject)&order=opened_at.desc`;
    if (dateFilter) url += `&opened_at=gte.${dateFilter}`;
    if (emailSearch) url += `&email=ilike.*${encodeURIComponent(emailSearch)}*`;
    url = applyEmailBlocklist(url);

    const response = await fetch(url, { headers: await getSupabaseHeaders() });
    await throwIfNotOk(response);
    return response.json();
}

/**
 * Fetch clicks for activity log
 */
async function fetchActivityClicks(dateFilter, emailSearch) {
    let url = `${SUPABASE_URL}/rest/v1/newsletter_clicks?select=*,newsletter_sends(subject)&order=clicked_at.desc`;
    if (dateFilter) url += `&clicked_at=gte.${dateFilter}`;
    if (emailSearch) url += `&email=ilike.*${encodeURIComponent(emailSearch)}*`;
    url = applyEmailBlocklist(url);

    const response = await fetch(url, { headers: await getSupabaseHeaders() });
    await throwIfNotOk(response);
    return response.json();
}

/**
 * Render activity log results
 */
function renderActivityLog() {
    const resultsEl = document.getElementById('activityLogResults');
    if (!resultsEl) return;

    if (!activityLogData.length) {
        resultsEl.innerHTML = createStatusHtml(STRINGS.noActivity || 'No activity found');
        return;
    }

    resultsEl.innerHTML = activityLogData.map(event => {
        const date = formatDate(event.timestamp, true);
        const subject = event.newsletter_sends?.subject || STRINGS.unknownSubject;
        const isOpen = event.type === 'open';

        // Type badge
        const typeBadge = isOpen
            ? '<span class="inline-block w-14 text-center px-2 py-0.5 text-xs font-medium bg-green-500/20 text-green-400 rounded">Open</span>'
            : '<span class="inline-block w-14 text-center px-2 py-0.5 text-xs font-medium bg-brand-purple/20 text-brand-purple rounded">Click</span>';

        // Click details (UTM or URL)
        let details = '';
        if (!isOpen && event.url) {
            const utmLabel = parseUtmContent(event.url);
            if (utmLabel) {
                details = `<span class="text-xs text-brand-purple">${escapeHtml(utmLabel)}</span>`;
            } else {
                let displayUrl = event.url;
                try {
                    const urlObj = new URL(event.url);
                    displayUrl = urlObj.pathname.slice(0, 30) + (urlObj.pathname.length > 30 ? '...' : '');
                } catch (e) { /* keep original */ }
                details = `<span class="text-xs text-dark-muted truncate" title="${escapeHtml(event.url)}">${escapeHtml(displayUrl)}</span>`;
            }
        }

        return `
            <div class="flex items-center gap-3 py-2 px-3 bg-dark-elevated rounded hover:bg-dark-border/50 transition-colors">
                ${typeBadge}
                <div class="flex-1 min-w-0">
                    <div class="text-sm text-dark-text truncate">${escapeHtml(event.email)}</div>
                    <div class="text-xs text-dark-muted truncate">${escapeHtml(subject)}${details ? ' · ' + details : ''}</div>
                </div>
                <div class="text-xs text-dark-muted whitespace-nowrap">
                    ${date}
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Update activity log pagination controls
 */
function updateActivityPagination() {
    const paginationEl = document.getElementById('activityLogPagination');
    const countEl = document.getElementById('activityLogCount');
    const pageEl = document.getElementById('activityLogPage');
    const prevBtn = document.getElementById('activityLogPrev');
    const nextBtn = document.getElementById('activityLogNext');

    if (!paginationEl) return;

    const totalPages = Math.ceil(activityLogTotalCount / ACTIVITY_LOG_PAGE_SIZE);

    if (activityLogTotalCount === 0) {
        paginationEl.classList.add('hidden');
        return;
    }

    paginationEl.classList.remove('hidden');

    const start = activityLogPage * ACTIVITY_LOG_PAGE_SIZE + 1;
    const end = Math.min((activityLogPage + 1) * ACTIVITY_LOG_PAGE_SIZE, activityLogTotalCount);

    if (countEl) countEl.textContent = `${start}-${end} of ${activityLogTotalCount}`;
    if (pageEl) pageEl.textContent = `Page ${activityLogPage + 1}/${totalPages}`;
    if (prevBtn) prevBtn.disabled = activityLogPage === 0;
    if (nextBtn) nextBtn.disabled = activityLogPage >= totalPages - 1;
}

/**
 * Export activity log to CSV (all filtered data, not just current page)
 */
export function exportActivityLog() {
    if (!activityLogAllEvents.length) {
        showToast(STRINGS.noDataToExport || 'No data to export', 'warning');
        return;
    }

    // Export ALL filtered events, not just current page
    const headers = ['Type', 'Email', 'Subject', 'URL', 'Timestamp'];
    const rows = activityLogAllEvents.map(event => [
        event.type,
        event.email,
        event.newsletter_sends?.subject || '',
        event.url || '',
        event.timestamp
    ]);

    const csv = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newsletter-activity-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    showToast(STRINGS.exportedCsv || 'Exported to CSV', 'success');
}

/**
 * Toggle newsletter settings panel
 */
export function toggleNewsletterSettings() {
    const panel = document.getElementById('newsletterSettingsPanel');
    const chevron = document.getElementById('newsletterSettingsChevron');
    panel.classList.toggle('hidden');
    chevron.classList.toggle('rotate-180');
}

/**
 * Open newsletter preview modal
 */
export async function openNewsletterPreview(postId) {
    const post = posts.find(p => p.post_id === postId);
    if (!post) return;

    currentPreviewPost = post;
    currentPreviewFormat = 'full';
    currentPreviewTheme = 'light';
    cachedSummary = null;
    cachedPreviewHtml = null;

    // Set default subject, tagline, intro, clear schedule
    const subjectEl = document.getElementById('newsletterSubject');
    const taglineEl = document.getElementById('newsletterTagline');
    const introEl = document.getElementById('newsletterIntro');
    const scheduleEl = document.getElementById('newsletterSchedule');

    const subjectPrefix = newsletterConfig.subject_prefix || 'Chapter Unlocked:';
    const defaultSubject = `${subjectPrefix} ${post.title}`;
    const defaultTagline = newsletterConfig.notification_tagline || 'Progress saved. Your file has been updated. Click to respawn and your story will continue.';
    const defaultIntro = newsletterConfig.default_intro_text || '';

    subjectEl.value = defaultSubject;
    if (taglineEl) taglineEl.value = defaultTagline;
    introEl.value = defaultIntro;
    if (scheduleEl) scheduleEl.value = '';  // Clear schedule on each preview open

    // Update format button styles (don't load content yet - wait until after modal is shown)
    const fullBtn = document.getElementById('previewFullBtn');
    const summaryBtn = document.getElementById('previewSummaryBtn');
    const regenerateBtn = document.getElementById('regenerateSummaryBtn');
    fullBtn.className = 'px-3 py-1 text-sm rounded-lg bg-brand-purple text-white';
    summaryBtn.className = 'px-3 py-1 text-sm rounded-lg bg-dark-elevated text-dark-muted hover:text-white';
    if (regenerateBtn) regenerateBtn.classList.add('hidden');

    // Show modal
    document.getElementById('newsletterPreviewModal').classList.remove('hidden');

    // Load preview content (now intro is definitely set)
    await updatePreviewContent();
}

/**
 * Close newsletter preview modal
 */
export function closeNewsletterPreview() {
    // Cancel any in-flight preview request
    if (previewAbortController) {
        previewAbortController.abort();
        previewAbortController = null;
    }
    document.getElementById('newsletterPreviewModal').classList.add('hidden');
    currentPreviewPost = null;
    cachedSummary = null;
    cachedPreviewHtml = null;
}

/**
 * Set preview format (full or summary)
 */
export async function setPreviewFormat(format) {
    currentPreviewFormat = format;

    // Update button styles
    const fullBtn = document.getElementById('previewFullBtn');
    const summaryBtn = document.getElementById('previewSummaryBtn');
    const regenerateBtn = document.getElementById('regenerateSummaryBtn');

    if (format === 'full') {
        fullBtn.className = 'px-3 py-1 text-sm rounded-lg bg-brand-purple text-white';
        summaryBtn.className = 'px-3 py-1 text-sm rounded-lg bg-dark-elevated text-dark-muted hover:text-white';
        if (regenerateBtn) regenerateBtn.classList.add('hidden');
    } else {
        fullBtn.className = 'px-3 py-1 text-sm rounded-lg bg-dark-elevated text-dark-muted hover:text-white';
        summaryBtn.className = 'px-3 py-1 text-sm rounded-lg bg-brand-purple text-white';
        if (regenerateBtn) regenerateBtn.classList.remove('hidden');
    }

    await updatePreviewContent();
}

// Content processing is now server-side only (preview-newsletter-content edge function)

/**
 * Update preview content based on format
 * Fetches processed HTML from server (single source of truth)
 * Uses AbortController to cancel stale requests when switching posts rapidly
 */
async function updatePreviewContent() {
    const container = document.getElementById('newsletterPreviewContent');
    if (!currentPreviewPost) return;

    // Cancel any in-flight request
    if (previewAbortController) {
        previewAbortController.abort();
    }
    previewAbortController = new AbortController();
    const signal = previewAbortController.signal;

    // For summary format, first ensure we have a cached summary
    if (currentPreviewFormat === 'summary' && !cachedSummary) {
        container.innerHTML = `<div class="text-center py-8 text-gray-500">${STRINGS.generatingSummary}</div>`;

        try {
            const response = await fetch(
                `${SUPABASE_URL}/functions/v1/generate-newsletter-summary`,
                {
                    method: 'POST',
                    headers: await getSupabaseHeaders(true),
                    body: JSON.stringify({ post_id: currentPreviewPost.post_id }),
                    signal
                }
            );

            await throwIfNotOk(response);
            const result = await response.json();
            if (result.summary) {
                cachedSummary = result.summary;
            } else {
                container.innerHTML = `<div class="text-center py-8 text-red-500">${STRINGS.summaryFailed}</div>`;
                return;
            }
        } catch (error) {
            if (error.name === 'AbortError') return; // Request was cancelled, ignore
            console.error('Failed to generate summary:', error);
            container.innerHTML = `<div class="text-center py-8 text-red-500">${STRINGS.summaryFailed}</div>`;
            return;
        }
    }

    // Fetch processed HTML from server
    container.innerHTML = `<div class="text-center py-8 text-gray-500">${STRINGS.loadingPreview}</div>`;

    try {
        const taglineText = document.getElementById('newsletterTagline')?.value || '';
        const introText = document.getElementById('newsletterIntro')?.value || '';
        const response = await fetch(
            `${SUPABASE_URL}/functions/v1/preview-newsletter-content`,
            {
                method: 'POST',
                headers: await getSupabaseHeaders(true),
                body: JSON.stringify({
                    post_id: currentPreviewPost.post_id,
                    format: currentPreviewFormat,
                    notification_tagline: taglineText,
                    intro_text: introText
                }),
                signal
            }
        );

        await throwIfNotOk(response);
        const result = await response.json();
        if (result.processed_html) {
            cachedPreviewHtml = result.processed_html;
            applyPreviewTheme(container);
        } else {
            container.innerHTML = `<div class="text-center py-8 text-red-500">${escapeHtml(result.error || STRINGS.previewFailed)}</div>`;
        }
    } catch (error) {
        if (error.name === 'AbortError') return; // Request was cancelled, ignore
        console.error('Failed to load preview:', error);
        container.innerHTML = `<div class="text-center py-8 text-red-500">${STRINGS.previewFailed}</div>`;
    }
}

/**
 * Remove @media (prefers-color-scheme: dark) blocks from HTML
 * Uses brace counting to handle nested CSS rules
 */
function removePrefersDarkMedia(html) {
    const regex = /@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)/gi;
    let result = html;
    let match;

    while ((match = regex.exec(html)) !== null) {
        const startIndex = match.index;
        const braceIndex = html.indexOf('{', startIndex);
        if (braceIndex === -1) continue;

        // Count braces to find matching close
        let depth = 1;
        let i = braceIndex + 1;
        while (i < html.length && depth > 0) {
            if (html[i] === '{') depth++;
            else if (html[i] === '}') depth--;
            i++;
        }

        result = result.replace(html.substring(startIndex, i), '');
    }
    return result;
}

/**
 * Apply current theme to preview content
 */
function applyPreviewTheme(container) {
    if (!cachedPreviewHtml) return;

    // Remove problematic CSS rules that cause page bleed (#271)
    // - body { ... } selector affects the actual page body
    // - @media (prefers-color-scheme: dark) conflicts with manual theme toggle
    // Layout styles (.email-content, .video-placeholder, etc.) are preserved
    const cleanedHtml = removePrefersDarkMedia(
        cachedPreviewHtml.replace(/body\s*\{[^}]*\}/gi, '')
    );

    // Use #newsletterPreviewContent scoping to avoid affecting page body (#183)
    const scope = '#newsletterPreviewContent';

    if (currentPreviewTheme === 'dark') {
        // Inject dark mode styles scoped to preview container only
        const darkModeStyles = `
<style id="dark-mode-override">
    ${scope}, ${scope} .email-wrapper { background-color: #1f2937 !important; }
    ${scope} .email-container { background-color: #111827 !important; }
    ${scope} .email-content p, ${scope} .email-content li { color: #e5e7eb !important; }
    ${scope} .email-content h1, ${scope} .email-content h2, ${scope} .email-content h3 { color: #f9fafb !important; }
    ${scope} .email-content blockquote { background-color: #1f2937 !important; }
    ${scope} .email-content figcaption { color: #9ca3af !important; }
    ${scope} .footer-text { color: #9ca3af !important; }
    /* Notification tagline section - teal dark mode (#230) */
    ${scope} .notification-section { background-color: #00A080 !important; border-bottom-color: #c2fff3 !important; }
    ${scope} .notification-section p { color: #FFFFFF !important; }
    /* Intro section - gray dark mode */
    ${scope} .intro-section { background-color: #374151 !important; border-bottom-color: #4b5563 !important; }
    ${scope} .intro-section p { color: #d1d5db !important; }
    /* Intro text fix (#184) - override hardcoded gray color */
    ${scope} [style*="color: #4b5563"] { color: #d1d5db !important; }
    ${scope} [style*="color: #9ca3af"] { color: #9ca3af !important; }
    /* Override inline notification colors */
    ${scope} [style*="background-color: #00C49C"] { background-color: #00A080 !important; }
</style>`;
        // Insert dark mode styles after <head>
        const htmlWithDark = cleanedHtml.replace('</head>', darkModeStyles + '</head>');
        container.innerHTML = htmlWithDark;

        // Also update the container background
        const previewContainer = document.getElementById('newsletterPreviewContainer');
        if (previewContainer) {
            previewContainer.classList.remove('bg-white');
            previewContainer.classList.add('bg-gray-800');
        }
    } else {
        // Inject light mode styles scoped to preview container only
        const lightModeStyles = `
<style id="light-mode-override">
    ${scope}, ${scope} .email-wrapper { background-color: #ffffff !important; }
    ${scope} .email-container { background-color: #ffffff !important; }
    ${scope} .email-content p, ${scope} .email-content li { color: #1f2937 !important; }
    ${scope} .email-content h1, ${scope} .email-content h2, ${scope} .email-content h3 { color: #111827 !important; }
    ${scope} .email-content blockquote { background-color: #f3f4f6 !important; }
    ${scope} .email-content figcaption { color: #6b7280 !important; }
    ${scope} .footer-text { color: #6b7280 !important; }
    /* Notification tagline section - teal light mode (#230) */
    ${scope} .notification-section { background-color: #c2fff3 !important; border-bottom-color: #00C49C !important; }
    ${scope} .notification-section p { color: #004D3D !important; }
    /* Intro section - gray light mode */
    ${scope} .intro-section { background-color: #f9fafb !important; border-bottom-color: #e5e7eb !important; }
    ${scope} .intro-section p { color: #4b5563 !important; }
</style>`;
        const htmlWithLight = cleanedHtml.replace('</head>', lightModeStyles + '</head>');
        container.innerHTML = htmlWithLight;

        // Reset container background
        const previewContainer = document.getElementById('newsletterPreviewContainer');
        if (previewContainer) {
            previewContainer.classList.remove('bg-gray-800');
            previewContainer.classList.add('bg-white');
        }
    }
}

/**
 * Set preview theme (light or dark)
 */
export function setPreviewTheme(theme) {
    currentPreviewTheme = theme;

    // Update button styles
    const lightBtn = document.getElementById('previewLightBtn');
    const darkBtn = document.getElementById('previewDarkBtn');

    if (theme === 'light') {
        lightBtn?.classList.remove('bg-dark-elevated', 'text-dark-muted');
        lightBtn?.classList.add('bg-brand-purple', 'text-white');
        darkBtn?.classList.remove('bg-brand-purple', 'text-white');
        darkBtn?.classList.add('bg-dark-elevated', 'text-dark-muted');
    } else {
        darkBtn?.classList.remove('bg-dark-elevated', 'text-dark-muted');
        darkBtn?.classList.add('bg-brand-purple', 'text-white');
        lightBtn?.classList.remove('bg-brand-purple', 'text-white');
        lightBtn?.classList.add('bg-dark-elevated', 'text-dark-muted');
    }

    // Apply theme to existing content
    const container = document.getElementById('newsletterPreviewContent');
    if (container && cachedPreviewHtml) {
        applyPreviewTheme(container);
    }
}

/**
 * Regenerate AI summary (forces new generation)
 */
export async function regenerateSummary() {
    if (!currentPreviewPost || currentPreviewFormat !== 'summary') return;

    const container = document.getElementById('newsletterPreviewContent');
    const regenerateBtn = document.getElementById('regenerateSummaryBtn');
    const originalText = regenerateBtn?.textContent || STRINGS.regenerate;

    // Show loading state on button
    if (regenerateBtn) {
        regenerateBtn.disabled = true;
        regenerateBtn.textContent = STRINGS.regeneratingSummary;
    }

    container.innerHTML = `<div class="text-center py-8 text-gray-500">${STRINGS.regeneratingSummary}</div>`;
    cachedSummary = null;

    try {
        const response = await fetch(
            `${SUPABASE_URL}/functions/v1/generate-newsletter-summary`,
            {
                method: 'POST',
                headers: await getSupabaseHeaders(true),
                body: JSON.stringify({
                    post_id: currentPreviewPost.post_id,
                    regenerate: true
                })
            }
        );

        await throwIfNotOk(response);
        const result = await response.json();
        if (result.summary) {
            cachedSummary = result.summary;
            // Fetch processed version from server (with email-safe styling)
            await updatePreviewContent();
        } else {
            container.innerHTML = `<div class="text-center py-8 text-red-500">${STRINGS.summaryFailed}</div>`;
        }
    } catch (error) {
        console.error('Failed to regenerate summary:', error);
        container.innerHTML = `<div class="text-center py-8 text-red-500">${STRINGS.summaryFailed}</div>`;
    } finally {
        // Reset button state
        if (regenerateBtn) {
            regenerateBtn.disabled = false;
            regenerateBtn.textContent = originalText;
        }
    }
}

/**
 * Send test newsletter
 */
export async function sendTestNewsletter() {
    const testEmail = newsletterConfig.test_email;
    if (!testEmail) {
        showToast(STRINGS.setTestEmail, 'warning');
        return;
    }

    await sendNewsletterRequest(true);
}

/**
 * Send newsletter to all subscribers
 */
export async function sendNewsletter() {
    if (subscribers.length === 0) {
        showToast(STRINGS.noRecipients, 'warning');
        return;
    }

    if (!confirm(STRINGS.sendConfirm.replace('{count}', subscribers.length))) {
        return;
    }

    await sendNewsletterRequest(false);
}

/**
 * Send newsletter request to edge function
 */
async function sendNewsletterRequest(testOnly) {
    const subject = document.getElementById('newsletterSubject')?.value || '';
    const scheduleInput = document.getElementById('newsletterSchedule')?.value || '';
    const taglineText = document.getElementById('newsletterTagline')?.value || '';
    const introText = document.getElementById('newsletterIntro')?.value || '';

    if (!subject) {
        showToast(STRINGS.enterSubject, 'error');
        return;
    }

    // Convert datetime-local value to ISO string with timezone
    // datetime-local returns "2025-12-15T01:50" (no timezone), we need to convert to UTC ISO string
    let schedule = null;
    if (scheduleInput) {
        const localDate = new Date(scheduleInput);
        if (localDate <= new Date()) {
            showToast(STRINGS.schedulePast, 'warning');
            return;
        }
        // toISOString() converts to UTC which is what the server expects
        schedule = localDate.toISOString();
    }

    // Get both buttons and set loading states
    const sendAllBtn = document.getElementById('sendNewsletterBtn');
    const testBtn = document.querySelector('button[onclick="sendTestNewsletter()"]');
    const activeBtn = testOnly ? testBtn : sendAllBtn;
    const originalText = activeBtn?.textContent || (testOnly ? STRINGS.sendTest : STRINGS.sendToAll);

    if (activeBtn) {
        activeBtn.disabled = true;
        activeBtn.textContent = STRINGS.sending;
    }

    try {
        const response = await fetch(
            `${SUPABASE_URL}/functions/v1/send-newsletter`,
            {
                method: 'POST',
                headers: await getSupabaseHeaders(true),
                body: JSON.stringify({
                    post_id: currentPreviewPost.post_id,
                    format: currentPreviewFormat,
                    subject: subject,
                    notification_tagline: taglineText,
                    intro_text: introText,
                    test_only: testOnly,
                    test_email: testOnly ? newsletterConfig.test_email : null,
                    scheduled_for: schedule || null
                })
            }
        );

        await throwIfNotOk(response);
        const result = await response.json();

        if (result.status === 'sent' || result.status === 'test_sent' || result.status === 'scheduled') {
            showToast(testOnly ? STRINGS.testSent : (schedule ? STRINGS.scheduled : STRINGS.sent), 'success');
            closeNewsletterPreview();
            // Refresh both history and posts (to show "Sent" badge)
            await Promise.all([loadSendHistory(), loadPosts()]);
        } else {
            throw new Error(result.error || STRINGS.sendFailed);
        }
    } catch (error) {
        console.error('Failed to send newsletter:', error);
        showToast(STRINGS.sendFailed + ': ' + error.message, 'error');
    } finally {
        if (activeBtn) {
            activeBtn.disabled = false;
            activeBtn.textContent = originalText;
        }
    }
}

/**
 * Process queued notification batches manually
 * Calls the process-notification-batches edge function
 */
export async function processNotificationBatches() {
    const btn = document.getElementById('processNotificationsBtn');
    const status = document.getElementById('notificationQueueStatus');
    const originalText = btn?.textContent || STRINGS.processNotifications;

    if (btn) {
        btn.disabled = true;
        btn.textContent = STRINGS.processingBatches;
    }
    if (status) {
        status.textContent = '';
    }

    try {
        const response = await fetch(
            `${SUPABASE_URL}/functions/v1/process-notification-batches`,
            {
                method: 'POST',
                headers: await getSupabaseHeaders(true),
                body: JSON.stringify({})
            }
        );

        await throwIfNotOk(response);

        const result = await response.json();

        if (result.status === 'ok') {
            const msg = result.processed === 0
                ? STRINGS.noQueuedNotifications
                : STRINGS.processedEvents.replace('{processed}', result.processed);
            showToast(msg, 'success');
            if (status) {
                status.textContent = msg;
            }
        } else if (result.status === 'skipped') {
            showToast(result.reason || STRINGS.skipped, 'info');
            if (status) {
                status.textContent = result.reason || STRINGS.skipped;
            }
        } else {
            throw new Error(result.error || STRINGS.unknownError);
        }
    } catch (error) {
        console.error('Failed to process notification batches:', error);
        showToast(STRINGS.processFailedPrefix + error.message, 'error');
        if (status) {
            status.textContent = STRINGS.processFailedPrefix + error.message;
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = originalText;
        }
    }
}

// ============================================
// Delete Send Functions
// ============================================

/**
 * Show confirmation dialog for deleting a send
 * Fetches counts of associated records before showing modal
 */
async function confirmDeleteSend(sendId) {
    try {
        const headers = await getSupabaseHeaders();
        const countHeaders = { ...headers, 'Prefer': 'count=exact' };

        // Fetch counts of associated records
        const [opensRes, clicksRes, queueRes] = await Promise.all([
            fetch(`${SUPABASE_URL}/rest/v1/newsletter_opens?send_id=eq.${sendId}&select=id`, { headers: countHeaders }),
            fetch(`${SUPABASE_URL}/rest/v1/newsletter_clicks?send_id=eq.${sendId}&select=id`, { headers: countHeaders }),
            fetch(`${SUPABASE_URL}/rest/v1/notification_queue?send_id=eq.${sendId}&select=id`, { headers: countHeaders })
        ]);

        // Parse counts from content-range header
        const opens = parseInt(opensRes.headers.get('content-range')?.split('/')[1] || '0');
        const clicks = parseInt(clicksRes.headers.get('content-range')?.split('/')[1] || '0');
        const queue = parseInt(queueRes.headers.get('content-range')?.split('/')[1] || '0');

        showDeleteConfirmModal(sendId, { opens, clicks, queue });
    } catch (error) {
        console.error('Failed to get delete counts:', error);
        showToast('Failed to prepare delete confirmation', 'error');
    }
}

/**
 * Display the delete confirmation modal
 */
function showDeleteConfirmModal(sendId, counts) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black/50 flex items-center justify-center z-50';
    modal.id = 'delete-send-modal';
    modal.innerHTML = `
        <div class="bg-dark-elevated rounded-lg p-6 max-w-md mx-4 border border-dark-border">
            <h3 class="text-lg font-medium text-white mb-4">Delete Send?</h3>
            <p class="text-dark-text text-sm mb-4">This will permanently delete:</p>
            <ul class="text-sm text-dark-muted mb-6 space-y-1">
                <li>• 1 send record</li>
                <li>• ${counts.opens} open records</li>
                <li>• ${counts.clicks} click records</li>
                <li>• ${counts.queue} pending notifications</li>
            </ul>
            <p class="text-red-400 text-xs mb-4">This action cannot be undone.</p>
            <div class="flex justify-end gap-3">
                <button onclick="closeDeleteModal()" class="px-4 py-2 text-sm text-dark-text hover:text-white">
                    Cancel
                </button>
                <button id="confirmDeleteBtn" onclick="executeDeleteSend('${sendId}')"
                        class="px-4 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-500">
                    Delete
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

/**
 * Execute the delete via edge function
 */
async function executeDeleteSend(sendId) {
    const btn = document.getElementById('confirmDeleteBtn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Deleting...';
    }

    try {
        const headers = await getSupabaseHeaders(true);
        const response = await fetch(`${SUPABASE_URL}/functions/v1/delete-newsletter-send`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ send_id: sendId })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Delete failed');
        }

        closeDeleteModal();
        showToast('Send deleted successfully', 'success');
        loadSendHistory();
    } catch (error) {
        console.error('Delete failed:', error);
        showToast(`Delete failed: ${error.message}`, 'error');
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Delete';
        }
    }
}

/**
 * Close the delete confirmation modal
 */
function closeDeleteModal() {
    document.getElementById('delete-send-modal')?.remove();
}

// Expose delete functions globally for onclick handlers
window.confirmDeleteSend = confirmDeleteSend;
window.closeDeleteModal = closeDeleteModal;
window.executeDeleteSend = executeDeleteSend;

// Export for testing
export { showDeleteConfirmModal, closeDeleteModal, applyEmailBlocklist, removePrefersDarkMedia };
