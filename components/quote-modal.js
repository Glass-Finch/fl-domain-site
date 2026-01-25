// Quote Modal Component - Reusable modal for displaying quotes

import { DOMUtils } from '../shared/utils.js';
import { bannerEditModal } from './banner-edit-modal.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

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
        const summerBlogPath = DOMAIN_ROUTING_CONFIG.routes.summer_blog.path;
        modal.innerHTML = `
            <link rel="stylesheet" href="${summerBlogPath}styles.css">
            <svg width="0" height="0" style="position: absolute;">
                <defs>
                    <clipPath id="torn-paper-quote" clipPathUnits="objectBoundingBox">
                        <path d="M 0.025,0.07 Q 0.015,0.035 0.028,0.018 Q 0.045,0.002 0.07,0.012 L 0.11,0.008 Q 0.15,0.022 0.19,0.006 L 0.24,0.020 Q 0.29,0.008 0.34,0.024 L 0.39,0.010 Q 0.44,0.025 0.49,0.012 L 0.54,0.022 Q 0.59,0.008 0.64,0.020 L 0.69,0.010 Q 0.74,0.024 0.79,0.012 L 0.84,0.020 Q 0.88,0.008 0.92,0.022 Q 0.96,0.012 0.982,0.045 Q 0.998,0.075 0.990,0.11 L 0.998,0.16 Q 0.988,0.21 0.995,0.26 L 0.990,0.31 Q 0.998,0.36 0.988,0.41 L 0.995,0.46 Q 0.990,0.51 0.998,0.56 L 0.990,0.61 Q 0.998,0.66 0.990,0.71 L 0.998,0.76 Q 0.988,0.81 0.995,0.86 L 0.990,0.91 Q 0.998,0.945 0.982,0.972 Q 0.988,0.995 0.955,0.998 Q 0.92,0.992 0.88,0.985 L 0.84,0.995 Q 0.79,0.982 0.74,0.990 L 0.69,0.978 Q 0.64,0.992 0.59,0.982 L 0.54,0.990 Q 0.49,0.978 0.44,0.992 L 0.39,0.985 Q 0.34,0.998 0.29,0.982 L 0.24,0.990 Q 0.19,0.978 0.15,0.992 L 0.11,0.985 Q 0.07,0.998 0.045,0.985 Q 0.025,0.992 0.018,0.955 Q 0.002,0.92 0.010,0.88 L 0.002,0.84 Q 0.012,0.79 0.005,0.74 L 0.010,0.69 Q 0.002,0.64 0.012,0.59 L 0.005,0.54 Q 0.010,0.49 0.002,0.44 L 0.010,0.39 Q 0.002,0.34 0.010,0.29 L 0.002,0.24 Q 0.012,0.19 0.005,0.14 L 0.010,0.09 Z" />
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
            if (e.target.closest('button')) {return;}
            this.hide();
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.modalElement.classList.contains('hidden')) {
                this.hide();
            }
        });
    }

    show(quote, isCatViewing = false, replacedText = null, editingEnabled = true) {
        if (!this.modalElement || !quote) {return;}

        // Store current quote for edit button
        this.currentQuote = quote;

        const content = document.getElementById('quote-modal-content');
        const author = quote.author;
        // Use replacedText if provided (for template variable replacement), otherwise use quote.text
        const displayText = replacedText || quote.text;

        content.innerHTML = `
            <blockquote class="text-lg leading-relaxed">
                <p class="mb-4">"${DOMUtils.escapeHtml(displayText)}"</p>
                ${author ? `<footer class="text-sm text-gray-600 text-right">— ${DOMUtils.escapeHtml(author)}</footer>` : ''}
            </blockquote>
        `;

        // Hide edit button if Cat is viewing OR editing is disabled
        // Hide refresh button only if Cat is viewing
        const editBtn = document.getElementById('edit-quote-btn');
        const refreshBtn = document.getElementById('refresh-quote-btn');

        if (editBtn) {
            editBtn.style.display = (isCatViewing || !editingEnabled) ? 'none' : 'block';
        }
        if (refreshBtn) {
            refreshBtn.style.display = isCatViewing ? 'none' : 'block';
        }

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

            // Track modal close if analytics available and we have a current quote
            if (window.trackCustomEvent && this.currentQuote) {
                window.trackCustomEvent('quote_modal_closed', {
                    quote_id: this.currentQuote.id,
                    type: this.currentQuote.type
                });
            }
        }
    }

    startSpinner() {
        const refreshIcon = document.getElementById('refresh-icon');
        const refreshBtn = document.getElementById('refresh-quote-btn');

        if (refreshIcon) {refreshIcon.classList.add('spinning');}
        if (refreshBtn) {refreshBtn.disabled = true;}
    }

    stopSpinner() {
        const refreshIcon = document.getElementById('refresh-icon');
        const refreshBtn = document.getElementById('refresh-quote-btn');

        if (refreshIcon) {refreshIcon.classList.remove('spinning');}
        if (refreshBtn) {refreshBtn.disabled = false;}
    }

    // Set the refresh callback
    setRefreshHandler(handler) {
        this.onRefresh = handler;
    }
}

// Export singleton instance for reuse
export const quoteModal = new QuoteModal();