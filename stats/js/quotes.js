// Quotes Module for Analytics Dashboard
// Handles loading and displaying quotes data

import { state } from './utils.js';
import { initializeTableResizing, resetTableColumnWidths, isMobile } from './table-utils.js';
import { DOMUtils } from '../../shared/utils.js';

// Store all quotes for editing
let allQuotes = [];

// Default column widths for quotes table
const QUOTES_DEFAULT_WIDTHS = ['35%', '20%', '15%', '10%', '10%', '10%'];

// Sort state for columns
let sortColumn = null;
let sortDirection = 'asc';

// Countdown timer interval
let countdownInterval = null;

export async function loadQuotesData() {
    try {
        // Load escape fund UI
        if (window.loadEscapeFundUI) {
            await window.loadEscapeFundUI();
        }

        // Check if we need to rotate the daily quote (24 hours have passed)
        await checkAndRotateDailyQuote();

        // Load all quotes
        const { data: quotes, error: quotesError } = await state.supabase
            .from('quotes')
            .select('*')
            .order('created_at', { ascending: false });

        if (quotesError) throw quotesError;

        // Filter out Cat's escape fund template (contains template variables)
        // This template is managed separately in Banner Edits section
        const filteredQuotes = (quotes || []).filter(q =>
            !q.text.includes('{{total_amount}}') &&
            !q.text.includes('{{cat_contribution}}')
        );

        // Store quotes globally for editing
        allQuotes = filteredQuotes;

        // Load current daily quote (from quotes table, not user edits)
        const { data: settings, error: settingsError } = await state.supabase
            .from('quote_settings')
            .select('current_quote_id, last_updated')
            .single();

        if (!settingsError && settings?.current_quote_id) {
            const { data: currentQuote, error: currentError } = await state.supabase
                .from('quotes')
                .select('*')
                .eq('id', settings.current_quote_id)
                .single();

            if (!currentError && currentQuote) {
                displayCurrentQuote(currentQuote);
            }
        }

        // Start countdown timer
        if (!settingsError && settings?.last_updated) {
            startCountdownTimer(settings.last_updated);
        }

        // Calculate stats (using filtered quotes - excludes Cat's escape fund template)
        const totalQuotes = filteredQuotes.length;
        const activeQuotes = filteredQuotes.filter(q => q.active && q.type === 'quote').length;
        const totalNotifications = filteredQuotes.filter(q => q.type === 'notification').length;

        // Update stats display
        document.getElementById('totalQuotes').textContent = totalQuotes;
        document.getElementById('activeQuotes').textContent = activeQuotes;
        document.getElementById('totalNotifications').textContent = totalNotifications;

        // Display quotes in table (filtered quotes only)
        displayQuotesTable(filteredQuotes);

        // Initialize column resizing for desktop
        if (!isMobile()) {
            setTimeout(() => {
                initializeTableResizing('quotesTable', QUOTES_DEFAULT_WIDTHS);
            }, 100);
        }

    } catch (error) {
        console.error('Error loading quotes data:', error);
    }
}

function displayCurrentQuote(quote) {
    const displayEl = document.getElementById('currentQuoteDisplay');
    const authorEl = document.getElementById('currentQuoteAuthor');

    if (displayEl && quote.text) {
        displayEl.textContent = `"${quote.text}"`;
    }

    if (authorEl && quote.author) {
        authorEl.textContent = `— ${quote.author}`;
    } else if (authorEl) {
        authorEl.textContent = '';
    }
}

// Use shared debounce utility
const debounce = DOMUtils.debounce;

// Auto-save function with debouncing
const autoSaveField = debounce(async (quoteId, field, value) => {
    try {
        const updateData = {};
        updateData[field] = value;

        // Handle boolean conversions
        if (field === 'active') {
            updateData[field] = value === 'true' || value === true;
        }

        const { error } = await state.supabase
            .from('quotes')
            .update(updateData)
            .eq('id', quoteId);

        if (error) throw error;

        // Show visual feedback (brief green border)
        const element = document.querySelector(`[data-quote-id="${quoteId}"][data-field="${field}"]`);
        if (element) {
            element.classList.add('border-green-500');
            setTimeout(() => element.classList.remove('border-green-500'), 1000);
        }
    } catch (error) {
        console.error('Error auto-saving:', error);
        // Show error feedback (brief red border)
        const element = document.querySelector(`[data-quote-id="${quoteId}"][data-field="${field}"]`);
        if (element) {
            element.classList.add('border-red-500');
            setTimeout(() => element.classList.remove('border-red-500'), 2000);
        }
    }
}, 500);

async function displayQuotesTable(quotes) {
    const tbody = document.getElementById('quotesTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    // Get current daily quote ID
    const { data: settings } = await state.supabase
        .from('quote_settings')
        .select('current_quote_id')
        .single();

    const currentDailyId = settings?.current_quote_id;

    // Custom sort function
    const sortQuotes = (quotesArray) => {
        const sorted = [...quotesArray];

        // First, separate notifications, current daily quote, and others
        const notifications = sorted.filter(q => q.type === 'notification');
        const currentDaily = sorted.find(q => q.id === currentDailyId && q.type !== 'notification');
        const others = sorted.filter(q => q.type !== 'notification' && q.id !== currentDailyId);

        // Apply column sorting to each group if a column is selected
        if (sortColumn) {
            const sortFn = (a, b) => {
                let aVal = a[sortColumn];
                let bVal = b[sortColumn];

                // Handle null/undefined values
                if (aVal === null || aVal === undefined) aVal = '';
                if (bVal === null || bVal === undefined) bVal = '';

                // Convert to lowercase for string comparison
                if (typeof aVal === 'string') aVal = aVal.toLowerCase();
                if (typeof bVal === 'string') bVal = bVal.toLowerCase();

                if (sortDirection === 'asc') {
                    return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
                } else {
                    return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
                }
            };

            notifications.sort(sortFn);
            others.sort(sortFn);
        } else {
            // Default sorting by author when no column is selected
            const authorSort = (a, b) => {
                const aAuthor = (a.author || '').toLowerCase();
                const bAuthor = (b.author || '').toLowerCase();
                return aAuthor < bAuthor ? -1 : aAuthor > bAuthor ? 1 : 0;
            };

            notifications.sort(authorSort);
            others.sort(authorSort);
        }

        // Combine in the desired order
        const result = [...notifications];
        if (currentDaily) result.push(currentDaily);
        result.push(...others);

        return result;
    };

    const sortedQuotes = sortQuotes(quotes);

    if (isMobile()) {
        // Mobile card layout
        tbody.innerHTML = '<tr><td colspan="6" class="p-0"><div id="quotesCardContainer" class="space-y-3 p-4"></div></td></tr>';
        const container = document.getElementById('quotesCardContainer');

        sortedQuotes.forEach(quote => {
            const card = document.createElement('div');
            card.className = 'bg-dark-elevated border border-dark-border rounded-lg p-4 space-y-3';
            card.dataset.quoteId = quote.id;

            const truncatedText = quote.text.length > 80 ? quote.text.substring(0, 80) + '...' : quote.text;

            card.innerHTML = `
                <div class="space-y-2">
                    <div
                        data-quote-id="${quote.id}"
                        data-field="text"
                        data-full-text="${escapeHtml(quote.text)}"
                        class="quote-text-field w-full px-2 py-1 text-dark-text text-sm cursor-pointer hover:bg-dark-surface rounded transition-all"
                        onclick="expandQuoteField(this, '${quote.id}')"
                    >
                        ${escapeHtml(truncatedText)}
                    </div>
                    <input
                        type="text"
                        data-quote-id="${quote.id}"
                        data-field="author"
                        value="${escapeHtml(quote.author || '')}"
                        placeholder="Author"
                        class="w-full px-2 py-1 bg-dark-surface text-dark-muted text-sm border border-transparent hover:border-dark-border focus:border-brand-purple rounded transition-all"
                        onblur="autoSaveField('${quote.id}', 'author', this.value || null)"
                    />
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <select
                        data-quote-id="${quote.id}"
                        data-field="type"
                        class="px-2 py-1 bg-dark-surface text-sm border border-transparent hover:border-dark-border focus:border-brand-purple rounded transition-all ${
                            quote.type === 'notification' ? 'text-brand-orange' : 'text-brand-blue'
                        }"
                        onchange="autoSaveField('${quote.id}', 'type', this.value); this.className = this.value === 'notification' ? this.className.replace('text-brand-blue', 'text-brand-orange') : this.className.replace('text-brand-orange', 'text-brand-blue')"
                    >
                        <option value="quote" ${quote.type === 'quote' ? 'selected' : ''}>Quote</option>
                        <option value="notification" ${quote.type === 'notification' ? 'selected' : ''}>Notification</option>
                    </select>

                    <select
                        data-quote-id="${quote.id}"
                        data-field="active"
                        class="px-2 py-1 bg-dark-surface text-sm border border-transparent hover:border-dark-border focus:border-brand-purple rounded transition-all ${
                            quote.active ? 'text-brand-green' : 'text-dark-muted'
                        }"
                        onchange="autoSaveField('${quote.id}', 'active', this.value); this.className = this.value === 'true' ? this.className.replace('text-dark-muted', 'text-brand-green') : this.className.replace('text-brand-green', 'text-dark-muted')"
                    >
                        <option value="true" ${quote.active ? 'selected' : ''}>Active</option>
                        <option value="false" ${!quote.active ? 'selected' : ''}>Inactive</option>
                    </select>
                </div>

                <div class="flex items-center justify-between pt-2 border-t border-dark-border">
                    <div class="flex items-center space-x-2">
                        <span class="text-sm text-dark-muted">Daily:</span>
                        <label class="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                ${currentDailyId === quote.id ? 'checked' : ''}
                                class="sr-only peer"
                                onchange="setAsDaily('${quote.id}')"
                            >
                            <div class="w-11 h-6 bg-dark-border rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-purple"></div>
                        </label>
                    </div>

                    <button
                        onclick="confirmDeleteQuote('${quote.id}')"
                        class="px-3 py-1 text-sm bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded transition-all"
                    >
                        Delete
                    </button>
                </div>
            `;

            container.appendChild(card);
        });
    } else {
        // Desktop table layout
        sortedQuotes.forEach(quote => {
            const row = document.createElement('tr');
            // Highlight notifications and current daily quote
            let rowClass = 'border-b border-dark-border hover:bg-dark-elevated transition-colors';
            if (quote.type === 'notification') {
                rowClass += ' bg-orange-500/5';
            } else if (quote.id === currentDailyId) {
                rowClass += ' bg-purple-500/10';
            }
            row.className = rowClass;
            row.dataset.quoteId = quote.id;

            const truncatedText = quote.text.length > 60 ? quote.text.substring(0, 60) + '...' : quote.text;

            row.innerHTML = `
                <td class="py-3 px-4 min-w-0">
                    <div
                        data-quote-id="${quote.id}"
                        data-field="text"
                        data-full-text="${escapeHtml(quote.text)}"
                        class="quote-text-field min-w-0 px-2 py-1 text-dark-text text-sm cursor-pointer hover:bg-dark-surface rounded transition-all truncate"
                        onclick="expandQuoteField(this, '${quote.id}')"
                        title="${escapeHtml(quote.text)}"
                    >
                        ${escapeHtml(truncatedText)}
                    </div>
                </td>
                <td class="py-3 px-4 min-w-0">
                    <input
                        type="text"
                        data-quote-id="${quote.id}"
                        data-field="author"
                        value="${escapeHtml(quote.author || '')}"
                        placeholder="—"
                        class="w-full max-w-[150px] px-2 py-1 bg-transparent text-dark-muted text-sm border border-transparent hover:border-dark-border focus:border-brand-purple focus:bg-dark-surface rounded transition-all"
                        onblur="autoSaveField('${quote.id}', 'author', this.value || null)"
                    />
                </td>
                <td class="py-3 px-4">
                    <select
                        data-quote-id="${quote.id}"
                        data-field="type"
                        class="px-2 py-1 bg-dark-surface text-sm border border-transparent hover:border-dark-border focus:border-brand-purple rounded transition-all ${
                            quote.type === 'notification' ? 'text-brand-orange' : 'text-brand-blue'
                        }"
                        onchange="autoSaveField('${quote.id}', 'type', this.value); this.className = this.value === 'notification' ? this.className.replace('text-brand-blue', 'text-brand-orange') : this.className.replace('text-brand-orange', 'text-brand-blue')"
                    >
                        <option value="quote" ${quote.type === 'quote' ? 'selected' : ''}>Quote</option>
                        <option value="notification" ${quote.type === 'notification' ? 'selected' : ''}>Notification</option>
                    </select>
                </td>
                <td class="py-3 px-4">
                    <select
                        data-quote-id="${quote.id}"
                        data-field="active"
                        class="px-2 py-1 bg-dark-surface text-sm border border-transparent hover:border-dark-border focus:border-brand-purple rounded transition-all ${
                            quote.active ? 'text-brand-green' : 'text-dark-muted'
                        }"
                        onchange="autoSaveField('${quote.id}', 'active', this.value); this.className = this.value === 'true' ? this.className.replace('text-dark-muted', 'text-brand-green') : this.className.replace('text-brand-green', 'text-dark-muted')"
                    >
                        <option value="true" ${quote.active ? 'selected' : ''}>Active</option>
                        <option value="false" ${!quote.active ? 'selected' : ''}>Inactive</option>
                    </select>
                </td>
                <td class="py-3 px-4 text-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            ${currentDailyId === quote.id ? 'checked' : ''}
                            class="sr-only peer"
                            onchange="setAsDaily('${quote.id}')"
                        >
                        <div class="w-11 h-6 bg-dark-border rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-purple"></div>
                    </label>
                </td>
                <td class="py-3 px-4 text-center">
                    <button
                        onclick="confirmDeleteQuote('${quote.id}')"
                        class="text-xl text-dark-muted hover:text-red-500 transition-all hover:scale-110"
                        title="Delete quote"
                    >
                        ×
                    </button>
                </td>
            `;

            tbody.appendChild(row);
        });
    }

    // Add resize listener to re-render on screen size changes
    if (!window.quotesResizeListener) {
        window.quotesResizeListener = debounce(() => {
            loadQuotesData();
        }, 250);
        window.addEventListener('resize', window.quotesResizeListener);
    }
}

// Use shared escapeHtml utility
const escapeHtml = DOMUtils.escapeHtml;

// Function to handle column header clicks for sorting
function sortByColumn(column) {
    if (sortColumn === column) {
        // Toggle direction if clicking same column
        sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        // New column, default to ascending
        sortColumn = column;
        sortDirection = 'asc';
    }

    // Update header icons
    updateSortIcons();

    // Reload the table with new sort
    displayQuotesTable(allQuotes);
}

// Update sort icons in headers
function updateSortIcons() {
    // Remove all existing sort indicators
    document.querySelectorAll('.sort-indicator').forEach(el => {
        el.textContent = ' ↕';
        el.classList.remove('text-brand-purple');
    });

    // Add active sort indicator
    if (sortColumn) {
        const indicator = document.querySelector(`[data-sort-column="${sortColumn}"] .sort-indicator`);
        if (indicator) {
            indicator.textContent = sortDirection === 'asc' ? ' ↑' : ' ↓';
            indicator.classList.add('text-brand-purple');
        }
    }
}

// Global functions for onclick handlers
window.sortByColumn = sortByColumn;
window.refreshCurrentQuote = async function() {
    try {
        // Get all active quotes
        const { data: quotes, error } = await state.supabase
            .from('quotes')
            .select('*')
            .eq('active', true)
            .eq('type', 'quote');

        if (error || !quotes || quotes.length === 0) return;

        // Pick a random quote
        const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];

        // Update the quote_settings table
        const { error: updateError } = await state.supabase
            .from('quote_settings')
            .update({
                current_quote_id: randomQuote.id,
                last_updated: new Date().toISOString()
            })
            .eq('id', 1);

        if (!updateError) {
            displayCurrentQuote(randomQuote);
            loadQuotesData(); // Reload the table
        }
    } catch (error) {
        console.error('Error refreshing quote:', error);
    }
};

// Function to expand quote field for editing
window.expandQuoteField = function(element, quoteId) {
    const fullText = element.dataset.fullText;
    const isMobile = window.innerWidth < 1024;
    const maxLength = isMobile ? 80 : 60;

    // Create textarea
    const textarea = document.createElement('textarea');
    textarea.value = fullText;
    textarea.dataset.quoteId = quoteId;
    textarea.dataset.field = 'text';
    textarea.className = 'w-full min-h-[60px] px-2 py-1 bg-dark-surface text-dark-text text-sm border border-brand-purple rounded resize-none transition-all';

    // Auto-resize to fit content
    textarea.style.height = 'auto';
    setTimeout(() => {
        textarea.style.height = textarea.scrollHeight + 'px';
    }, 0);

    // Handle blur event to save and revert to truncated display
    textarea.onblur = function() {
        autoSaveField(quoteId, 'text', this.value);

        // Create the div element again
        const newDiv = document.createElement('div');
        newDiv.dataset.quoteId = quoteId;
        newDiv.dataset.field = 'text';
        newDiv.dataset.fullText = this.value;

        if (isMobile) {
            newDiv.className = 'quote-text-field w-full px-2 py-1 text-dark-text text-sm cursor-pointer hover:bg-dark-surface rounded transition-all';
        } else {
            newDiv.className = 'quote-text-field min-w-0 px-2 py-1 text-dark-text text-sm cursor-pointer hover:bg-dark-surface rounded transition-all truncate';
            newDiv.title = this.value;
        }

        newDiv.onclick = function() { expandQuoteField(this, quoteId); };

        // Create truncated version
        const truncatedText = this.value.length > maxLength ? this.value.substring(0, maxLength) + '...' : this.value;
        newDiv.innerHTML = escapeHtml(truncatedText);

        // Replace textarea with new div
        this.parentNode.replaceChild(newDiv, this);
    };

    // Handle auto-resize on input
    textarea.oninput = function() {
        this.style.height = 'auto';
        this.style.height = this.scrollHeight + 'px';
    };

    // Replace div with textarea
    element.parentNode.replaceChild(textarea, element);
    textarea.focus();
    textarea.select();
};

window.setAsDaily = async function(quoteId) {
    try {
        // First, ensure the quote is set as active
        const { error: activeError } = await state.supabase
            .from('quotes')
            .update({ active: true })
            .eq('id', quoteId);

        if (activeError) throw activeError;

        // Update the quote_settings table
        const { error } = await state.supabase
            .from('quote_settings')
            .update({
                current_quote_id: quoteId,
                last_updated: new Date().toISOString()
            })
            .eq('id', 1);

        if (!error) {
            // Update all toggle switches
            document.querySelectorAll('input[type="checkbox"][onchange^="setAsDaily"]').forEach(checkbox => {
                const checkboxQuoteId = checkbox.getAttribute('onchange').match(/'([^']+)'/)[1];
                checkbox.checked = (checkboxQuoteId === quoteId);
            });

            // Update the active status dropdown if it exists
            const activeSelect = document.querySelector(`[data-quote-id="${quoteId}"][data-field="active"]`);
            if (activeSelect && activeSelect.value !== 'true') {
                activeSelect.value = 'true';
                activeSelect.className = activeSelect.className.replace('text-dark-muted', 'text-brand-green');
            }

            // Update the current quote display
            const quote = allQuotes.find(q => q.id === quoteId);
            if (quote) {
                quote.active = true; // Update local data
                displayCurrentQuote(quote);
            }

            // Reload the table to show the new daily quote at the top
            loadQuotesData();
        }
    } catch (error) {
        console.error('Error setting daily quote:', error);
    }
};

// Add new quote row
window.addNewQuoteRow = async function() {
    try {
        // Create a new quote with default values
        const newQuote = {
            text: 'New quote...',
            author: null,
            type: 'quote',
            active: true
        };

        const { data, error } = await state.supabase
            .from('quotes')
            .insert([newQuote])
            .select()
            .single();

        if (error) throw error;

        // Reload the table to show the new quote
        await loadQuotesData();

        // Focus on the new quote's text field after a slight delay to ensure DOM is updated
        setTimeout(() => {
            const newTextarea = document.querySelector(`[data-quote-id="${data.id}"][data-field="text"]`);
            if (newTextarea) {
                // Scroll to the new quote
                newTextarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
                // Click to expand it for editing
                if (newTextarea.onclick) {
                    newTextarea.onclick();
                }
            }
        }, 200);
    } catch (error) {
        console.error('Error adding new quote:', error);
        alert('Error adding new quote: ' + error.message);
    }
};

window.confirmDeleteQuote = function(quoteId) {
    if (confirm('Are you sure you want to delete this quote? This action cannot be undone.')) {
        deleteQuote(quoteId);
    }
};

window.deleteQuote = async function(quoteId) {
    try {
        const { error } = await state.supabase
            .from('quotes')
            .delete()
            .eq('id', quoteId);

        if (error) throw error;
        loadQuotesData();
    } catch (error) {
        console.error('Error deleting quote:', error);
        alert('Error deleting quote: ' + error.message);
    }
};

// Check if 24 hours have passed and rotate quote if needed
async function checkAndRotateDailyQuote() {
    try {
        // Get current settings
        const { data: settings, error: settingsError } = await state.supabase
            .from('quote_settings')
            .select('current_quote_id, last_updated')
            .single();

        if (settingsError || !settings) return;

        // Check if 24 hours have passed
        const lastUpdated = new Date(settings.last_updated);
        const now = new Date();
        const hoursSinceUpdate = (now - lastUpdated) / (1000 * 60 * 60);

        if (hoursSinceUpdate >= 24) {
            // Get last 7 rotations from history
            const { data: history } = await state.supabase
                .from('quote_rotation_history')
                .select('quote_id, rotated_at')
                .order('rotated_at', { ascending: false })
                .limit(7);

            const recentQuoteIds = (history || []).map(h => h.quote_id);

            // Get all active quotes
            const { data: quotes, error } = await state.supabase
                .from('quotes')
                .select('*')
                .eq('active', true)
                .eq('type', 'quote');

            if (!error && quotes && quotes.length > 0) {
                // Calculate weights for weighted random selection
                const weightedQuotes = quotes.map(quote => {
                    const indexInHistory = recentQuoteIds.indexOf(quote.id);
                    let weight;

                    if (indexInHistory === -1) {
                        // Never shown in last 7 rotations
                        weight = 10;
                    } else {
                        // Weight decreases based on recency: 7 (oldest) down to 1 (most recent)
                        weight = 7 - indexInHistory;
                    }

                    return { quote, weight };
                });

                // Perform weighted random selection
                const totalWeight = weightedQuotes.reduce((sum, item) => sum + item.weight, 0);
                let random = Math.random() * totalWeight;

                let selectedQuote = null;
                for (const item of weightedQuotes) {
                    random -= item.weight;
                    if (random <= 0) {
                        selectedQuote = item.quote;
                        break;
                    }
                }

                if (!selectedQuote) {
                    // Fallback: just pick the one with highest weight
                    selectedQuote = weightedQuotes.sort((a, b) => b.weight - a.weight)[0].quote;
                }

                // Update the quote_settings table with optimistic locking
                const { error: updateError } = await state.supabase
                    .from('quote_settings')
                    .update({
                        current_quote_id: selectedQuote.id,
                        last_updated: now.toISOString()
                    })
                    .eq('id', 1)
                    .eq('last_updated', settings.last_updated); // Optimistic lock

                // Insert rotation record into history (only if update succeeded)
                if (!updateError) {
                    await state.supabase
                        .from('quote_rotation_history')
                        .insert({
                            quote_id: selectedQuote.id,
                            previous_quote_id: settings.current_quote_id,
                            rotated_at: now.toISOString(),
                            rotated_by: 'auto'
                        });
                }
            }
        }
    } catch (error) {
        console.error('Error checking daily quote rotation:', error);
    }
}

// Make autoSaveField global
window.autoSaveField = autoSaveField;

// Reset column widths to defaults
window.resetColumnWidths = function() {
    resetTableColumnWidths('quotesTable', QUOTES_DEFAULT_WIDTHS);
};

// Overview widget functions
export async function loadOverviewQuote() {
    try {
        // Load current daily quote (from quotes table, not user edits)
        const { data: settings, error: settingsError } = await state.supabase
            .from('quote_settings')
            .select('current_quote_id, last_updated')
            .single();

        if (!settingsError && settings?.current_quote_id) {
            const { data: currentQuote, error: currentError } = await state.supabase
                .from('quotes')
                .select('*')
                .eq('id', settings.current_quote_id)
                .single();

            if (!currentError && currentQuote) {
                const displayEl = document.getElementById('overviewQuoteDisplay');
                const authorEl = document.getElementById('overviewQuoteAuthor');

                if (displayEl && currentQuote.text) {
                    displayEl.textContent = `"${currentQuote.text}"`;
                }

                if (authorEl && currentQuote.author) {
                    authorEl.textContent = `— ${currentQuote.author}`;
                } else if (authorEl) {
                    authorEl.textContent = '';
                }
            }
        }

        // Start countdown timer for overview section
        if (!settingsError && settings?.last_updated) {
            startCountdownTimer(settings.last_updated);
        }

        // Load stats
        const { data: quotes } = await state.supabase
            .from('quotes')
            .select('*');

        if (quotes) {
            const totalQuotes = quotes.length;
            const activeQuotes = quotes.filter(q => q.active && q.type === 'quote').length;

            const totalEl = document.getElementById('overviewTotalQuotes');
            const activeEl = document.getElementById('overviewActiveQuotes');

            if (totalEl) totalEl.textContent = totalQuotes;
            if (activeEl) activeEl.textContent = activeQuotes;
        }
    } catch (error) {
        console.error('Error loading overview quote:', error);
    }
}

window.refreshOverviewQuote = async function() {
    try {
        // Get all active quotes
        const { data: quotes, error } = await state.supabase
            .from('quotes')
            .select('*')
            .eq('active', true)
            .eq('type', 'quote');

        if (error || !quotes || quotes.length === 0) return;

        // Pick a random quote
        const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];

        // Update the quote_settings table
        const { error: updateError } = await state.supabase
            .from('quote_settings')
            .update({
                current_quote_id: randomQuote.id,
                last_updated: new Date().toISOString()
            })
            .eq('id', 1);

        if (!updateError) {
            // Display the new quote
            const displayEl = document.getElementById('overviewQuoteDisplay');
            const authorEl = document.getElementById('overviewQuoteAuthor');

            if (displayEl && randomQuote.text) {
                displayEl.textContent = `"${randomQuote.text}"`;
            }

            if (authorEl && randomQuote.author) {
                authorEl.textContent = `— ${randomQuote.author}`;
            } else if (authorEl) {
                authorEl.textContent = '';
            }

            // Also reload the quotes section if it's visible
            if (state.currentSection === 'quotes') {
                loadQuotesData();
            }
        }
    } catch (error) {
        console.error('Error refreshing overview quote:', error);
    }
};

window.switchSection = function(section) {
    // Import navigation module to switch section
    import('./navigation.js').then(module => {
        module.switchSection(section);
    });
};

// Load recent banner edits for overview widget
export async function loadRecentBannerEdits() {
    try {
        const quotesAPI = (await import('../../js/quotes.js')).default;
        const result = await quotesAPI.getUserBannerHistory(1);

        const container = document.getElementById('recentBannerEditsList');
        if (!container) return;

        if (result.success && result.data && result.data.length > 0) {
            const edit = result.data[0];
            const location = [edit.city, edit.region].filter(Boolean).join(', ') || edit.country || 'Unknown';
            const timeAgo = getTimeAgo(edit.created_at);
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const isActive = new Date(edit.created_at) > twentyFourHoursAgo;

            container.innerHTML = `
                <div class="p-4 bg-dark-elevated border border-dark-border rounded-lg">
                    <blockquote class="text-white mb-2">"${escapeHtml(edit.text)}"</blockquote>
                    ${edit.author ? `<p class="text-dark-muted text-sm mb-2">— ${escapeHtml(edit.author)}</p>` : ''}
                    <div class="flex items-center justify-between text-xs text-dark-muted mt-3 pt-3 border-t border-dark-border">
                        <span>${location} • ${timeAgo}</span>
                        ${isActive ? '<span class="text-brand-green">● Active</span>' : '<span>Reverted to daily quote</span>'}
                    </div>
                </div>
            `;
        } else {
            container.innerHTML = '<div class="text-center text-dark-muted py-4">No banner edits yet</div>';
        }
    } catch (error) {
        console.error('Error loading recent banner edits:', error);
    }
}

function getTimeAgo(timestamp) {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now - then;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
    return `${Math.floor(diffDays / 30)}mo ago`;
}

// Start countdown timer for next quote rotation
function startCountdownTimer(lastUpdated) {
    // Clear existing interval if any
    if (countdownInterval) {
        clearInterval(countdownInterval);
    }

    function updateCountdown() {
        const lastRotation = new Date(lastUpdated);
        const nextRotation = new Date(lastRotation.getTime() + 24 * 60 * 60 * 1000);
        const now = new Date();
        const msRemaining = nextRotation - now;

        const countdownEl = document.getElementById('nextQuoteCountdown');
        const overviewCountdownEl = document.getElementById('overviewNextQuoteCountdown');

        // Calculate hours (can be negative if overdue)
        const totalHours = msRemaining / (1000 * 60 * 60);
        const hours = Math.floor(Math.abs(msRemaining) / (1000 * 60 * 60));
        const minutes = Math.floor((Math.abs(msRemaining) % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((Math.abs(msRemaining) % (1000 * 60)) / 1000);

        const timeText = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

        // Update quotes section countdown
        if (countdownEl) {
            if (msRemaining <= 0) {
                // Overdue - show warning
                const hoursOverdue = Math.abs(totalHours);
                if (hoursOverdue >= 1) {
                    countdownEl.textContent = `Overdue (${Math.floor(hoursOverdue)}h)`;
                    countdownEl.className = 'text-2xl font-bold text-error animate-pulse';
                } else {
                    countdownEl.textContent = 'Now';
                    countdownEl.className = 'text-2xl font-bold text-brand-green';
                }
            } else {
                countdownEl.textContent = timeText;

                // Color based on time remaining
                if (hours >= 12) {
                    countdownEl.className = 'text-2xl font-bold text-brand-blue';
                } else if (hours >= 6) {
                    countdownEl.className = 'text-2xl font-bold text-brand-yellow';
                } else if (hours >= 3) {
                    countdownEl.className = 'text-2xl font-bold text-brand-orange';
                } else {
                    countdownEl.className = 'text-2xl font-bold text-error';
                }
            }
        }

        // Update overview section countdown
        if (overviewCountdownEl) {
            if (msRemaining <= 0) {
                // Overdue - show warning
                const hoursOverdue = Math.abs(totalHours);
                if (hoursOverdue >= 1) {
                    overviewCountdownEl.textContent = `Overdue (${Math.floor(hoursOverdue)}h)`;
                    overviewCountdownEl.className = 'text-error font-semibold';
                } else {
                    overviewCountdownEl.textContent = 'Now';
                    overviewCountdownEl.className = 'text-brand-green font-semibold';
                }
            } else {
                overviewCountdownEl.textContent = timeText;

                // Color based on time remaining
                if (hours >= 12) {
                    overviewCountdownEl.className = 'text-brand-blue font-semibold';
                } else if (hours >= 6) {
                    overviewCountdownEl.className = 'text-brand-yellow font-semibold';
                } else if (hours >= 3) {
                    overviewCountdownEl.className = 'text-brand-orange font-semibold';
                } else {
                    overviewCountdownEl.className = 'text-error font-semibold';
                }
            }
        }
    }

    // Initial update
    updateCountdown();

    // Update every second
    countdownInterval = setInterval(updateCountdown, 1000);
}
