// Quote Modal Component - Reusable modal for displaying quotes

export class QuoteModal {
    constructor() {
        this.modalElement = null;
        this.onRefresh = null; // Callback for refresh button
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
            <div id="quote-modal-inner" class="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 relative">
                <div class="absolute top-4 right-4 flex gap-2">
                    <button id="refresh-quote-btn" class="text-gray-500 hover:text-gray-700 p-1"
                            title="Get new quote">
                        <svg id="refresh-icon" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    </button>
                    <button class="text-gray-500 hover:text-gray-700 text-2xl leading-none px-1"
                            id="close-modal-btn">
                        &times;
                    </button>
                </div>
                <div id="quote-modal-content" class="text-gray-800 pr-8">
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
        const closeBtn = document.getElementById('close-modal-btn');

        // Refresh button handler
        if (refreshBtn) {
            refreshBtn.onclick = async () => {
                if (this.onRefresh) {
                    await this.onRefresh();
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

        const content = document.getElementById('quote-modal-content');
        const author = quote.author;

        content.innerHTML = `
            <blockquote class="text-lg leading-relaxed">
                <p class="mb-4">"${this.escapeHtml(quote.text)}"</p>
                ${author ? `<footer class="text-sm text-gray-600 text-right">— ${this.escapeHtml(author)}</footer>` : ''}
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

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Set the refresh callback
    setRefreshHandler(handler) {
        this.onRefresh = handler;
    }
}

// Export singleton instance for reuse
export const quoteModal = new QuoteModal();