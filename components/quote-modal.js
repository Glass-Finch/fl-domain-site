// Quote Modal Component - Reusable modal for displaying quotes

import { DOMUtils } from '../shared/utils.js';
import { bannerEditModal } from './banner-edit-modal.js';

export class QuoteModal {
    constructor() {
        this.modalElement = null;
        this.onRefresh = null; // Callback for refresh button
        this.currentQuote = null; // Store current quote for edit button
        this.createModal();
    }

    createModal() {
        // Check if modal already exists
        if (document.getElementById('quote-modal')) {
            this.modalElement = document.getElementById('quote-modal');
            return;
        }

        // Add spinning animation CSS if not already added
        this.addSpinnerStyles();

        // Create modal HTML
        const modal = document.createElement('div');
        modal.id = 'quote-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 hidden';
        modal.innerHTML = `
            <link rel="stylesheet" href="/styles.css">
            <svg width="0" height="0" style="position: absolute;">
                <defs>
                    <clipPath id="torn-paper-quote" clipPathUnits="objectBoundingBox">
                        <path d="M 0.015,0.04 Q 0.02,0.01 0.06,0.015 L 0.16,0.01 Q 0.26,0.015 0.36,0.01 L 0.46,0.015 Q 0.56,0.01 0.66,0.015 L 0.76,0.01 Q 0.86,0.015 0.94,0.01 Q 0.98,0.015 0.985,0.06 L 0.99,0.16 Q 0.985,0.26 0.99,0.36 L 0.985,0.46 Q 0.99,0.56 0.985,0.66 L 0.99,0.76 Q 0.985,0.86 0.99,0.94 Q 0.985,0.98 0.94,0.985 L 0.86,0.99 Q 0.76,0.985 0.66,0.99 L 0.56,0.985 Q 0.46,0.99 0.36,0.985 L 0.26,0.99 Q 0.16,0.985 0.06,0.99 Q 0.02,0.985 0.015,0.94 L 0.01,0.86 Q 0.015,0.76 0.01,0.66 L 0.015,0.56 Q 0.01,0.46 0.015,0.36 L 0.01,0.26 Q 0.015,0.16 0.01,0.06 Z" />
                    </clipPath>
                </defs>
            </svg>
            <div id="quote-modal-inner" class="max-w-lg w-full p-4 sm:p-6 relative">
                <div class="absolute top-3 right-3 sm:top-4 sm:right-4 flex gap-1 sm:gap-2">
                    <button id="refresh-quote-btn" class="p-1 touch-manipulation"
                            title="Get new quote">
                        <svg id="refresh-icon" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    </button>
                    <button id="edit-quote-btn" class="p-1 touch-manipulation"
                            title="Edit banner text">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                    </button>
                    <button class="text-2xl leading-none px-1 touch-manipulation"
                            id="close-modal-btn">
                        &times;
                    </button>
                </div>
                <div id="quote-modal-content" class="pr-20 sm:pr-24">
                    <!-- Quote content will be inserted here -->
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        this.modalElement = modal;

        // Set up event handlers
        this.setupEventHandlers();
    }

    addSpinnerStyles() {
        if (!document.getElementById('quote-spin-styles')) {
            const style = document.createElement('style');
            style.id = 'quote-spin-styles';
            style.textContent = `
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
                .spinning {
                    animation: spin 1s linear infinite;
                }
            `;
            document.head.appendChild(style);
        }
    }

    setupEventHandlers() {
        const refreshBtn = document.getElementById('refresh-quote-btn');
        const editBtn = document.getElementById('edit-quote-btn');
        const closeBtn = document.getElementById('close-modal-btn');

        // Refresh button handler
        if (refreshBtn) {
            refreshBtn.onclick = async () => {
                if (this.onRefresh) {
                    await this.onRefresh();
                }
            };
        }

        // Edit button handler
        if (editBtn) {
            editBtn.onclick = () => {
                if (this.currentQuote) {
                    // Hide quote modal
                    this.hide();

                    // Show edit modal with current quote text
                    const text = this.currentQuote.text || '';
                    const author = this.currentQuote.author || '';
                    bannerEditModal.show(text, author);

                    // Track edit button click
                    if (window.trackCustomEvent) {
                        window.trackCustomEvent('quote_modal_edit_clicked', {
                            quote_id: this.currentQuote.id,
                            type: this.currentQuote.type
                        });
                    }
                }
            };
        }

        // Close button handler
        if (closeBtn) {
            closeBtn.onclick = () => this.hide();
        }

        // Close on any click within the modal (backdrop or content)
        this.modalElement.addEventListener('click', (e) => {
            // Don't close if clicking buttons
            if (e.target.closest('button')) return;
            this.hide();
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.modalElement.classList.contains('hidden')) {
                this.hide();
            }
        });
    }

    show(quote) {
        if (!this.modalElement || !quote) return;

        // Store current quote for edit button
        this.currentQuote = quote;

        const content = document.getElementById('quote-modal-content');
        const author = quote.author;

        content.innerHTML = `
            <blockquote class="text-lg leading-relaxed">
                <p class="mb-4">"${DOMUtils.escapeHtml(quote.text)}"</p>
                ${author ? `<footer class="text-sm text-gray-600 text-right">— ${DOMUtils.escapeHtml(author)}</footer>` : ''}
            </blockquote>
        `;

        this.modalElement.classList.remove('hidden');

        // Track modal view if analytics available
        if (window.trackCustomEvent) {
            window.trackCustomEvent('quote_modal_opened', {
                quote_id: quote.id,
                type: quote.type
            });
        }
    }

    hide() {
        if (this.modalElement) {
            this.modalElement.classList.add('hidden');
        }
    }

    startSpinner() {
        const refreshIcon = document.getElementById('refresh-icon');
        const refreshBtn = document.getElementById('refresh-quote-btn');

        if (refreshIcon) refreshIcon.classList.add('spinning');
        if (refreshBtn) refreshBtn.disabled = true;
    }

    stopSpinner() {
        const refreshIcon = document.getElementById('refresh-icon');
        const refreshBtn = document.getElementById('refresh-quote-btn');

        if (refreshIcon) refreshIcon.classList.remove('spinning');
        if (refreshBtn) refreshBtn.disabled = false;
    }

    // Set the refresh callback
    setRefreshHandler(handler) {
        this.onRefresh = handler;
    }
}

// Export singleton instance for reuse
export const quoteModal = new QuoteModal();