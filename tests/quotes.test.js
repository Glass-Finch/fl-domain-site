/**
 * Tests for Main Site Quotes Module (js/quotes.js)
 *
 * Tests the QuotesAPI class which handles:
 * 1. Daily quote fetching with fallback chain
 * 2. Quote CRUD operations (admin)
 * 3. User banner text (24-hour window)
 * 4. Banner settings management
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock data
const MOCK_QUOTE = {
    id: 1,
    text: 'Test quote text',
    author: 'Test Author',
    active: true,
    type: 'quote',
    created_at: '2025-01-01T00:00:00Z'
};

const MOCK_DISPLAY = {
    id: 1,
    text: 'Banner display text',
    author: 'Display Author',
    type: 'user_text',
    priority: 1
};

const MOCK_BANNER_TEXT = {
    id: 1,
    text: 'User submitted banner',
    author: 'User',
    created_at: new Date().toISOString()
};

const MOCK_SETTINGS = {
    setting_value: { editing_enabled: true }
};

// Create mock Supabase client with chainable methods
function createMockSupabase(options = {}) {
    const {
        displayData = MOCK_DISPLAY,
        displayError = null,
        quotesData = [MOCK_QUOTE],
        quotesError = null,
        bannerData = MOCK_BANNER_TEXT,
        bannerError = null,
        settingsData = MOCK_SETTINGS,
        settingsError = null,
        insertError = null,
        updateError = null,
        deleteError = null,
        upsertError = null
    } = options;

    return {
        from: vi.fn((table) => {
            if (table === 'current_banner_display') {
                return {
                    select: vi.fn(() => ({
                        limit: vi.fn(() => ({
                            single: vi.fn(() => Promise.resolve({ data: displayData, error: displayError }))
                        }))
                    }))
                };
            }
            if (table === 'quotes') {
                return {
                    select: vi.fn(() => ({
                        eq: vi.fn(() => ({
                            eq: vi.fn(() => ({
                                limit: vi.fn(() => ({
                                    single: vi.fn(() => Promise.resolve({ data: quotesData[0], error: quotesError }))
                                }))
                            })),
                            single: vi.fn(() => Promise.resolve({ data: quotesData[0], error: quotesError }))
                        })),
                        order: vi.fn(() => Promise.resolve({ data: quotesData, error: quotesError }))
                    })),
                    insert: vi.fn(() => ({
                        select: vi.fn(() => ({
                            single: vi.fn(() => Promise.resolve({ data: MOCK_QUOTE, error: insertError }))
                        }))
                    })),
                    update: vi.fn(() => ({
                        eq: vi.fn(() => ({
                            select: vi.fn(() => ({
                                single: vi.fn(() => Promise.resolve({ data: MOCK_QUOTE, error: updateError }))
                            }))
                        }))
                    })),
                    delete: vi.fn(() => ({
                        eq: vi.fn(() => Promise.resolve({ error: deleteError }))
                    }))
                };
            }
            if (table === 'quote_settings') {
                return {
                    update: vi.fn(() => ({
                        eq: vi.fn(() => ({
                            select: vi.fn(() => ({
                                single: vi.fn(() => Promise.resolve({ data: { current_quote_id: 1 }, error: updateError }))
                            }))
                        }))
                    }))
                };
            }
            if (table === 'user_banner_text') {
                return {
                    select: vi.fn(() => ({
                        gte: vi.fn(() => ({
                            order: vi.fn(() => ({
                                limit: vi.fn(() => ({
                                    maybeSingle: vi.fn(() => Promise.resolve({ data: bannerData, error: bannerError }))
                                }))
                            }))
                        }))
                    })),
                    insert: vi.fn(() => ({
                        select: vi.fn(() => ({
                            single: vi.fn(() => Promise.resolve({ data: bannerData, error: insertError }))
                        }))
                    }))
                };
            }
            if (table === 'user_banner_history') {
                return {
                    select: vi.fn(() => ({
                        limit: vi.fn(() => Promise.resolve({ data: [bannerData], error: bannerError }))
                    }))
                };
            }
            if (table === 'app_settings') {
                return {
                    select: vi.fn(() => ({
                        eq: vi.fn(() => ({
                            maybeSingle: vi.fn(() => Promise.resolve({ data: settingsData, error: settingsError }))
                        }))
                    })),
                    upsert: vi.fn(() => ({
                        select: vi.fn(() => ({
                            single: vi.fn(() => Promise.resolve({
                                data: { setting_value: { editing_enabled: true } },
                                error: upsertError
                            }))
                        }))
                    }))
                };
            }
            return {};
        })
    };
}

// Mock supabase-config module
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn()
    }
}));

describe('QuotesAPI', () => {
    let quotesAPI;
    let mockSupabase;
    let supabaseConfig;

    beforeEach(async () => {
        vi.resetModules();

        mockSupabase = createMockSupabase();
        supabaseConfig = await import('../js/supabase-config.js');
        supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

        // Import fresh instance
        const module = await import('../js/quotes.js');
        quotesAPI = module.default;
        quotesAPI.supabase = null; // Reset for fresh init
    });

    describe('getDailyQuote', () => {
        it('returns display data from current_banner_display view', async () => {
            const result = await quotesAPI.getDailyQuote();

            expect(result.text).toBe('Banner display text');
            expect(result.author).toBe('Display Author');
        });

        it('falls back to active quote when display view fails', async () => {
            mockSupabase = createMockSupabase({ displayError: new Error('View failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getDailyQuote();

            expect(result.text).toBe('Test quote text');
        });

        it('falls back to active quote when display is null', async () => {
            mockSupabase = createMockSupabase({ displayData: null });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getDailyQuote();

            expect(result.text).toBe('Test quote text');
        });

        it('returns hardcoded fallback when all queries fail', async () => {
            mockSupabase = createMockSupabase({
                displayError: new Error('View failed'),
                quotesData: null
            });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getDailyQuote();

            expect(result.text).toContain('Contact admin@franklisk.com');
            expect(result.type).toBe('fallback');
        });

        it('returns hardcoded fallback on exception', async () => {
            mockSupabase = {
                from: vi.fn(() => { throw new Error('Database unavailable'); })
            };
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getDailyQuote();

            expect(result.text).toContain('Contact admin@franklisk.com');
            expect(result.type).toBe('fallback');
        });
    });

    describe('setDailyQuote', () => {
        it('updates quote_settings and returns the quote', async () => {
            const result = await quotesAPI.setDailyQuote(1);

            expect(result.success).toBe(true);
            expect(result.data).toBeDefined();
        });

        it('returns error on update failure', async () => {
            mockSupabase = createMockSupabase({ updateError: new Error('Update failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.setDailyQuote(1);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Update failed');
        });
    });

    describe('getAllQuotes', () => {
        it('returns all quotes ordered by created_at', async () => {
            const result = await quotesAPI.getAllQuotes();

            expect(result.success).toBe(true);
            expect(result.data).toHaveLength(1);
            expect(result.data[0].text).toBe('Test quote text');
        });

        it('returns empty array on error', async () => {
            mockSupabase = createMockSupabase({ quotesError: new Error('Query failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getAllQuotes();

            expect(result.success).toBe(false);
            expect(result.data).toEqual([]);
            expect(result.error).toBe('Query failed');
        });
    });

    describe('createQuote', () => {
        it('creates a new quote and returns it', async () => {
            const newQuote = { text: 'New quote', author: 'New Author' };
            const result = await quotesAPI.createQuote(newQuote);

            expect(result.success).toBe(true);
            expect(result.data).toBeDefined();
        });

        it('returns error on insert failure', async () => {
            mockSupabase = createMockSupabase({ insertError: new Error('Insert failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.createQuote({ text: 'Test' });

            expect(result.success).toBe(false);
            expect(result.error).toBe('Insert failed');
        });
    });

    describe('updateQuote', () => {
        it('updates a quote and returns it', async () => {
            const result = await quotesAPI.updateQuote(1, { text: 'Updated text' });

            expect(result.success).toBe(true);
            expect(result.data).toBeDefined();
        });

        it('returns error on update failure', async () => {
            mockSupabase = createMockSupabase({ updateError: new Error('Update failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.updateQuote(1, { text: 'Updated' });

            expect(result.success).toBe(false);
            expect(result.error).toBe('Update failed');
        });
    });

    describe('deleteQuote', () => {
        it('deletes a quote successfully', async () => {
            const result = await quotesAPI.deleteQuote(1);

            expect(result.success).toBe(true);
            expect(result.error).toBeNull();
        });

        it('returns error on delete failure', async () => {
            mockSupabase = createMockSupabase({ deleteError: new Error('Delete failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.deleteQuote(1);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Delete failed');
        });
    });

    describe('toggleQuoteActive', () => {
        it('calls updateQuote with active status', async () => {
            const result = await quotesAPI.toggleQuoteActive(1, false);

            expect(result.success).toBe(true);
        });
    });

    describe('getUserBannerText', () => {
        it('returns banner text within 24-hour window', async () => {
            const result = await quotesAPI.getUserBannerText();

            expect(result.success).toBe(true);
            expect(result.data.text).toBe('User submitted banner');
        });

        it('returns null when no recent banner exists', async () => {
            mockSupabase = createMockSupabase({ bannerData: null });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getUserBannerText();

            expect(result.success).toBe(true);
            expect(result.data).toBeNull();
        });

        it('returns error on query failure', async () => {
            mockSupabase = createMockSupabase({ bannerError: new Error('Query failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getUserBannerText();

            expect(result.success).toBe(false);
            expect(result.error).toBe('Query failed');
        });
    });

    describe('saveUserBannerText', () => {
        it('saves banner text with all location data', async () => {
            const result = await quotesAPI.saveUserBannerText(
                'Test banner',
                'Author',
                '192.168.1.1',
                { country: 'US', region: 'CA', city: 'San Francisco' }
            );

            expect(result.success).toBe(true);
            expect(result.data).toBeDefined();
        });

        it('saves banner text with minimal data', async () => {
            const result = await quotesAPI.saveUserBannerText('Test banner');

            expect(result.success).toBe(true);
        });

        it('returns error on insert failure', async () => {
            mockSupabase = createMockSupabase({ insertError: new Error('Insert failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.saveUserBannerText('Test');

            expect(result.success).toBe(false);
            expect(result.error).toBe('Insert failed');
        });
    });

    describe('getUserBannerHistory', () => {
        it('returns banner history with default limit', async () => {
            const result = await quotesAPI.getUserBannerHistory();

            expect(result.success).toBe(true);
            expect(result.data).toHaveLength(1);
        });

        it('accepts custom limit parameter', async () => {
            const result = await quotesAPI.getUserBannerHistory(10);

            expect(result.success).toBe(true);
        });

        it('returns error on query failure', async () => {
            mockSupabase = createMockSupabase({ bannerError: new Error('Query failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getUserBannerHistory();

            expect(result.success).toBe(false);
            expect(result.error).toBe('Query failed');
        });
    });

    describe('getBannerSettings', () => {
        it('returns banner settings', async () => {
            const result = await quotesAPI.getBannerSettings();

            expect(result.success).toBe(true);
            expect(result.data.editing_enabled).toBe(true);
        });

        it('returns default settings when none exist', async () => {
            mockSupabase = createMockSupabase({ settingsData: null });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getBannerSettings();

            expect(result.success).toBe(true);
            expect(result.data.editing_enabled).toBe(true);
        });

        it('returns default settings on error', async () => {
            mockSupabase = createMockSupabase({ settingsError: new Error('Query failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.getBannerSettings();

            expect(result.success).toBe(false);
            expect(result.data.editing_enabled).toBe(true); // Default
        });
    });

    describe('setBannerSettings', () => {
        it('upserts banner settings', async () => {
            const result = await quotesAPI.setBannerSettings({ editing_enabled: false });

            expect(result.success).toBe(true);
        });

        it('returns error on upsert failure', async () => {
            mockSupabase = createMockSupabase({ upsertError: new Error('Upsert failed') });
            supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));
            quotesAPI.supabase = null;

            const result = await quotesAPI.setBannerSettings({ editing_enabled: false });

            expect(result.success).toBe(false);
            expect(result.error).toBe('Upsert failed');
        });
    });

    describe('Initialization', () => {
        it('initializes Supabase client on first call', async () => {
            quotesAPI.supabase = null;
            await quotesAPI.getDailyQuote();

            expect(supabaseConfig.default.getClient).toHaveBeenCalled();
        });

        it('reuses existing Supabase client', async () => {
            quotesAPI.supabase = mockSupabase;
            await quotesAPI.getDailyQuote();
            await quotesAPI.getDailyQuote();

            // getClient should not be called again since supabase is already set
            expect(supabaseConfig.default.getClient).toHaveBeenCalledTimes(0);
        });
    });
});
