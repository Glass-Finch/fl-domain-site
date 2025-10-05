// Quotes Module for Analytics Dashboard
// Handles loading and displaying quotes data

import { state } from './utils.js';

// Store all quotes for editing
let allQuotes = [];

export async function loadQuotesData() {
    try {
        // Load all quotes
        const { data: quotes, error: quotesError } = await state.supabase
            .from('quotes')
            .select('*')
            .order('created_at', { ascending: false });

        if (quotesError) throw quotesError;

        // Store quotes globally for editing
        allQuotes = quotes || [];

        // Load current daily quote
        const { data: currentQuote, error: currentError } = await state.supabase
            .from('current_banner_display')
            .select('*')
            .single();

        if (!currentError && currentQuote) {
            displayCurrentQuote(currentQuote);
        }

        // Calculate stats
        const totalQuotes = quotes.length;
        const activeQuotes = quotes.filter(q => q.active && q.type === 'quote').length;
        const totalNotifications = quotes.filter(q => q.type === 'notification').length;

        // Update stats display
        document.getElementById('totalQuotes').textContent = totalQuotes;
        document.getElementById('activeQuotes').textContent = activeQuotes;
        document.getElementById('totalNotifications').textContent = totalNotifications;

        // Display quotes in table
        displayQuotesTable(quotes);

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

function displayQuotesTable(quotes) {
    const tbody = document.getElementById('quotesTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    quotes.forEach(quote => {
        const row = document.createElement('tr');
        row.className = 'border-b border-dark-border hover:bg-dark-elevated transition-colors';

        // Truncate quote text for display
        const truncatedText = quote.text.length > 50
            ? quote.text.substring(0, 50) + '...'
            : quote.text;

        row.innerHTML = `
            <td class="py-3 px-4">
                <div class="text-dark-text text-sm">${escapeHtml(truncatedText)}</div>
            </td>
            <td class="py-3 px-4">
                <div class="text-dark-muted text-sm">${escapeHtml(quote.author || '—')}</div>
            </td>
            <td class="py-3 px-4">
                <span class="px-2 py-1 text-xs font-medium rounded ${
                    quote.type === 'notification'
                        ? 'bg-orange-500/20 text-brand-orange'
                        : 'bg-blue-500/20 text-brand-blue'
                }">
                    ${quote.type}
                </span>
            </td>
            <td class="py-3 px-4">
                <span class="px-2 py-1 text-xs font-medium rounded ${
                    quote.active
                        ? 'bg-green-500/20 text-brand-green'
                        : 'bg-gray-500/20 text-dark-muted'
                }">
                    ${quote.active ? 'Active' : 'Inactive'}
                </span>
            </td>
            <td class="py-3 px-4">
                <div class="flex space-x-2">
                    <button onclick="setAsDaily('${quote.id}')"
                            class="px-2 py-1 text-xs bg-dark-elevated hover:bg-brand-purple text-white rounded transition-colors">
                        Daily
                    </button>
                    <button onclick="editQuote('${quote.id}')"
                            class="px-2 py-1 text-xs bg-dark-elevated hover:bg-brand-blue text-white rounded transition-colors">
                        Edit
                    </button>
                    <button onclick="deleteQuote('${quote.id}')"
                            class="px-2 py-1 text-xs bg-dark-elevated hover:bg-brand-pink text-white rounded transition-colors">
                        Delete
                    </button>
                </div>
            </td>
        `;

        tbody.appendChild(row);
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Global functions for onclick handlers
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

window.setAsDaily = async function(quoteId) {
    try {
        // Update the quote_settings table
        const { error } = await state.supabase
            .from('quote_settings')
            .update({
                current_quote_id: quoteId,
                last_updated: new Date().toISOString()
            })
            .eq('id', 1);

        if (!error) {
            loadQuotesData(); // Reload everything
        }
    } catch (error) {
        console.error('Error setting daily quote:', error);
    }
};

// Form management functions
window.showAddQuoteForm = function() {
    document.getElementById('quoteForm').classList.remove('hidden');
    document.getElementById('quoteFormTitle').textContent = 'Add New Quote';
    document.getElementById('quoteId').value = '';
    document.getElementById('quoteText').value = '';
    document.getElementById('quoteAuthor').value = '';
    document.getElementById('quoteType').value = 'quote';
    document.getElementById('quoteActive').value = 'true';
};

window.editQuote = function(quoteId) {
    const quote = allQuotes.find(q => q.id === quoteId);
    if (!quote) return;

    document.getElementById('quoteForm').classList.remove('hidden');
    document.getElementById('quoteFormTitle').textContent = 'Edit Quote';
    document.getElementById('quoteId').value = quote.id;
    document.getElementById('quoteText').value = quote.text;
    document.getElementById('quoteAuthor').value = quote.author || '';
    document.getElementById('quoteType').value = quote.type;
    document.getElementById('quoteActive').value = quote.active.toString();
};

window.cancelQuoteForm = function() {
    document.getElementById('quoteForm').classList.add('hidden');
};

window.saveQuote = async function() {
    const id = document.getElementById('quoteId').value;
    const text = document.getElementById('quoteText').value.trim();
    const author = document.getElementById('quoteAuthor').value.trim();
    const type = document.getElementById('quoteType').value;
    const active = document.getElementById('quoteActive').value === 'true';

    if (!text) {
        alert('Please enter quote text');
        return;
    }

    try {
        if (id) {
            // Update existing quote
            const { error } = await state.supabase
                .from('quotes')
                .update({ text, author: author || null, type, active })
                .eq('id', id);

            if (error) throw error;
        } else {
            // Create new quote
            const { error } = await state.supabase
                .from('quotes')
                .insert([{ text, author: author || null, type, active }]);

            if (error) throw error;
        }

        cancelQuoteForm();
        loadQuotesData();
    } catch (error) {
        console.error('Error saving quote:', error);
        alert('Error saving quote: ' + error.message);
    }
};

window.deleteQuote = async function(quoteId) {
    if (!confirm('Are you sure you want to delete this quote?')) return;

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

// Overview widget functions
export async function loadOverviewQuote() {
    try {
        // Load current daily quote
        const { data: currentQuote, error: currentError } = await state.supabase
            .from('current_banner_display')
            .select('*')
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

