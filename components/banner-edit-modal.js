// Banner Edit Modal Component - Modal for editing banner text
// Allows users to edit the banner with auto-save and realtime sync

import quotesAPI from '../js/quotes.js';
import { LocationUtils } from '../shared/utils.js';

export class BannerEditModal {
    constructor() {
        this.modalElement = null;
        this.onSave = null; // Callback after successful save
        this.createModal();
    }

    createModal() {
        // Check if modal already exists
        if (document.getElementById('banner-edit-modal')) {
            this.modalElement = document.getElementById('banner-edit-modal');
            return;
        }

        // Create modal HTML
        const modal = document.createElement('div');
        modal.id = 'banner-edit-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 hidden';
        modal.innerHTML = `
            <link rel="stylesheet" href="/styles.css">
            <svg width="0" height="0" style="position: absolute;">
                <defs>
                    <clipPath id="torn-paper-banner" clipPathUnits="objectBoundingBox">
                        <path d="M 0.01,0.05 Q 0.02,0.01 0.05,0.01 L 0.15,0.02 Q 0.25,0.01 0.35,0.015 L 0.45,0.01 Q 0.55,0.015 0.65,0.01 L 0.75,0.015 Q 0.85,0.01 0.95,0.02 Q 0.98,0.01 0.99,0.05 L 0.985,0.15 Q 0.99,0.25 0.985,0.35 L 0.99,0.45 Q 0.985,0.55 0.99,0.65 L 0.985,0.75 Q 0.99,0.85 0.985,0.95 Q 0.99,0.98 0.95,0.99 L 0.85,0.985 Q 0.75,0.99 0.65,0.985 L 0.55,0.99 Q 0.45,0.985 0.35,0.99 L 0.25,0.985 Q 0.15,0.99 0.05,0.985 Q 0.02,0.99 0.01,0.95 L 0.015,0.85 Q 0.01,0.75 0.015,0.65 L 0.01,0.55 Q 0.015,0.45 0.01,0.35 L 0.015,0.25 Q 0.01,0.15 0.015,0.05 Z" />
                    </clipPath>
                </defs>
            </svg>
            <div id="banner-edit-modal-inner" class="max-w-2xl w-full p-4 sm:p-6 relative">
                <div class="absolute top-3 right-3 sm:top-4 sm:right-4">
                    <button class="text-gray-500 hover:text-gray-700 text-2xl leading-none px-1 touch-manipulation"
                            id="close-edit-modal-btn">
                        &times;
                    </button>
                </div>
                <div id="banner-edit-modal-content">
                    <h2 class="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 pr-8">Message in a Bottle</h2>
                    <p class="text-xs sm:text-sm mb-3">
                        Toss a quote, message, thought, or some words of wisdom into the ocean. Whatever you write will float here for the next 24 hours before the tide washes it away.
                    </p>
                    <textarea
                        id="banner-text-input"
                        class="w-full p-2.5 sm:p-3 rounded-lg focus:ring-2 focus:outline-none resize-none text-sm sm:text-base"
                        rows="4"
                        placeholder="Write your message here"
                        accept-charset="UTF-8"
                    ></textarea>
                    <input
                        type="text"
                        id="banner-author-input"
                        class="w-full mt-3 p-2.5 sm:p-3 rounded-lg focus:ring-2 focus:outline-none text-sm sm:text-base"
                        placeholder="Signed by... (optional)"
                    />
                    <div id="banner-save-feedback" class="mt-2 text-sm hidden"></div>
                    <div class="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 mt-4">
                        <button
                            id="cancel-edit-btn"
                            class="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg transition touch-manipulation font-medium"
                        >
                            Cancel
                        </button>
                        <button
                            id="save-banner-btn"
                            class="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg transition touch-manipulation font-medium"
                        >
                            Save
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        this.modalElement = modal;

        // Set up event handlers
        this.setupEventHandlers();
    }

    setupEventHandlers() {
        const saveBtn = document.getElementById('save-banner-btn');
        const cancelBtn = document.getElementById('cancel-edit-btn');
        const closeBtn = document.getElementById('close-edit-modal-btn');
        const textarea = document.getElementById('banner-text-input');

        // Save button handler
        if (saveBtn) {
            saveBtn.onclick = () => this.saveBanner();
        }

        // Cancel button handler
        if (cancelBtn) {
            cancelBtn.onclick = () => this.hide();
        }

        // Close button handler
        if (closeBtn) {
            closeBtn.onclick = () => this.hide();
        }

        // Textarea enter key handler (Ctrl+Enter or Cmd+Enter to save)
        if (textarea) {
            textarea.addEventListener('keydown', (e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    this.saveBanner();
                }
            });
        }

        // Close on backdrop click
        this.modalElement.addEventListener('click', (e) => {
            if (e.target === this.modalElement) {
                this.hide();
            }
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.modalElement.classList.contains('hidden')) {
                this.hide();
            }
        });
    }

    async show(currentText = '', currentAuthor = '') {
        if (!this.modalElement) return;

        const textarea = document.getElementById('banner-text-input');
        const authorInput = document.getElementById('banner-author-input');
        const feedback = document.getElementById('banner-save-feedback');

        // Set current text and author
        if (textarea) {
            textarea.value = currentText;
            textarea.focus();
        }

        if (authorInput) {
            authorInput.value = currentAuthor;
        }

        // Clear feedback
        if (feedback) {
            feedback.classList.add('hidden');
            feedback.textContent = '';
        }

        this.modalElement.classList.remove('hidden');

        // Track modal open if analytics available
        if (window.trackCustomEvent) {
            window.trackCustomEvent('banner_edit_modal_opened', {
                has_existing_text: !!currentText
            });
        }
    }

    hide() {
        if (this.modalElement) {
            this.modalElement.classList.add('hidden');
        }
    }

    async saveBanner() {
        const textarea = document.getElementById('banner-text-input');
        const authorInput = document.getElementById('banner-author-input');
        const saveBtn = document.getElementById('save-banner-btn');
        const feedback = document.getElementById('banner-save-feedback');

        if (!textarea || !saveBtn || !feedback) return;

        const text = textarea.value.trim();
        const author = authorInput?.value.trim() || null;

        // Validate
        if (!text) {
            this.showFeedback('Please enter some text', 'error');
            return;
        }

        // Disable button during save
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
            // Get location info
            const locationInfo = await this.getLocationInfo();

            // Save to database
            const result = await quotesAPI.saveUserBannerText(
                text,
                author,
                locationInfo.ip_address,
                {
                    country: locationInfo.country,
                    region: locationInfo.region,
                    city: locationInfo.city
                }
            );

            if (result.success) {
                this.showFeedback('Your message has been cast into the ocean...', 'success');

                // Track save event
                if (window.trackCustomEvent) {
                    window.trackCustomEvent('banner_text_saved', {
                        text_length: text.length,
                        has_author: !!author,
                        location: locationInfo.city || 'Unknown'
                    });
                }

                // Call onSave callback if set
                if (this.onSave) {
                    await this.onSave();
                }

                // Close modal after short delay
                setTimeout(() => {
                    this.hide();
                }, 1000);
            } else {
                this.showFeedback('Error saving: ' + result.error, 'error');
            }
        } catch (error) {
            this.showFeedback('Error saving: ' + error.message, 'error');
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save';
        }
    }

    showFeedback(message, type = 'success') {
        const feedback = document.getElementById('banner-save-feedback');
        if (!feedback) return;

        feedback.textContent = message;
        feedback.className = `mt-2 text-sm ${type === 'error' ? 'text-red-600' : 'text-green-600'}`;
        feedback.classList.remove('hidden');
    }

    async getLocationInfo() {
        return await LocationUtils.getIPv4Location();
    }

    // Set the save callback
    setSaveHandler(handler) {
        this.onSave = handler;
    }
}

// Export singleton instance for reuse
export const bannerEditModal = new BannerEditModal();
