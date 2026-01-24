/**
 * Tests for Quotes Module (js/quotes.js)
 *
 * Tests only the fallback logic in getDailyQuote().
 * All CRUD operations are thin Supabase wrappers - tested via integration tests.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

const ADMIN_EMAIL = DOMAIN_ROUTING_CONFIG.emails.admin;

// Mock supabase-config
vi.mock('../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn()
    }
}));

describe('getDailyQuote fallback chain', () => {
    let quotesAPI;
    let supabaseConfig;

    beforeEach(async () => {
        vi.resetModules();
        supabaseConfig = await import('../js/supabase-config.js');
    });

    it('returns fallback when current_banner_display fails and quotes table fails', async () => {
        // Mock Supabase to fail on both queries
        const mockSupabase = {
            from: vi.fn((table) => {
                if (table === 'current_banner_display') {
                    return {
                        select: () => ({
                            limit: () => ({
                                single: () => Promise.resolve({ data: null, error: new Error('View failed') })
                            })
                        })
                    };
                }
                if (table === 'quotes') {
                    return {
                        select: () => ({
                            eq: () => ({
                                eq: () => ({
                                    limit: () => ({
                                        single: () => Promise.resolve({ data: null, error: new Error('No quotes') })
                                    })
                                })
                            })
                        })
                    };
                }
                return {};
            })
        };
        supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

        const module = await import('../js/quotes.js');
        quotesAPI = module.default;
        quotesAPI.supabase = null;

        const result = await quotesAPI.getDailyQuote();

        // Should return the hardcoded fallback
        expect(result.text).toContain(`Contact ${ADMIN_EMAIL}`);
        expect(result.type).toBe('fallback');
    });

    it('returns fallback when Supabase throws exception', async () => {
        const mockSupabase = {
            from: vi.fn(() => { throw new Error('Database unavailable'); })
        };
        supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

        const module = await import('../js/quotes.js');
        quotesAPI = module.default;
        quotesAPI.supabase = null;

        const result = await quotesAPI.getDailyQuote();

        expect(result.text).toContain(`Contact ${ADMIN_EMAIL}`);
        expect(result.type).toBe('fallback');
    });

    it('falls back to quotes table when current_banner_display returns null', async () => {
        const mockQuote = { id: 1, text: 'Test quote', author: 'Test', type: 'quote' };
        const mockSupabase = {
            from: vi.fn((table) => {
                if (table === 'current_banner_display') {
                    return {
                        select: () => ({
                            limit: () => ({
                                single: () => Promise.resolve({ data: null, error: null })
                            })
                        })
                    };
                }
                if (table === 'quotes') {
                    return {
                        select: () => ({
                            eq: () => ({
                                eq: () => ({
                                    limit: () => ({
                                        single: () => Promise.resolve({ data: mockQuote, error: null })
                                    })
                                })
                            })
                        })
                    };
                }
                return {};
            })
        };
        supabaseConfig.default.getClient = vi.fn(() => Promise.resolve(mockSupabase));

        const module = await import('../js/quotes.js');
        quotesAPI = module.default;
        quotesAPI.supabase = null;

        const result = await quotesAPI.getDailyQuote();

        // Should return the quote from quotes table fallback
        expect(result.text).toBe('Test quote');
        expect(result.type).toBe('quote');
    });
});
