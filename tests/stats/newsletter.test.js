/**
 * Tests for Newsletter Module (stats/js/newsletter.js)
 *
 * Tests DOM manipulation, validation, and user interaction logic.
 * Each test follows the "Broken Implementation Test" - would fail if implementation broke.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock data
const MOCK_SUBSCRIBERS = [
    { id: '1', email: 'test@example.com', name: 'Test User' },
    { id: '2', email: 'another@example.com', name: null }
];

const MOCK_POSTS = [
    { post_id: 1, title: 'Test Post 1', published_at: '2025-12-14T00:00:00Z', content: '<p>Content</p>' },
    { post_id: 2, title: 'Test Post 2', published_at: '2025-12-13T00:00:00Z', content: '<p>More</p>' }
];

const MOCK_SEND_HISTORY = [
    { subject: 'Newsletter 1', sent_at: '2025-12-14T10:00:00Z', status: 'sent', opens: 5, clicks: 2, recipient_count: 10 },
    { subject: 'Newsletter 2', sent_at: null, status: 'scheduled', opens: 0, clicks: 0, recipient_count: 8 }
];

const MOCK_RECENT_OPENS = [
    { email: 'opener@example.com', opened_at: '2025-12-14T11:00:00Z', newsletter_sends: { subject: 'Test Subject' } }
];

const MOCK_RECENT_CLICKS = [
    { email: 'clicker@example.com', clicked_at: '2025-12-14T11:30:00Z', url: 'https://example.com/very/long/path/to/article?param=value' }
];

// Mock fetch
function createMockFetch(responseData) {
    return vi.fn(() => Promise.resolve({
        ok: true,
        json: () => Promise.resolve(responseData)
    }));
}

// Mock utilities
vi.mock('../../shared/utils.js', () => ({
    DOMUtils: { escapeHtml: vi.fn((text) => text ? text.replace(/</g, '&lt;').replace(/>/g, '&gt;') : '') }
}));

vi.mock('../../js/supabase-config.js', () => ({
    default: { supabaseKey: 'mock-key', supabaseUrl: 'https://test.supabase.co' },
    DASHBOARD_CONFIG: {}
}));

// Import config strings for test assertions
import DASHBOARD_CONFIG from '../../stats/config.js';
const STRINGS = DASHBOARD_CONFIG.strings.newsletter;

// Setup DOM
function setupNewsletterDOM() {
    document.body.innerHTML = `
        <span id="newsletterSubscriberCount">0</span>
        <div id="subscriberList"></div>
        <input id="newSubscriberEmail" />
        <input id="newSubscriberName" />
        <button onclick="addSubscriber()">Add</button>
        <div id="newsletterPostsList"></div>
        <div id="newsletterSendHistory"></div>
        <div id="newsletterRecentOpens"></div>
        <div id="newsletterRecentClicks"></div>
        <div id="newsletterPreviewModal" class="hidden">
            <button id="previewFullBtn" class="bg-brand-purple">Full HTML</button>
            <button id="previewSummaryBtn" class="bg-dark-elevated">AI Summary</button>
            <button id="regenerateSummaryBtn" class="hidden">Regenerate</button>
            <input id="newsletterSubject" value="" />
            <textarea id="newsletterIntro"></textarea>
            <input id="newsletterSchedule" type="datetime-local" value="" />
            <div id="newsletterPreviewContent"></div>
            <button id="sendNewsletterBtn">Send to All</button>
            <button onclick="sendTestNewsletter()">Send Test</button>
        </div>
        <div id="toastContainer"></div>
    `;
}

describe('Newsletter Module', () => {
    let newsletter;

    beforeEach(async () => {
        setupNewsletterDOM();
        vi.resetModules();

        // Mock window.showToast
        window.showToast = vi.fn();

        // Mock fetch globally
        global.fetch = createMockFetch([]);

        newsletter = await import('../../stats/js/newsletter.js');
    });

    describe('renderSubscribers', () => {
        it('displays subscriber emails in the list', async () => {
            // Need to set internal state - we'll test via init/loadSubscribers
            global.fetch = createMockFetch(MOCK_SUBSCRIBERS);

            // Re-import to use new fetch mock
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            // Trigger load
            await newsletter.init();

            const list = document.getElementById('subscriberList');
            // Verify emails appear in subscriber row elements (not just anywhere in HTML)
            const emailElements = list.querySelectorAll('.text-sm.text-dark-text');
            const emails = Array.from(emailElements).map(el => el.textContent);
            expect(emails).toContain('test@example.com');
            expect(emails).toContain('another@example.com');
            expect(emailElements.length).toBe(2); // Exactly 2 subscribers
        });

        it('shows subscriber name in parentheses when available', async () => {
            global.fetch = createMockFetch(MOCK_SUBSCRIBERS);
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('subscriberList');
            // Find the name span element (muted text after email)
            const nameSpan = list.querySelector('.text-xs.text-dark-muted');
            expect(nameSpan).toBeTruthy();
            expect(nameSpan.textContent).toBe('(Test User)');
        });

        it('shows remove button with correct data-subscriber-id', async () => {
            global.fetch = createMockFetch(MOCK_SUBSCRIBERS);
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('subscriberList');
            const removeBtn = list.querySelector('[data-subscriber-id="1"]');
            // Verify it's actually a button with correct properties (not just any element)
            expect(removeBtn).toBeTruthy();
            expect(removeBtn.tagName).toBe('BUTTON');
            expect(removeBtn.getAttribute('onclick')).toContain("removeSubscriber('1')");
        });

        it('updates subscriber count', async () => {
            global.fetch = createMockFetch(MOCK_SUBSCRIBERS);
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const count = document.getElementById('newsletterSubscriberCount');
            expect(count.textContent).toBe('2');
        });

        it('shows empty state when no subscribers', async () => {
            global.fetch = createMockFetch([]);
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('subscriberList');
            expect(list.innerHTML).toContain(STRINGS.noSubscribers);
        });

        it('escapes HTML in subscriber names to prevent XSS', async () => {
            const xssSubscriber = [{ id: '1', email: 'test@test.com', name: '<script>alert(1)</script>' }];
            global.fetch = createMockFetch(xssSubscriber);
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('subscriberList');
            expect(list.innerHTML).not.toContain('<script>');
            expect(list.innerHTML).toContain('&lt;script&gt;');
        });
    });

    describe('renderPosts', () => {
        it('displays post titles in the list', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('blog_posts')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_POSTS) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('newsletterPostsList');
            // Query post title elements specifically
            const postTitles = list.querySelectorAll('.text-sm.text-dark-text');
            const titles = Array.from(postTitles).map(el => el.textContent);
            expect(titles.some(t => t.includes('Test Post 1'))).toBe(true);
            expect(titles.some(t => t.includes('Test Post 2'))).toBe(true);
            expect(postTitles.length).toBe(2); // Exactly 2 posts
        });

        it('shows Preview button for each post', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('blog_posts')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_POSTS) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('newsletterPostsList');
            // Find actual button elements with onclick handlers
            const buttons = list.querySelectorAll('button');
            expect(buttons.length).toBe(2); // One button per post
            // Verify first button calls correct function with post_id
            expect(buttons[0].getAttribute('onclick')).toBe('openNewsletterPreview(1)');
            expect(buttons[0].textContent.trim()).toBe(STRINGS.preview);
        });
    });

    describe('renderSendHistory', () => {
        it('calculates open rate correctly for multiple different rates', async () => {
            // Test with multiple different open rates to verify calculation isn't hardcoded
            const variedSendHistory = [
                { id: '1', subject: 'Newsletter 30%', sent_at: '2025-12-14T10:00:00Z', status: 'sent', opens: 3, clicks: 1, recipient_count: 10 },
                { id: '2', subject: 'Newsletter 70%', sent_at: '2025-12-14T09:00:00Z', status: 'sent', opens: 7, clicks: 2, recipient_count: 10 }
            ];
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_sends')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(variedSendHistory) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('newsletterSendHistory');
            // Verify BOTH rates appear - proves calculation is dynamic
            expect(list.innerHTML).toContain('30%');
            expect(list.innerHTML).toContain('70%');
        });

        it('shows correct status color for sent', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_sends')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_SEND_HISTORY) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('newsletterSendHistory');
            // Find the status span element with green color for 'sent' status
            const statusSpan = list.querySelector('.text-brand-green');
            expect(statusSpan).toBeTruthy();
            expect(statusSpan.textContent).toBe('sent');
        });

        it('shows scheduled status for unsent newsletters', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_sends')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_SEND_HISTORY) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('newsletterSendHistory');
            // Find the orange status span for scheduled newsletters
            const scheduledSpan = list.querySelector('.text-brand-orange');
            expect(scheduledSpan).toBeTruthy();
            expect(scheduledSpan.textContent).toBe('scheduled');
        });
    });

    describe('renderRecentClicks', () => {
        it('truncates long URLs to show only path', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_clicks')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_RECENT_CLICKS) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            const list = document.getElementById('newsletterRecentClicks');
            // Verify the click item exists and contains the truncated URL
            const clickItem = list.querySelector('.bg-dark-elevated');
            expect(clickItem).toBeTruthy();
            // Path MUST be visible (not just "not broken")
            expect(clickItem.textContent).toContain('/very/long/path/to/article');
            // Full protocol+domain should NOT be in visible text
            expect(clickItem.textContent).not.toContain('https://example.com/very');
        });
    });

    describe('addSubscriber validation', () => {
        it('shows warning toast for empty email', async () => {
            document.getElementById('newSubscriberEmail').value = '';

            await newsletter.addSubscriber();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.enterEmail, 'warning');
        });
    });

    describe('setPreviewFormat', () => {
        it('shows regenerate button only for summary format', async () => {
            const regenerateBtn = document.getElementById('regenerateSummaryBtn');

            // Full format - regenerate hidden
            await newsletter.setPreviewFormat('full');
            expect(regenerateBtn.classList.contains('hidden')).toBe(true);

            // Summary format - regenerate visible
            await newsletter.setPreviewFormat('summary');
            expect(regenerateBtn.classList.contains('hidden')).toBe(false);
        });

        it('toggles button styling for selected format', async () => {
            const fullBtn = document.getElementById('previewFullBtn');
            const summaryBtn = document.getElementById('previewSummaryBtn');

            // Test summary format
            await newsletter.setPreviewFormat('summary');
            expect(summaryBtn.classList.contains('bg-brand-purple')).toBe(true);
            expect(fullBtn.classList.contains('bg-brand-purple')).toBe(false);

            // Test full format (verify it actually toggles, not just one state)
            await newsletter.setPreviewFormat('full');
            expect(fullBtn.classList.contains('bg-brand-purple')).toBe(true);
            expect(summaryBtn.classList.contains('bg-brand-purple')).toBe(false);
        });
    });

    describe('sendNewsletterRequest validation', () => {
        it('shows error toast for missing subject', async () => {
            // Mock config with test_email so sendTestNewsletter can run
            global.fetch = vi.fn((url) => {
                if (url.includes('app_settings')) {
                    return Promise.resolve({
                        ok: true,
                        json: () => Promise.resolve([{ setting_value: { test_email: 'test@test.com' } }])
                    });
                }
                if (url.includes('blog_posts')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_POSTS) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();

            // Open preview to set currentPreviewPost
            await newsletter.openNewsletterPreview(1);

            // Clear subject to test validation
            document.getElementById('newsletterSubject').value = '';
            document.getElementById('newsletterSchedule').value = ''; // No schedule

            await newsletter.sendTestNewsletter();

            // Should show error for missing subject (not warning for no recipients)
            expect(window.showToast).toHaveBeenCalledWith(STRINGS.enterSubject, 'error');
        });

        it('shows warning toast when schedule is in the past', async () => {
            // Set up DOM
            document.getElementById('newsletterSubject').value = 'Test Subject';
            document.getElementById('newsletterSchedule').value = '2020-01-01T00:00';

            // Mock fetch to return config with test_email set
            global.fetch = vi.fn((url) => {
                if (url.includes('app_settings')) {
                    return Promise.resolve({
                        ok: true,
                        json: () => Promise.resolve([{ setting_value: { test_email: 'test@test.com' } }])
                    });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            // Load config first
            await newsletter.init();

            // Reset DOM values after init (init may clear them)
            document.getElementById('newsletterSubject').value = 'Test Subject';
            document.getElementById('newsletterSchedule').value = '2020-01-01T00:00';

            // Open a preview to set currentPreviewPost
            await newsletter.openNewsletterPreview(1);

            // Reset values again after opening preview
            document.getElementById('newsletterSubject').value = 'Test Subject';
            document.getElementById('newsletterSchedule').value = '2020-01-01T00:00';

            await newsletter.sendTestNewsletter();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.schedulePast, 'warning');
        });
    });

    describe('regenerateSummary loading state', () => {
        it('disables button while regenerating', async () => {
            // Set up posts in DOM with proper mock
            global.fetch = vi.fn((url) => {
                if (url.includes('blog_posts')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_POSTS) });
                }
                if (url.includes('generate-newsletter-summary')) {
                    // Slow response for summary generation
                    return new Promise(resolve => setTimeout(() => {
                        resolve({ ok: true, json: () => Promise.resolve({ summary: '<p>Summary</p>' }) });
                    }, 50));
                }
                if (url.includes('preview-newsletter-content')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve({ processed_html: '<p>Processed</p>' }) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            // Initialize to load posts
            await newsletter.init();

            // Open preview for post 1 to set currentPreviewPost
            await newsletter.openNewsletterPreview(1);

            // Set to summary format to enable regenerate functionality
            await newsletter.setPreviewFormat('summary');

            const regenerateBtn = document.getElementById('regenerateSummaryBtn');

            // Start regenerate - should disable button immediately
            const regeneratePromise = newsletter.regenerateSummary();

            // Check button is disabled during operation
            expect(regenerateBtn.disabled).toBe(true);
            expect(regenerateBtn.textContent).toBe(STRINGS.regeneratingSummary);

            await regeneratePromise;

            // Button should be re-enabled after completion
            expect(regenerateBtn.disabled).toBe(false);
        });
    });

    describe('toggleNewsletterSettings', () => {
        beforeEach(() => {
            document.body.innerHTML += `
                <div id="newsletterSettingsPanel" class="hidden"></div>
                <svg id="newsletterSettingsChevron"></svg>
            `;
        });

        it('toggles panel visibility', () => {
            const panel = document.getElementById('newsletterSettingsPanel');

            newsletter.toggleNewsletterSettings();
            expect(panel.classList.contains('hidden')).toBe(false);

            newsletter.toggleNewsletterSettings();
            expect(panel.classList.contains('hidden')).toBe(true);
        });
    });

    describe('removeSubscriber', () => {
        it('shows confirmation dialog before removing', async () => {
            window.confirm = vi.fn(() => false);

            await newsletter.removeSubscriber('1');

            expect(window.confirm).toHaveBeenCalledWith(STRINGS.removeConfirm);
        });

        it('does not call API if user cancels confirmation', async () => {
            global.fetch = vi.fn();
            window.confirm = vi.fn(() => false);

            await newsletter.removeSubscriber('1');

            // fetch should not have been called since user cancelled
            expect(global.fetch).not.toHaveBeenCalled();
        });
    });

    describe('closeNewsletterPreview', () => {
        it('hides modal and clears preview state', async () => {
            const modal = document.getElementById('newsletterPreviewModal');

            // First open the preview to set state
            global.fetch = vi.fn((url) => {
                if (url.includes('blog_posts')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_POSTS) });
                }
                if (url.includes('preview-newsletter-content')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve({ processed_html: '<p>Test</p>' }) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            // Open preview to show modal
            await newsletter.openNewsletterPreview(1);
            expect(modal.classList.contains('hidden')).toBe(false);

            // Close preview
            newsletter.closeNewsletterPreview();
            expect(modal.classList.contains('hidden')).toBe(true);
        });
    });

    describe('setPreviewTheme', () => {
        beforeEach(() => {
            document.body.innerHTML += `
                <button id="previewLightBtn" class="bg-brand-purple text-white"></button>
                <button id="previewDarkBtn" class="bg-dark-elevated text-dark-muted"></button>
            `;
        });

        it('applies dark theme button styles when theme is dark', () => {
            const darkBtn = document.getElementById('previewDarkBtn');
            const lightBtn = document.getElementById('previewLightBtn');

            newsletter.setPreviewTheme('dark');

            expect(darkBtn.classList.contains('bg-brand-purple')).toBe(true);
            expect(darkBtn.classList.contains('text-white')).toBe(true);
            expect(lightBtn.classList.contains('bg-dark-elevated')).toBe(true);
        });

        it('applies light theme button styles when theme is light', () => {
            // First set to dark
            newsletter.setPreviewTheme('dark');

            // Then set back to light
            newsletter.setPreviewTheme('light');

            const lightBtn = document.getElementById('previewLightBtn');
            const darkBtn = document.getElementById('previewDarkBtn');

            expect(lightBtn.classList.contains('bg-brand-purple')).toBe(true);
            expect(darkBtn.classList.contains('bg-dark-elevated')).toBe(true);
        });
    });

    describe('sendNewsletter', () => {
        it('shows no recipients warning when subscriber list is empty', async () => {
            // Mock empty subscribers
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_subscribers')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();
            await newsletter.sendNewsletter();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.noRecipients, 'warning');
        });

        it('shows confirmation dialog with subscriber count', async () => {
            // Mock with subscribers
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_subscribers')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_SUBSCRIBERS) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            window.confirm = vi.fn(() => false);
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.init();
            await newsletter.sendNewsletter();

            expect(window.confirm).toHaveBeenCalledWith(STRINGS.sendConfirm.replace('{count}', '2'));
        });
    });

    describe('processNotificationBatches', () => {
        beforeEach(() => {
            document.body.innerHTML += `
                <button id="processNotificationsBtn">Process Queued Notifications</button>
                <span id="notificationQueueStatus"></span>
            `;
        });

        it('disables button and shows loading text while processing', async () => {
            // Mock slow API response
            global.fetch = vi.fn(() => new Promise(resolve => setTimeout(() => {
                resolve({ ok: true, json: () => Promise.resolve({ status: 'ok', processed: 0, digest_sent: true }) });
            }, 50)));

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            const btn = document.getElementById('processNotificationsBtn');
            const processPromise = newsletter.processNotificationBatches();

            // Button should be disabled immediately
            expect(btn.disabled).toBe(true);
            expect(btn.textContent).toBe(STRINGS.processingBatches);

            await processPromise;

            // Button should be re-enabled after completion
            expect(btn.disabled).toBe(false);
        });

        it('shows success message when events are processed', async () => {
            global.fetch = vi.fn(() => Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ status: 'ok', processed: 5, digest_sent: true })
            }));

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.processNotificationBatches();

            // Verify toast was called with the exact processed message template
            // Using the actual STRINGS template prevents false positives like "5 errors"
            const expectedMessage = STRINGS.processedEvents.replace('{processed}', '5');
            expect(window.showToast).toHaveBeenCalledWith(expectedMessage, 'success');
            // Status element should also show the same message
            const status = document.getElementById('notificationQueueStatus');
            expect(status.textContent).toBe(expectedMessage);
        });

        it('shows no queued notifications message when queue is empty', async () => {
            global.fetch = vi.fn(() => Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ status: 'ok', processed: 0, digest_sent: true })
            }));

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.processNotificationBatches();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.noQueuedNotifications, 'success');
        });

        it('shows error toast on API failure', async () => {
            global.fetch = vi.fn(() => Promise.resolve({
                ok: false,
                status: 500
            }));

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.processNotificationBatches();

            expect(window.showToast).toHaveBeenCalledWith(
                expect.stringContaining('500'),
                'error'
            );
        });

        it('handles skipped status from API', async () => {
            global.fetch = vi.fn(() => Promise.resolve({
                ok: true,
                json: () => Promise.resolve({ status: 'skipped', reason: 'Notifications not configured' })
            }));

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');

            await newsletter.processNotificationBatches();

            expect(window.showToast).toHaveBeenCalledWith('Notifications not configured', 'info');
        });
    });

    describe('formatDate', () => {
        it('returns N/A for null input', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');
            expect(newsletter.formatDate(null)).toBe(STRINGS.notAvailable);
        });

        it('returns N/A for empty string input', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');
            expect(newsletter.formatDate('')).toBe(STRINGS.notAvailable);
        });

        it('returns N/A for invalid date string', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');
            expect(newsletter.formatDate('not-a-valid-date')).toBe(STRINGS.notAvailable);
        });

        it('returns date only when includeTime is false', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');
            const result = newsletter.formatDate('2025-12-15T10:30:00Z', false);
            // Should not include time components like "10:30"
            expect(result).not.toContain(':');
        });

        it('returns date and time when includeTime is true', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');
            const result = newsletter.formatDate('2025-12-15T10:30:00Z', true);
            // Should include time (colon indicates time component)
            expect(result).toContain(':');
        });
    });

    describe('sendNewsletter', () => {
        beforeEach(() => {
            document.body.innerHTML += `
                <button id="sendNewsletterBtn">Send to All</button>
            `;
        });

        it('shows error when subject is empty', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_subscribers')) {
                    return Promise.resolve({
                        ok: true,
                        json: () => Promise.resolve(MOCK_SUBSCRIBERS)
                    });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([{ setting_value: {} }]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            window.confirm = vi.fn(() => true); // Confirm the send
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            // Set empty subject
            document.getElementById('newsletterSubject').value = '';

            await newsletter.sendNewsletter();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.enterSubject, 'error');
        });

        it('shows no recipients error when no subscribers', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_subscribers')) {
                    return Promise.resolve({
                        ok: true,
                        json: () => Promise.resolve([]) // No subscribers
                    });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([{ setting_value: {} }]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            // Set up valid subject
            document.getElementById('newsletterSubject').value = 'Test Subject';

            await newsletter.sendNewsletter();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.noRecipients, 'warning');
        });

        it('shows confirmation dialog before sending', async () => {
            global.fetch = vi.fn((url) => {
                if (url.includes('newsletter_subscribers')) {
                    return Promise.resolve({
                        ok: true,
                        json: () => Promise.resolve(MOCK_SUBSCRIBERS)
                    });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([{ setting_value: {} }]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            window.confirm = vi.fn(() => false); // User cancels
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            // Set up valid subject and open preview to set currentPreviewPost
            document.getElementById('newsletterSubject').value = 'Test Subject';

            await newsletter.sendNewsletter();

            // Confirm dialog should have been shown with exact confirmation message
            // Using the actual STRINGS template prevents false positives
            const expectedConfirm = STRINGS.sendConfirm.replace('{count}', '2');
            expect(window.confirm).toHaveBeenCalledWith(expectedConfirm);
        });
    });

    describe('sendTestNewsletter', () => {
        it('shows error when test email not configured', async () => {
            global.fetch = vi.fn(() => Promise.resolve({
                ok: true,
                json: () => Promise.resolve([{ setting_value: {} }]) // No test_email
            }));

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            await newsletter.sendTestNewsletter();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.setTestEmail, 'warning');
        });
    });

    describe('saveAllNewsletterSettings', () => {
        beforeEach(() => {
            document.body.innerHTML += `
                <input id="newsletterFromName" value="Test Name" />
                <input id="newsletterFromEmail" value="test@example.com" />
                <input id="newsletterReplyTo" value="reply@example.com" />
                <input id="newsletterTestEmail" value="testonly@example.com" />
                <input id="newsletterNotificationEmail" value="notify@example.com" />
                <input id="newsletterSubjectPrefix" value="News:" />
                <input id="newsletterPreheader" value="Preview text" />
                <textarea id="newsletterDefaultIntro">Default intro</textarea>
                <input id="newsletterMinWords" type="number" value="500" />
                <input id="newsletterMaxWords" type="number" value="750" />
                <textarea id="newsletterSummaryPrompt">Summary prompt</textarea>
                <input id="newsletterUseResendNotify" type="checkbox" checked />
                <button onclick="saveAllNewsletterSettings()">Save Settings</button>
            `;
        });

        it('collects all form field values and sends to API', async () => {
            global.fetch = vi.fn((url, options) => {
                if (url.includes('app_settings') && options?.method === 'PATCH') {
                    return Promise.resolve({ ok: true });
                }
                if (url.includes('app_settings')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([{ setting_value: {} }]) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            // Explicitly set checkbox checked (HTML attribute doesn't always set property)
            const checkbox = document.getElementById('newsletterUseResendNotify');
            if (checkbox) checkbox.checked = true;

            await newsletter.saveAllNewsletterSettings();

            // Find the PATCH call
            const patchCall = global.fetch.mock.calls.find(
                ([url, opts]) => url.includes('app_settings') && opts?.method === 'PATCH'
            );
            expect(patchCall).toBeTruthy();

            // Verify body contains collected values
            const body = JSON.parse(patchCall[1].body);
            expect(body.setting_value.from_name).toBe('Test Name');
            expect(body.setting_value.from_email).toBe('test@example.com');
            expect(body.setting_value.summary_min_words).toBe(500);
            expect(body.setting_value.use_resend_for_notifications).toBe(true);
        });

        it('shows success toast after saving', async () => {
            global.fetch = vi.fn((url, options) => {
                if (url.includes('app_settings') && options?.method === 'PATCH') {
                    return Promise.resolve({ ok: true });
                }
                if (url.includes('app_settings')) {
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([{ setting_value: {} }]) });
                }
                return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
            });

            vi.resetModules();
            window.showToast = vi.fn();
            newsletter = await import('../../stats/js/newsletter.js');
            await newsletter.init();

            await newsletter.saveAllNewsletterSettings();

            expect(window.showToast).toHaveBeenCalledWith(STRINGS.saved, 'success');
        });
    });

    describe('parseUtmContent', () => {
        it('returns display label for known utm_content values', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            expect(newsletter.parseUtmContent(
                'https://example.com/updates?utm_content=banner'
            )).toBe('Banner');

            expect(newsletter.parseUtmContent(
                'https://example.com/page?utm_content=read_more'
            )).toBe('Read More');

            expect(newsletter.parseUtmContent(
                'https://example.com/page?utm_content=inline'
            )).toBe('Link');
        });

        it('returns utm_content value as-is for unknown values', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            expect(newsletter.parseUtmContent(
                'https://example.com/page?utm_content=custom_button'
            )).toBe('custom_button');
        });

        it('returns null when url has no utm_content parameter', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            expect(newsletter.parseUtmContent(
                'https://example.com/page?utm_source=newsletter'
            )).toBeNull();
        });

        it('returns null for invalid URL', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            expect(newsletter.parseUtmContent('not-a-valid-url')).toBeNull();
        });

        it('returns null for null/undefined input', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            expect(newsletter.parseUtmContent(null)).toBeNull();
            expect(newsletter.parseUtmContent(undefined)).toBeNull();
        });
    });

    describe('Activity Log', () => {
        const MOCK_OPENS = [
            { id: '1', email: 'alice@example.com', opened_at: '2025-12-15T10:00:00Z', newsletter_sends: { subject: 'Newsletter A' } },
            { id: '2', email: 'bob@example.com', opened_at: '2025-12-15T09:00:00Z', newsletter_sends: { subject: 'Newsletter B' } }
        ];

        const MOCK_CLICKS = [
            { id: '3', email: 'charlie@example.com', clicked_at: '2025-12-15T11:00:00Z', url: 'https://test.com?utm_content=banner', newsletter_sends: { subject: 'Newsletter A' } }
        ];

        function setupActivityLogDOM() {
            document.body.innerHTML = `
                <select id="activityLogDateRange"><option value="7d" selected>7d</option></select>
                <select id="activityLogType"><option value="all" selected>All</option></select>
                <input id="activityLogEmail" value="" />
                <div id="activityLogResults"></div>
                <div id="activityLogPagination" class="hidden">
                    <span id="activityLogCount"></span>
                    <span id="activityLogPage"></span>
                    <button id="activityLogPrev"></button>
                    <button id="activityLogNext"></button>
                </div>
                <span id="activitySortType"></span>
                <span id="activitySortEmail"></span>
                <span id="activitySortTimestamp"></span>
            `;
        }

        describe('loadActivityLog', () => {
            it('fetches opens and clicks and renders merged results', async () => {
                setupActivityLogDOM();
                vi.resetModules();

                let fetchCallCount = 0;
                global.fetch = vi.fn((url) => {
                    fetchCallCount++;
                    if (url.includes('newsletter_opens')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_OPENS) });
                    }
                    if (url.includes('newsletter_clicks')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_CLICKS) });
                    }
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Should fetch both opens and clicks
                expect(fetchCallCount).toBeGreaterThanOrEqual(2);

                // Results should be rendered
                const resultsEl = document.getElementById('activityLogResults');
                expect(resultsEl.innerHTML).toContain('alice@example.com');
                expect(resultsEl.innerHTML).toContain('bob@example.com');
                expect(resultsEl.innerHTML).toContain('charlie@example.com');
            });

            it('shows error message on fetch failure', async () => {
                setupActivityLogDOM();
                vi.resetModules();

                global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                const resultsEl = document.getElementById('activityLogResults');
                expect(resultsEl.innerHTML).toContain('Failed');
            });

            it('applies date range filter to query', async () => {
                setupActivityLogDOM();
                document.getElementById('activityLogDateRange').value = '24h';
                vi.resetModules();

                let capturedUrls = [];
                global.fetch = vi.fn((url) => {
                    capturedUrls.push(url);
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Should include date filter in URL
                const opensUrl = capturedUrls.find(u => u.includes('newsletter_opens'));
                expect(opensUrl).toContain('opened_at=gte.');
            });

            it('applies email search filter to query', async () => {
                setupActivityLogDOM();
                document.getElementById('activityLogEmail').value = 'test@';
                vi.resetModules();

                let capturedUrls = [];
                global.fetch = vi.fn((url) => {
                    capturedUrls.push(url);
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Should include email filter in URL
                const opensUrl = capturedUrls.find(u => u.includes('newsletter_opens'));
                expect(opensUrl).toContain('email=ilike');
                expect(opensUrl).toContain('test%40'); // @ encoded
            });

            it('filters by event type when opens selected', async () => {
                // Set up DOM with filter pre-set to 'opens'
                document.body.innerHTML = `
                    <select id="activityLogDateRange"><option value="7d" selected>7d</option></select>
                    <select id="activityLogType">
                        <option value="all">All</option>
                        <option value="opens" selected>Opens Only</option>
                        <option value="clicks">Clicks Only</option>
                    </select>
                    <input id="activityLogEmail" value="" />
                    <div id="activityLogResults"></div>
                    <div id="activityLogPagination" class="hidden">
                        <span id="activityLogCount"></span>
                        <span id="activityLogPage"></span>
                        <button id="activityLogPrev"></button>
                        <button id="activityLogNext"></button>
                    </div>
                    <span id="activitySortType"></span>
                    <span id="activitySortEmail"></span>
                    <span id="activitySortTimestamp"></span>
                `;
                vi.resetModules();

                global.fetch = vi.fn((url) => {
                    if (url.includes('newsletter_opens')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_OPENS) });
                    }
                    if (url.includes('newsletter_clicks')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_CLICKS) });
                    }
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Results should only contain opens (alice, bob), not clicks (charlie)
                const resultsEl = document.getElementById('activityLogResults');
                expect(resultsEl.innerHTML).toContain('alice@example.com');
                expect(resultsEl.innerHTML).toContain('bob@example.com');
                expect(resultsEl.innerHTML).not.toContain('charlie@example.com');
            });
        });

        describe('sortActivityLog', () => {
            it('toggles sort direction when clicking same column', async () => {
                setupActivityLogDOM();
                vi.resetModules();

                global.fetch = vi.fn(() => Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve(MOCK_OPENS)
                }));

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Default sort is timestamp desc
                const timestampIndicator = document.getElementById('activitySortTimestamp');
                expect(timestampIndicator.textContent).toBe('↓');

                // Click timestamp again - should toggle to asc
                newsletter.sortActivityLog('timestamp');
                expect(timestampIndicator.textContent).toBe('↑');

                // Click again - back to desc
                newsletter.sortActivityLog('timestamp');
                expect(timestampIndicator.textContent).toBe('↓');
            });

            it('sorts by email alphabetically', async () => {
                setupActivityLogDOM();
                vi.resetModules();

                // Only return opens data to avoid duplicates
                global.fetch = vi.fn((url) => {
                    if (url.includes('newsletter_opens')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_OPENS) });
                    }
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Sort by email (default asc for non-timestamp)
                newsletter.sortActivityLog('email');

                const resultsEl = document.getElementById('activityLogResults');
                // Get unique emails in order of appearance
                const emailMatches = resultsEl.innerHTML.match(/[a-z]+@example\.com/g);

                // alice should come before bob alphabetically (asc)
                expect(emailMatches[0]).toBe('alice@example.com');
                expect(emailMatches[1]).toBe('bob@example.com');
            });

            it('sorts by type grouping opens and clicks', async () => {
                setupActivityLogDOM();
                vi.resetModules();

                global.fetch = vi.fn((url) => {
                    if (url.includes('newsletter_opens')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_OPENS) });
                    }
                    if (url.includes('newsletter_clicks')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_CLICKS) });
                    }
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();

                // Sort by type ascending (clicks come before opens alphabetically)
                newsletter.sortActivityLog('type');

                const resultsEl = document.getElementById('activityLogResults');
                const typeMatches = resultsEl.innerHTML.match(/>Click<|>Open</g);

                // Click should come first when sorted asc
                expect(typeMatches[0]).toBe('>Click<');
            });
        });

        describe('exportActivityLog', () => {
            it('creates CSV with correct headers and data', async () => {
                setupActivityLogDOM();
                vi.resetModules();

                global.fetch = vi.fn((url) => {
                    if (url.includes('newsletter_opens')) {
                        return Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_OPENS) });
                    }
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                // Mock URL.createObjectURL and document.createElement
                const mockUrl = 'blob:test';
                global.URL.createObjectURL = vi.fn(() => mockUrl);
                global.URL.revokeObjectURL = vi.fn();

                let downloadedHref = null;
                let downloadedFilename = null;
                const mockClick = vi.fn();
                const originalCreateElement = document.createElement.bind(document);
                document.createElement = vi.fn((tag) => {
                    const el = originalCreateElement(tag);
                    if (tag === 'a') {
                        Object.defineProperty(el, 'href', {
                            set: (v) => { downloadedHref = v; },
                            get: () => downloadedHref
                        });
                        Object.defineProperty(el, 'download', {
                            set: (v) => { downloadedFilename = v; },
                            get: () => downloadedFilename
                        });
                        el.click = mockClick;
                    }
                    return el;
                });

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();
                newsletter.exportActivityLog();

                // Verify CSV was created and download triggered
                expect(global.URL.createObjectURL).toHaveBeenCalled();
                expect(mockClick).toHaveBeenCalled();
                expect(downloadedFilename).toContain('newsletter-activity-');
                expect(downloadedFilename).toContain('.csv');
            });

            it('shows warning when no data to export', async () => {
                setupActivityLogDOM();
                vi.resetModules();
                window.showToast = vi.fn();

                global.fetch = vi.fn(() => Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve([])
                }));

                newsletter = await import('../../stats/js/newsletter.js');
                await newsletter.loadActivityLog();
                newsletter.exportActivityLog();

                expect(window.showToast).toHaveBeenCalledWith(
                    expect.stringContaining('No data'),
                    'warning'
                );
            });
        });

        describe('debounceActivitySearch', () => {
            it('delays loadActivityLog call', async () => {
                setupActivityLogDOM();
                vi.resetModules();
                vi.useFakeTimers();

                let loadCount = 0;
                global.fetch = vi.fn(() => {
                    loadCount++;
                    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
                });

                newsletter = await import('../../stats/js/newsletter.js');

                // Multiple rapid calls should be debounced
                newsletter.debounceActivitySearch();
                newsletter.debounceActivitySearch();
                newsletter.debounceActivitySearch();

                // Before timer fires, no additional loads
                expect(loadCount).toBe(0);

                // After 300ms, should trigger one load
                await vi.advanceTimersByTimeAsync(350);

                // Only 2 fetches (opens + clicks) from single debounced call
                expect(loadCount).toBe(2);

                vi.useRealTimers();
            });
        });
    });

    describe('Delete Send Modal', () => {
        it('renders confirmation modal with correct counts', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            newsletter.showDeleteConfirmModal('test-uuid-123', { opens: 5, clicks: 2, queue: 1 });

            const modal = document.getElementById('delete-send-modal');
            expect(modal).toBeTruthy();
            expect(modal.textContent).toContain('5 open records');
            expect(modal.textContent).toContain('2 click records');
            expect(modal.textContent).toContain('1 pending notifications');
            expect(modal.textContent).toContain('Delete Send?');
            expect(modal.textContent).toContain('cannot be undone');

            // Cleanup
            modal.remove();
        });

        it('renders modal with zero counts correctly', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            newsletter.showDeleteConfirmModal('test-uuid-456', { opens: 0, clicks: 0, queue: 0 });

            const modal = document.getElementById('delete-send-modal');
            expect(modal).toBeTruthy();
            expect(modal.textContent).toContain('0 open records');
            expect(modal.textContent).toContain('0 click records');
            expect(modal.textContent).toContain('0 pending notifications');

            // Cleanup
            modal.remove();
        });

        it('removes modal when closeDeleteModal called', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            // Create modal first
            newsletter.showDeleteConfirmModal('test-uuid-789', { opens: 0, clicks: 0, queue: 0 });
            expect(document.getElementById('delete-send-modal')).toBeTruthy();

            // Close it
            newsletter.closeDeleteModal();
            expect(document.getElementById('delete-send-modal')).toBeNull();
        });

        it('closeDeleteModal does not error when modal does not exist', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            // Should not throw
            expect(() => newsletter.closeDeleteModal()).not.toThrow();
        });
    });

    describe('Email Blocklist Filter', () => {
        it('returns unmodified URL when blocklist empty', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const baseUrl = 'https://test.supabase.co/rest/v1/newsletter_opens?select=*';
            // Pass empty array directly for testing
            const result = newsletter.applyEmailBlocklist(baseUrl, 'email', []);

            expect(result).toBe(baseUrl);
        });

        it('applies NOT IN filter when blocklist has one email', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const baseUrl = 'https://test.supabase.co/rest/v1/newsletter_opens?select=*';
            // Pass blocked emails directly for testing
            const result = newsletter.applyEmailBlocklist(baseUrl, 'email', ['test@example.com']);

            expect(result).toContain('email=not.in.');
            expect(result).toContain('test@example.com');
        });

        it('applies NOT IN filter with multiple emails', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const baseUrl = 'https://test.supabase.co/rest/v1/newsletter_opens?select=*';
            // Pass multiple blocked emails directly for testing
            const result = newsletter.applyEmailBlocklist(baseUrl, 'email', ['test1@example.com', 'test2@example.com']);

            expect(result).toContain('email=not.in.');
            expect(result).toContain('test1@example.com');
            expect(result).toContain('test2@example.com');
        });

        it('uses custom email field name when provided', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const baseUrl = 'https://test.supabase.co/rest/v1/table?select=*';
            const result = newsletter.applyEmailBlocklist(baseUrl, 'user_email', ['blocked@test.com']);

            expect(result).toContain('user_email=not.in.');
            expect(result).toContain('blocked@test.com');
        });

        it('adds ? when URL has no query params', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const baseUrl = 'https://test.supabase.co/rest/v1/newsletter_opens';
            const result = newsletter.applyEmailBlocklist(baseUrl, 'email', ['test@example.com']);

            expect(result).toContain('?email=not.in.');
        });

        it('adds & when URL already has query params', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const baseUrl = 'https://test.supabase.co/rest/v1/newsletter_opens?select=*';
            const result = newsletter.applyEmailBlocklist(baseUrl, 'email', ['test@example.com']);

            expect(result).toContain('&email=not.in.');
        });
    });

    describe('removePrefersDarkMedia (#271)', () => {
        it('removes @media (prefers-color-scheme: dark) block', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const input = '<style>body{} @media (prefers-color-scheme: dark) { .foo{color:white} } .bar{}</style>';
            const result = newsletter.removePrefersDarkMedia(input);

            expect(result).not.toContain('prefers-color-scheme');
            expect(result).toContain('.bar{}');
        });

        it('preserves other @media rules like max-width', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const input = '@media (max-width: 600px) { .foo{} }';
            const result = newsletter.removePrefersDarkMedia(input);

            expect(result).toContain('max-width: 600px');
        });

        it('handles nested braces correctly', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const input = '@media (prefers-color-scheme: dark) { .a{} .b{} }';
            const result = newsletter.removePrefersDarkMedia(input);

            expect(result.trim()).toBe('');
        });

        it('returns unchanged when no dark media block present', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const input = '.foo { color: red; }';
            const result = newsletter.removePrefersDarkMedia(input);

            expect(result).toBe(input);
        });

        it('removes multiple dark media blocks', async () => {
            vi.resetModules();
            newsletter = await import('../../stats/js/newsletter.js');

            const input = '@media (prefers-color-scheme: dark) { .a{} } .between{} @media (prefers-color-scheme: dark) { .b{} }';
            const result = newsletter.removePrefersDarkMedia(input);

            expect(result).not.toContain('prefers-color-scheme');
            expect(result).toContain('.between{}');
        });
    });
});
