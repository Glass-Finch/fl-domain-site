// Banner Quotes System - Handles quote display with truncation and modal

class BannerQuotes {
    constructor() {
        this.currentQuote = null;
        this.bannerElement = null;
        this.modalElement = null;
        this.maxChars = this.calculateMaxChars(); // Dynamic based on screen size
        this.init();

        // Update max chars on window resize
        window.addEventListener('resize', () => {
            this.maxChars = this.calculateMaxChars();
            if (this.currentQuote) {
                this.displayQuote();
            }
        });
    }

    calculateMaxChars() {
        const width = window.innerWidth;
        if (width < 400) return 40;  // Very small mobile
        if (width < 640) return 50;  // Mobile
        if (width < 768) return 60;  // Large mobile/small tablet
        return 80; // Desktop
    }

    async init() {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setup());
        } else {
            this.setup();
        }
    }

    async setup() {
        // Get banner element
        this.bannerElement = document.querySelector('.disclaimer-backdrop');

        if (!this.bannerElement) {
            console.error('Banner element not found');
            return;
        }

        console.log('Banner element found:', this.bannerElement);

        // Load and display quote
        await this.loadQuote();

        // Create modal
        this.createModal();

        // Set up click handler for banner
        this.bannerElement.style.cursor = 'pointer';

        // Refresh quote at midnight
        this.scheduleRefresh();
    }

    async loadQuote() {
        try {
            // Import the quotes API
            const { default: quotesAPI } = await import('./api/quotes.js');

            // Get daily quote
            this.currentQuote = await quotesAPI.getDailyQuote();
            console.log('Loaded quote:', this.currentQuote);

            // Display the quote
            this.displayQuote();
        } catch (error) {
            console.error('Error loading quote:', error);
            // Fallback to default text
            this.currentQuote = { text: 'Contact admin@franklisk.com to claim this domain', author: null };
            this.displayQuote();
        }
    }

    displayQuote() {
        if (!this.bannerElement) {
            console.error('Banner element not available');
            return;
        }

        if (!this.currentQuote) {
            console.error('No quote available');
            return;
        }

        console.log('Displaying quote:', this.currentQuote);

        const fullText = this.currentQuote.text;
        const author = this.currentQuote.author;

        // Build the full quote with author
        const fullQuote = author ? `"${fullText}" — ${author}` : fullText;

        // Check if truncation is needed
        let displayText = fullQuote;
        let isTruncated = false;

        if (fullQuote.length > this.maxChars) {
            displayText = fullQuote.substring(0, this.maxChars - 3) + '...';
            isTruncated = true;
        }

        // Clear and update banner content
        this.bannerElement.innerHTML = '';
        const span = document.createElement('span');
        span.className = 'text-white text-xs hover:underline';
        span.title = 'Click to view quote';
        span.textContent = displayText;
        this.bannerElement.appendChild(span);

        // Add tracking - always show modal on click
        this.bannerElement.onclick = (e) => {
            e.preventDefault();
            this.showModal();
            if (window.trackCustomEvent) {
                window.trackCustomEvent('quote_clicked', {
                    quote_id: this.currentQuote.id,
                    type: this.currentQuote.type,
                    truncated: isTruncated
                });
            }
        };
    }

    createModal() {
        // Check if modal already exists
        if (document.getElementById('quote-modal')) return;

        // Add spinning animation CSS if not already added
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

        // Create modal HTML
        const modal = document.createElement('div');
        modal.id = 'quote-modal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 hidden';
        modal.innerHTML = `
            <div id="quote-modal-inner" class="bg-white rounded-lg shadow-xl max-w-lg w-full p-6 relative">
                <div class="absolute top-4 right-4 flex gap-2">
                    <button id="refresh-quote-btn" class="text-gray-500 hover:text-gray-700 p-1"
                            onclick="window.bannerQuotes.refreshQuote()"
                            title="Get new quote">
                        <svg id="refresh-icon" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    </button>
                    <button class="text-gray-500 hover:text-gray-700 text-2xl leading-none px-1"
                            onclick="window.bannerQuotes.hideModal()">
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

        // Close on any click within the modal (backdrop or content)
        modal.addEventListener('click', (e) => {
            // Don't close if clicking the refresh button or X button
            if (e.target.closest('button')) return;

            this.hideModal();
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
                this.hideModal();
            }
        });
    }

    showModal() {
        if (!this.modalElement || !this.currentQuote) return;

        const content = document.getElementById('quote-modal-content');
        const author = this.currentQuote.author;

        content.innerHTML = `
            <blockquote class="text-lg leading-relaxed">
                <p class="mb-4">"${this.escapeHtml(this.currentQuote.text)}"</p>
                ${author ? `<footer class="text-sm text-gray-600 text-right">— ${this.escapeHtml(author)}</footer>` : ''}
            </blockquote>
        `;

        this.modalElement.classList.remove('hidden');

        // Track modal view
        if (window.trackCustomEvent) {
            window.trackCustomEvent('quote_modal_opened', {
                quote_id: this.currentQuote.id,
                type: this.currentQuote.type
            });
        }
    }

    hideModal() {
        if (this.modalElement) {
            this.modalElement.classList.add('hidden');
        }
    }

    async refreshQuote() {
        // This will set a new daily quote for ALL users
        const refreshIcon = document.getElementById('refresh-icon');
        const refreshBtn = document.getElementById('refresh-quote-btn');

        // Start spinning
        if (refreshIcon) refreshIcon.classList.add('spinning');
        if (refreshBtn) refreshBtn.disabled = true;

        try {
            const { default: quotesAPI } = await import('./api/quotes.js');

            // Get all active quotes
            const allQuotes = await quotesAPI.getAllQuotes();
            const activeQuotes = allQuotes.filter(q => q.active && q.type === 'quote');

            if (activeQuotes.length > 0) {
                // Pick a random quote that's different from current
                let newQuote;
                let attempts = 0;
                do {
                    const randomIndex = Math.floor(Math.random() * activeQuotes.length);
                    newQuote = activeQuotes[randomIndex];
                    attempts++;
                } while (newQuote.id === this.currentQuote.id && attempts < 10 && activeQuotes.length > 1);

                // Set this as the new daily quote for everyone
                const result = await quotesAPI.setDailyQuote(newQuote.id);

                if (result.success) {
                    this.currentQuote = newQuote;

                    // Update both banner and modal
                    this.displayQuote();
                    this.showModal(); // Re-show modal with new quote

                    console.log('Set new daily quote for all users:', this.currentQuote);

                    // Track the refresh
                    if (window.trackCustomEvent) {
                        window.trackCustomEvent('daily_quote_refreshed', {
                            new_quote_id: newQuote.id,
                            quote_text: newQuote.text
                        });
                    }
                } else {
                    console.error('Failed to set daily quote:', result.error);
                }
            }
        } catch (error) {
            console.error('Error refreshing quote:', error);
        } finally {
            // Stop spinning
            if (refreshIcon) refreshIcon.classList.remove('spinning');
            if (refreshBtn) refreshBtn.disabled = false;
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    scheduleRefresh() {
        // Calculate milliseconds until midnight
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(0, 0, 0, 0);
        const msUntilMidnight = tomorrow - now;

        // Refresh quote at midnight
        setTimeout(() => {
            this.loadQuote();
            this.scheduleRefresh(); // Schedule next refresh
        }, msUntilMidnight);
    }
}

// Initialize banner quotes system
window.bannerQuotes = new BannerQuotes();

// Also make the quotes API available globally for the admin panel
import('./api/quotes.js').then(module => {
    window.quotesAPI = module.default || module;
}).catch(err => {
    console.error('Failed to load quotes API:', err);
});