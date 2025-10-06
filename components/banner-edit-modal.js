// Banner Edit Modal Component - Modal for editing banner text
// Allows users to edit the banner with auto-save and realtime sync

import quotesAPI from '../js/quotes.js';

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
            <div id="banner-edit-modal-inner" class="bg-white rounded-lg shadow-xl max-w-2xl w-full p-6 relative">
                <div class="absolute top-4 right-4">
                    <button class="text-gray-500 hover:text-gray-700 text-2xl leading-none px-1"
                            id="close-edit-modal-btn">
                        &times;
                    </button>
                </div>
                <div id="banner-edit-modal-content" class="text-gray-800 pr-8">
                    <h2 class="text-xl font-semibold mb-4">Edit Banner Text</h2>
                    <p class="text-sm text-gray-600 mb-3">
                        Share your own quote, message, or thought with everyone visiting this site.
                        Your edit will display for 24 hours before reverting to the daily quote.
                    </p>
                    <textarea
                        id="banner-text-input"
                        class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-gray-800"
                        rows="4"
                        placeholder="Click here to add your own quote or message..."
                        accept-charset="UTF-8"
                    ></textarea>
                    <input
                        type="text"
                        id="banner-author-input"
                        class="w-full mt-3 p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-800"
                        placeholder="Author (optional)"
                    />
                    <div id="banner-save-feedback" class="mt-2 text-sm hidden"></div>
                    <div class="flex justify-end gap-3 mt-4">
                        <button
                            id="cancel-edit-btn"
                            class="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition"
                        >
                            Cancel
                        </button>
                        <button
                            id="save-banner-btn"
                            class="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition"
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
                locationInfo.ip,
                {
                    country: locationInfo.country,
                    region: locationInfo.region,
                    city: locationInfo.city
                }
            );

            if (result.success) {
                this.showFeedback('Saved successfully!', 'success');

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
        try {
            // Use ipapi.co for location data
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();

            return {
                ip: data.ip || null,
                country: data.country_name || null,
                region: data.region || null,
                city: data.city || null
            };
        } catch (error) {
            return {
                ip: null,
                country: null,
                region: null,
                city: null
            };
        }
    }

    // Set the save callback
    setSaveHandler(handler) {
        this.onSave = handler;
    }
}

// Export singleton instance for reuse
export const bannerEditModal = new BannerEditModal();
