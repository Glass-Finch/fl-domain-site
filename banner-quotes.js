// Banner Quotes System - Handles quote display with truncation and modal

import quotesAPI from './js/quotes.js';
import { quoteModal } from './components/quote-modal.js';

class BannerQuotes {
    constructor() {
        this.currentQuote = null;
        this.bannerElement = null;
        this.maxChars = this.calculateMaxChars(); // Dynamic based on screen size
        this.init();

        // Update max chars on window resize with debouncing
        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                this.maxChars = this.calculateMaxChars();
                if (this.currentQuote) {
                    this.displayQuote();
                }
            }, 100); // Debounce resize events
        });
    }

    calculateMaxChars() {
        const width = window.innerWidth;
        // Increased character counts to use ~90% of width (vs previous ~80%)
        if (width < 400) return 45;   // Very small mobile
        if (width < 640) return 65;   // Mobile
        if (width < 768) return 85;   // Large mobile/small tablet
        if (width < 1024) return 110; // Tablet
        if (width < 1440) return 140; // Small desktop
        return 170; // Large desktop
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
            return;
        }

        // Load and display quote
        await this.loadQuote();

        // Set up modal refresh handler
        quoteModal.setRefreshHandler(() => this.refreshQuote());

        // Set up click handler for banner
        this.bannerElement.style.cursor = 'pointer';

        // Refresh quote at midnight
        this.scheduleRefresh();
    }

    async loadQuote() {
        try {
            // Get daily quote
            this.currentQuote = await quotesAPI.getDailyQuote();

            // Display the quote
            this.displayQuote();
        } catch (error) {
            // Fallback to default text
            this.currentQuote = { text: 'Contact admin@franklisk.com to claim this domain', author: null };
            this.displayQuote();
        }
    }

    displayQuote() {
        if (!this.bannerElement || !this.currentQuote) {
            return;
        }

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
            quoteModal.show(this.currentQuote);
            if (window.trackCustomEvent) {
                window.trackCustomEvent('quote_clicked', {
                    quote_id: this.currentQuote.id,
                    type: this.currentQuote.type,
                    truncated: isTruncated
                });
            }
        };
    }


    async refreshQuote() {
        // This will set a new daily quote for ALL users
        quoteModal.startSpinner();

        try {
            // Get all active quotes
            const result = await quotesAPI.getAllQuotes();
            const allQuotes = result.success ? result.data : [];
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
                    quoteModal.show(this.currentQuote); // Re-show modal with new quote

                    // Track the refresh
                    if (window.trackCustomEvent) {
                        window.trackCustomEvent('daily_quote_refreshed', {
                            new_quote_id: newQuote.id,
                            quote_text: newQuote.text
                        });
                    }
                }
            }
        } catch (error) {
        } finally {
            quoteModal.stopSpinner();
        }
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
window.quotesAPI = quotesAPI;