// Banner Quotes System - Handles quote display with truncation and modal

import quotesAPI from '../js/quotes.js';
import { quoteModal } from '../components/quote-modal.js';
import { bannerEditModal } from '../components/banner-edit-modal.js';
import { getEscapeFund, handleCatVisit, isCat, isEscapeFundBannerEnabled, replaceTemplateVariables } from '../js/escape-fund.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Centralized email config
const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.emails.admin;

class BannerQuotes {
    constructor() {
        this.currentQuote = null;
        this.bannerElement = null;
        this.maxChars = this.calculateMaxChars(); // Dynamic based on screen size
        this.realtimeSubscription = null;
        this.escapeFund = { total_amount: 0, cat_contribution: 0 };
        this.bannerSettings = { editing_enabled: true }; // Default to enabled
        this.escapeFundBannerEnabled = true; // Admin toggle for escape fund banner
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
        if (width < 400) {return 45;}   // Very small mobile
        if (width < 640) {return 65;}   // Mobile
        if (width < 768) {return 85;}   // Large mobile/small tablet
        if (width < 1024) {return 110;} // Tablet
        if (width < 1440) {return 140;} // Small desktop
        return 170; // Large desktop
    }

    /**
     * Check if escape fund banner should be shown
     * Only shows to Cat when admin toggle is enabled
     */
    shouldShowEscapeFundBanner() {
        return isCat() && this.escapeFundBannerEnabled;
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

        // Load banner settings (editing enabled/disabled)
        await this.loadBannerSettings();

        // Load escape fund banner enabled setting
        this.escapeFundBannerEnabled = await isEscapeFundBannerEnabled();

        // Handle Cat visit detection and fund increment
        await this.handleCatVisitDetection();

        // Load and display quote
        await this.loadQuote();

        // Only set up quote rotation and realtime features if NOT showing escape fund banner
        // Escape fund banner is static and doesn't need rotation/realtime updates
        if (!this.shouldShowEscapeFundBanner()) {
            // Check if rotation is needed (client-side redundancy)
            await this.checkRotationNeeded();

            // Set up modal refresh handler
            quoteModal.setRefreshHandler(() => this.refreshQuote());

            // Set up edit modal save handler
            bannerEditModal.setSaveHandler(() => this.loadQuote());

            // Set up realtime subscription for user banner edits
            this.setupRealtimeSubscription();

            // Refresh quote at midnight
            this.scheduleRefresh();
        }
    }

    async loadBannerSettings() {
        try {
            const result = await quotesAPI.getBannerSettings();
            if (result.success) {
                this.bannerSettings = result.data;
            }
        } catch (error) {
            console.error('Error loading banner settings:', error);
        }
    }

    async handleCatVisitDetection() {
        try {
            // Get session ID from analytics if available
            const sessionId = window.analyticsSessionId || null;

            if (sessionId) {
                await handleCatVisit(sessionId);
            }
        } catch (error) {
            console.error('Error handling Cat visit:', error);
        }
    }

    /**
     * Check if a quote is the escape fund template
     */
    isEscapeFundTemplate(quote) {
        if (!quote) {return false;}
        return quote.type === 'notification' &&
            (quote.text?.includes('{{total_amount}}') || quote.text?.includes('{{cat_contribution}}'));
    }

    async loadQuote() {
        try {
            // Get escape fund amounts
            this.escapeFund = await getEscapeFund();

            if (this.shouldShowEscapeFundBanner()) {
                // Cat path - load escape fund template
                const result = await quotesAPI.getAllQuotes();
                const allQuotes = result.success ? result.data : [];

                // Find the escape fund template (notification with template variables)
                const escapeFundTemplate = allQuotes.find(q => this.isEscapeFundTemplate(q));

                this.currentQuote = escapeFundTemplate || {
                    text: 'Frank\'s Escape Fund: {{total_amount}} (+{{cat_contribution}} from Cat\'s contributions)',
                    author: null,
                    type: 'notification'
                };
            } else {
                // Non-Cat path - get daily quote but filter out escape fund template
                let quote = await quotesAPI.getDailyQuote();

                // If we got the escape fund notification, fall back to a regular quote
                // This can happen because current_banner_display view prioritizes notifications
                if (this.isEscapeFundTemplate(quote)) {
                    const result = await quotesAPI.getAllQuotes();
                    const regularQuotes = (result.data || []).filter(q =>
                        q.active && q.type === 'quote'
                    );
                    quote = regularQuotes[0] || {
                        text: `Contact ${ADMIN_EMAIL} to claim this domain`,
                        author: null
                    };
                }

                this.currentQuote = quote;
            }

            // Display the quote
            this.displayQuote();
        } catch {
            // Fallback to default text
            this.currentQuote = { text: `Contact ${ADMIN_EMAIL} to claim this domain`, author: null };
            this.displayQuote();
        }
    }

    displayQuote() {
        if (!this.bannerElement || !this.currentQuote) {
            return;
        }

        // Check if this is Cat viewing (for hiding edit button)
        const isCatViewing = isCat();

        // Check if escape fund banner should be shown
        const showEscapeFund = this.shouldShowEscapeFundBanner();

        // Replace template variables if showing escape fund banner
        const fullText = showEscapeFund
            ? replaceTemplateVariables(this.currentQuote.text, this.escapeFund)
            : this.currentQuote.text;
        const author = this.currentQuote.author;

        // Build the full quote with author
        // If there's an author, format as quote with quotation marks
        // If no author, display as plain text (notification style)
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

        // Create container for text and edit icon
        const container = document.createElement('div');
        container.className = 'flex items-center gap-2';

        // Create text span
        const span = document.createElement('span');
        span.className = 'text-white text-xs hover:underline cursor-pointer';
        span.title = 'Click to view quote';
        span.textContent = displayText;

        // Add click handler
        const editingEnabled = this.bannerSettings?.editing_enabled !== false;
        span.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            // Pass fullText to modal so template variables are replaced for Cat
            // Also pass editingEnabled to control edit button visibility
            quoteModal.show(this.currentQuote, isCatViewing, fullText, editingEnabled);
            if (window.trackCustomEvent) {
                window.trackCustomEvent('quote_clicked', {
                    quote_id: this.currentQuote.id,
                    type: this.currentQuote.type,
                    truncated: isTruncated
                });
            }
        };

        // Append text span
        container.appendChild(span);

        // Only show edit icon if NOT Cat viewing AND editing is enabled
        if (!isCatViewing && editingEnabled) {
            // Create edit icon (SVG pencil)
            const editIcon = document.createElement('button');
            editIcon.className = 'opacity-50 hover:opacity-100 transition-opacity';
            editIcon.title = 'Edit banner text';
            editIcon.innerHTML = `
                <svg class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
            `;

            editIcon.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                bannerEditModal.show(this.currentQuote.text, author || '');
                if (window.trackCustomEvent) {
                    window.trackCustomEvent('edit_icon_clicked', {
                        current_text_length: this.currentQuote.text.length,
                        has_author: !!author
                    });
                }
            };

            container.appendChild(editIcon);
        }

        this.bannerElement.appendChild(container);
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
                    // Re-show modal with new quote (Cat should never be here, but passing for safety)
                    // No template replacement needed here since only regular quotes are refreshed
                    quoteModal.show(this.currentQuote, isCat(), null);

                    // Track the refresh
                    if (window.trackCustomEvent) {
                        window.trackCustomEvent('daily_quote_refreshed', {
                            new_quote_id: newQuote.id,
                            quote_text: newQuote.text
                        });
                    }
                }
            }
        } catch {
            // Error already logged in quote fetching, graceful fallback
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

    async checkRotationNeeded() {
        try {
            // Check if Edge Function exists and call it
            const supabase = await quotesAPI.supabase;
            if (!supabase) {
                await quotesAPI.init();
            }

            // Try to invoke the Edge Function for rotation check
            // This provides client-side redundancy in case cron doesn't run
            const { data, error } = await quotesAPI.supabase.functions.invoke('rotate-daily-quote');

            if (error) {
                console.log('Edge Function not available or error:', error.message);
                // Silently fail - the dashboard or cron will handle rotation
                return;
            }

            if (data?.status === 'rotated') {
                console.log('Quote rotated by client-side check:', data.quote.text);
            }
        } catch (error) {
            // Silently fail - rotation will happen via dashboard or cron
            console.log('Rotation check failed:', error.message);
        }
    }

    async setupRealtimeSubscription() {
        try {
            // Get Supabase client
            const supabase = await quotesAPI.supabase;
            if (!supabase) {
                await quotesAPI.init();
            }

            // Subscribe to INSERT events on user_banner_text table
            this.realtimeSubscription = quotesAPI.supabase
                .channel('user_banner_changes')
                .on(
                    'postgres_changes',
                    {
                        event: 'INSERT',
                        schema: 'public',
                        table: 'user_banner_text'
                    },
                    (payload) => {
                        // Reload quote when new user edit is detected
                        this.loadQuote();

                        // Track realtime update
                        if (window.trackCustomEvent) {
                            window.trackCustomEvent('banner_realtime_update', {
                                text_length: payload.new.text?.length || 0
                            });
                        }
                    }
                )
                .subscribe();
        } catch (error) {
            console.error('Error setting up realtime subscription:', error);
        }
    }
}

// Initialize banner quotes system
window.bannerQuotes = new BannerQuotes();

// Also make the quotes API available globally for the admin panel
window.quotesAPI = quotesAPI;
