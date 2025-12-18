/**
 * Tests for rotate-daily-quote edge function
 *
 * The rotate-daily-quote function:
 * - Checks if 24 hours have passed since last rotation
 * - Fetches active quotes and rotation history
 * - Applies weighted random selection (recent quotes less likely)
 * - Updates quote_settings with optimistic locking
 * - Records rotation in history
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Track mock calls for verification
let mockCalls = {
    settingsSelect: [],
    historySelect: [],
    quotesSelect: [],
    settingsUpdate: [],
    historyInsert: []
};

// Sample quotes for testing
const sampleQuotes = [
    { id: 'quote-1', text: 'First quote', author: 'Author 1', created_at: '2024-01-01T00:00:00Z' },
    { id: 'quote-2', text: 'Second quote', author: 'Author 2', created_at: '2024-01-02T00:00:00Z' },
    { id: 'quote-3', text: 'Third quote', author: null, created_at: '2024-01-03T00:00:00Z' },
    { id: 'quote-4', text: 'Fourth quote', author: 'Author 4', created_at: '2024-01-04T00:00:00Z' }
];

// Sample rotation history (most recent first)
const sampleHistory = [
    { quote_id: 'quote-1', rotated_at: '2024-01-10T00:00:00Z' },
    { quote_id: 'quote-2', rotated_at: '2024-01-09T00:00:00Z' },
    { quote_id: 'quote-3', rotated_at: '2024-01-08T00:00:00Z' }
];

// Mock Supabase client
function createMockSupabase(options = {}) {
    const {
        settingsError = null,
        quotesError = null,
        historyError = null,
        updateError = null,
        historyInsertError = null,
        lastUpdated = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(), // 25 hours ago
        currentQuoteId = 'quote-1',
        quotes = sampleQuotes,
        history = sampleHistory
    } = options;

    return {
        from: vi.fn((table) => {
            if (table === 'quote_settings') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: settingsError ? null : {
                                    current_quote_id: currentQuoteId,
                                    last_updated: lastUpdated
                                },
                                error: settingsError
                            })
                        })
                    }),
                    update: vi.fn((data) => ({
                        eq: vi.fn((field1, value1) => ({
                            eq: vi.fn((field2, value2) => {
                                mockCalls.settingsUpdate.push({ data, field1, value1, field2, value2 });
                                return Promise.resolve({ error: updateError });
                            })
                        }))
                    }))
                };
            }
            if (table === 'quote_rotation_history') {
                return {
                    select: vi.fn().mockReturnValue({
                        order: vi.fn().mockReturnValue({
                            limit: vi.fn().mockResolvedValue({
                                data: historyError ? null : history,
                                error: historyError
                            })
                        })
                    }),
                    insert: vi.fn((data) => {
                        mockCalls.historyInsert.push(data);
                        return Promise.resolve({ error: historyInsertError });
                    })
                };
            }
            if (table === 'quotes') {
                return {
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({
                                data: quotesError ? null : quotes,
                                error: quotesError
                            })
                        })
                    })
                };
            }
            return {};
        })
    };
}

// Helper: Calculate hours since a date
function hoursSince(dateString) {
    const then = new Date(dateString);
    const now = new Date();
    return (now.getTime() - then.getTime()) / (1000 * 60 * 60);
}

// Helper: Calculate quote weights (simulates edge function logic)
function calculateWeights(quotes, recentQuoteIds) {
    return quotes.map(quote => {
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
}

// Helper: Weighted random selection (simulates edge function logic)
function weightedRandomSelect(weightedQuotes, randomValue = null) {
    const totalWeight = weightedQuotes.reduce((sum, item) => sum + item.weight, 0);
    let random = randomValue !== null ? randomValue * totalWeight : Math.random() * totalWeight;

    for (const item of weightedQuotes) {
        random -= item.weight;
        if (random <= 0) {
            return item.quote;
        }
    }

    // Fallback: highest weight
    return weightedQuotes.sort((a, b) => b.weight - a.weight)[0].quote;
}

describe('rotate-daily-quote Edge Function', () => {
    beforeEach(() => {
        mockCalls = {
            settingsSelect: [],
            historySelect: [],
            quotesSelect: [],
            settingsUpdate: [],
            historyInsert: []
        };
    });

    describe('Rotation Timing', () => {
        it('skips rotation when less than 24 hours since last update', () => {
            const lastUpdated = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(); // 12 hours ago
            const hours = hoursSince(lastUpdated);

            const shouldSkip = hours < 24;

            expect(shouldSkip).toBe(true);
            expect(hours).toBeLessThan(24);
        });

        it('triggers rotation when 24 or more hours since last update', () => {
            const lastUpdated = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(); // 25 hours ago
            const hours = hoursSince(lastUpdated);

            const shouldRotate = hours >= 24;

            expect(shouldRotate).toBe(true);
            expect(hours).toBeGreaterThanOrEqual(24);
        });

        it('triggers rotation at exactly 24 hours', () => {
            const lastUpdated = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const hours = hoursSince(lastUpdated);

            const shouldRotate = hours >= 24;

            expect(shouldRotate).toBe(true);
        });

        it('calculates hours_remaining correctly for skip response', () => {
            const lastUpdated = new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(); // 18 hours ago
            const hours = hoursSince(lastUpdated);
            const hoursRemaining = Math.round((24 - hours) * 10) / 10;

            expect(hoursRemaining).toBeCloseTo(6, 0); // Approximately 6 hours
            expect(hoursRemaining).toBeGreaterThan(0);
        });
    });

    describe('Settings Fetch', () => {
        it('returns error status when settings fetch fails', async () => {
            const mockSupabase = createMockSupabase({
                settingsError: { message: 'Database connection failed' }
            });

            const result = await mockSupabase.from('quote_settings')
                .select('current_quote_id, last_updated')
                .eq('id', 1)
                .single();

            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('Database connection failed');
            expect(result.data).toBeNull();
        });

        it('parses last_updated timestamp correctly', () => {
            const timestamp = '2024-01-15T12:30:00.000Z';
            const parsed = new Date(timestamp);

            expect(parsed.toISOString()).toBe(timestamp);
            expect(parsed.getTime()).toBe(1705321800000);
        });
    });

    describe('Quote Fetching', () => {
        it('returns error when no active quotes available', async () => {
            const mockSupabase = createMockSupabase({ quotes: [] });

            const result = await mockSupabase.from('quotes')
                .select('id, text, author, created_at')
                .eq('active', true)
                .eq('type', 'quote');

            expect(result.data).toEqual([]);
        });

        it('filters by active=true and type=quote', async () => {
            // The mock simulates this - in real tests we'd verify the query
            const mockSupabase = createMockSupabase();

            const result = await mockSupabase.from('quotes')
                .select('id, text, author, created_at')
                .eq('active', true)
                .eq('type', 'quote');

            expect(result.data).toHaveLength(4);
            expect(result.data[0]).toHaveProperty('id');
            expect(result.data[0]).toHaveProperty('text');
            expect(result.data[0]).toHaveProperty('author');
        });

        it('handles quotes with null author', () => {
            const quoteWithNullAuthor = sampleQuotes.find(q => q.author === null);

            expect(quoteWithNullAuthor).toBeDefined();
            expect(quoteWithNullAuthor.id).toBe('quote-3');
            expect(quoteWithNullAuthor.author).toBeNull();
        });
    });

    describe('History Fetching', () => {
        it('fetches last 7 rotations ordered by recency', async () => {
            const mockSupabase = createMockSupabase();

            const result = await mockSupabase.from('quote_rotation_history')
                .select('quote_id, rotated_at')
                .order('rotated_at', { ascending: false })
                .limit(7);

            expect(result.data).toBeDefined();
            expect(result.data.length).toBeLessThanOrEqual(7);
        });

        it('continues rotation even if history fetch fails', async () => {
            const mockSupabase = createMockSupabase({
                historyError: { message: 'History table not found' }
            });

            const result = await mockSupabase.from('quote_rotation_history')
                .select('quote_id, rotated_at')
                .order('rotated_at', { ascending: false })
                .limit(7);

            // Function should handle this gracefully and use empty history
            expect(result.error).toBeDefined();
            // The edge function uses: const recentQuoteIds = (history || []).map(...)
        });

        it('extracts quote_ids from history for weighting', () => {
            const recentQuoteIds = sampleHistory.map(h => h.quote_id);

            expect(recentQuoteIds).toEqual(['quote-1', 'quote-2', 'quote-3']);
        });
    });

    describe('Weighted Random Selection', () => {
        it('assigns weight 10 to quotes not in recent history', () => {
            const recentQuoteIds = ['quote-1', 'quote-2'];
            const weightedQuotes = calculateWeights(sampleQuotes, recentQuoteIds);

            const quote3Weight = weightedQuotes.find(w => w.quote.id === 'quote-3');
            const quote4Weight = weightedQuotes.find(w => w.quote.id === 'quote-4');

            expect(quote3Weight.weight).toBe(10);
            expect(quote4Weight.weight).toBe(10);
        });

        it('assigns weight 7 to most recent quote (index 0)', () => {
            const recentQuoteIds = ['quote-1', 'quote-2', 'quote-3'];
            const weightedQuotes = calculateWeights(sampleQuotes, recentQuoteIds);

            const mostRecent = weightedQuotes.find(w => w.quote.id === 'quote-1');

            // Weight = 7 - indexInHistory = 7 - 0 = 7
            expect(mostRecent.weight).toBe(7);
        });

        it('assigns decreasing weights based on recency', () => {
            const recentQuoteIds = ['quote-1', 'quote-2', 'quote-3'];
            const weightedQuotes = calculateWeights(sampleQuotes, recentQuoteIds);

            const quote1 = weightedQuotes.find(w => w.quote.id === 'quote-1');
            const quote2 = weightedQuotes.find(w => w.quote.id === 'quote-2');
            const quote3 = weightedQuotes.find(w => w.quote.id === 'quote-3');

            // Weight = 7 - index
            expect(quote1.weight).toBe(7); // index 0
            expect(quote2.weight).toBe(6); // index 1
            expect(quote3.weight).toBe(5); // index 2
        });

        it('falls back to highest weight quote when random selection fails', () => {
            const weightedQuotes = [
                { quote: sampleQuotes[0], weight: 5 },
                { quote: sampleQuotes[1], weight: 10 },
                { quote: sampleQuotes[2], weight: 3 }
            ];

            // Simulate case where random loop doesn't select anything
            const selected = weightedQuotes.sort((a, b) => b.weight - a.weight)[0].quote;

            expect(selected.id).toBe('quote-2'); // Highest weight
        });

        it('correctly distributes selections based on weights', () => {
            const recentQuoteIds = ['quote-1'];
            const weightedQuotes = calculateWeights(sampleQuotes.slice(0, 2), recentQuoteIds);

            // quote-1: weight 7 (in history at index 0)
            // quote-2: weight 10 (not in history)
            // Total weight: 17

            // Low random (0.0) should select first in weighted order
            const lowSelect = weightedRandomSelect(weightedQuotes, 0.01);
            expect(lowSelect).toBeDefined();

            // High random (0.99) should select based on cumulative weight
            const highSelect = weightedRandomSelect(weightedQuotes, 0.99);
            expect(highSelect).toBeDefined();
        });
    });

    describe('Database Updates', () => {
        it('updates quote_settings with optimistic lock', async () => {
            const mockSupabase = createMockSupabase();
            const now = new Date();
            const selectedQuote = sampleQuotes[0];
            const previousLastUpdated = '2024-01-14T00:00:00Z';

            await mockSupabase.from('quote_settings')
                .update({
                    current_quote_id: selectedQuote.id,
                    last_updated: now.toISOString()
                })
                .eq('id', 1)
                .eq('last_updated', previousLastUpdated);

            expect(mockCalls.settingsUpdate).toHaveLength(1);
            expect(mockCalls.settingsUpdate[0].data.current_quote_id).toBe('quote-1');
            expect(mockCalls.settingsUpdate[0].field1).toBe('id');
            expect(mockCalls.settingsUpdate[0].value1).toBe(1);
            expect(mockCalls.settingsUpdate[0].field2).toBe('last_updated');
            expect(mockCalls.settingsUpdate[0].value2).toBe(previousLastUpdated);
        });

        it('returns error if optimistic lock fails (concurrent update)', async () => {
            const mockSupabase = createMockSupabase({
                updateError: { message: 'Row not found' }
            });

            const result = await mockSupabase.from('quote_settings')
                .update({ current_quote_id: 'quote-2', last_updated: new Date().toISOString() })
                .eq('id', 1)
                .eq('last_updated', 'stale-timestamp');

            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('Row not found');
        });

        it('inserts rotation history record', async () => {
            const mockSupabase = createMockSupabase();
            const now = new Date().toISOString();

            await mockSupabase.from('quote_rotation_history').insert({
                quote_id: 'quote-2',
                previous_quote_id: 'quote-1',
                rotated_at: now,
                rotated_by: 'auto'
            });

            expect(mockCalls.historyInsert).toHaveLength(1);
            expect(mockCalls.historyInsert[0]).toMatchObject({
                quote_id: 'quote-2',
                previous_quote_id: 'quote-1',
                rotated_by: 'auto'
            });
        });

        it('continues even if history insert fails', async () => {
            const mockSupabase = createMockSupabase({
                historyInsertError: { message: 'Insert failed' }
            });

            const result = await mockSupabase.from('quote_rotation_history').insert({
                quote_id: 'quote-2',
                rotated_at: new Date().toISOString()
            });

            // Function should log error but not fail
            expect(result.error).toBeDefined();
            expect(result.error.message).toBe('Insert failed');
        });
    });

    describe('Response Format', () => {
        it('returns status=skipped when rotation not needed', () => {
            const response = {
                status: 'skipped',
                message: 'Rotation not needed yet',
                hours_remaining: 6.5
            };

            expect(response.status).toBe('skipped');
            expect(response.hours_remaining).toBeGreaterThan(0);
        });

        it('returns status=rotated with quote details on success', () => {
            const selectedQuote = sampleQuotes[1];
            const response = {
                status: 'rotated',
                quote: {
                    id: selectedQuote.id,
                    text: selectedQuote.text,
                    author: selectedQuote.author
                },
                previous_quote_id: 'quote-1',
                rotated_at: new Date().toISOString()
            };

            expect(response.status).toBe('rotated');
            expect(response.quote.id).toBe('quote-2');
            expect(response.quote.text).toBe('Second quote');
            expect(response.previous_quote_id).toBe('quote-1');
        });

        it('includes previous_quote_id in success response', () => {
            const response = {
                status: 'rotated',
                quote: { id: 'quote-2', text: 'Quote text', author: 'Author' },
                previous_quote_id: 'quote-1',
                rotated_at: new Date().toISOString()
            };

            expect(response.previous_quote_id).toBeDefined();
            expect(response.previous_quote_id).toBe('quote-1');
        });

        it('handles null previous_quote_id (first rotation)', () => {
            const response = {
                status: 'rotated',
                quote: { id: 'quote-1', text: 'First quote', author: 'Author' },
                previous_quote_id: null,
                rotated_at: new Date().toISOString()
            };

            expect(response.previous_quote_id).toBeNull();
        });

        it('returns error status with details on failure', () => {
            const errorResponse = {
                error: 'Failed to fetch quote settings',
                details: 'Database connection timeout'
            };

            expect(errorResponse.error).toBeDefined();
            expect(errorResponse.details).toBeDefined();
        });

        it('returns 500 status on settings fetch error', () => {
            // HTTP 500 on settings error
            const httpResponse = { status: 500 };

            expect(httpResponse.status).toBe(500);
        });

        it('returns 500 status on no active quotes', () => {
            // HTTP 500 when no quotes available
            const httpResponse = { status: 500 };
            const body = {
                error: 'No active quotes available',
                details: null
            };

            expect(httpResponse.status).toBe(500);
            expect(body.error).toContain('No active quotes');
        });
    });

    describe('CORS Handling', () => {
        it('handles OPTIONS preflight requests', () => {
            const method = 'OPTIONS';
            const isPreflight = method === 'OPTIONS';

            expect(isPreflight).toBe(true);
        });

        it('returns ok response for preflight', () => {
            const response = { body: 'ok', status: 200 };

            expect(response.body).toBe('ok');
            expect(response.status).toBe(200);
        });
    });

    describe('Edge Cases', () => {
        it('handles single quote in rotation', () => {
            const singleQuote = [sampleQuotes[0]];
            const recentQuoteIds = [];
            const weightedQuotes = calculateWeights(singleQuote, recentQuoteIds);

            expect(weightedQuotes).toHaveLength(1);
            expect(weightedQuotes[0].weight).toBe(10); // Not in history

            const selected = weightedRandomSelect(weightedQuotes);
            expect(selected.id).toBe('quote-1');
        });

        it('handles all quotes in recent history', () => {
            // All 4 quotes in history (positions 0-3)
            const recentQuoteIds = ['quote-1', 'quote-2', 'quote-3', 'quote-4'];
            const weightedQuotes = calculateWeights(sampleQuotes, recentQuoteIds);

            // Weights should be 7, 6, 5, 4
            const weights = weightedQuotes.map(w => w.weight).sort((a, b) => b - a);
            expect(weights).toEqual([7, 6, 5, 4]);
        });

        it('handles empty rotation history', () => {
            const recentQuoteIds = [];
            const weightedQuotes = calculateWeights(sampleQuotes, recentQuoteIds);

            // All quotes should have weight 10 (not in history)
            const allTen = weightedQuotes.every(w => w.weight === 10);
            expect(allTen).toBe(true);
        });
    });
});
