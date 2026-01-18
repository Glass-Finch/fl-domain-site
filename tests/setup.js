// Test Setup File
// Mocks for Supabase, navigator, and screen
import { vi } from 'vitest';
import { DOMAIN_ROUTING_CONFIG } from '../domain-routing-config.js';

// Mock Supabase client
export const mockSupabase = {
    from: (table) => ({
        select: (columns) => ({
            eq: () => ({ data: [], error: null, single: () => ({ data: null, error: null }) }),
            in: () => ({ data: [], error: null }),
            gte: () => ({ data: [], error: null }),
            lte: () => ({ data: [], error: null }),
            single: () => ({ data: null, error: null }),
            data: [],
            error: null
        }),
        insert: () => ({ data: null, error: null }),
        update: () => ({ data: null, error: null }),
        upsert: () => ({ data: null, error: null }),
        delete: () => ({ data: null, error: null })
    })
};

// Mock navigator for device detection tests
// Tests can override these values as needed
export function mockNavigator(userAgent, platform = 'iPhone') {
    Object.defineProperty(global, 'navigator', {
        value: {
            userAgent: userAgent,
            platform: platform,
            language: 'en-US',
            languages: ['en-US', 'en']
        },
        writable: true,
        configurable: true
    });
}

// Mock screen for device detection tests
export function mockScreen(width, height) {
    Object.defineProperty(global, 'screen', {
        value: {
            width: width,
            height: height,
            availWidth: width,
            availHeight: height
        },
        writable: true,
        configurable: true
    });
}

// Mock window.location
export function mockLocation(hostname = DOMAIN_ROUTING_CONFIG.domains.frank_primary, pathname = '/', search = '') {
    Object.defineProperty(global, 'location', {
        value: {
            hostname: hostname,
            pathname: pathname,
            search: search,
            href: `https://${hostname}${pathname}${search}`,
            origin: `https://${hostname}`
        },
        writable: true,
        configurable: true
    });
}

// Mock localStorage
export const mockLocalStorage = (() => {
    let store = {};
    return {
        getItem: (key) => store[key] || null,
        setItem: (key, value) => { store[key] = String(value); },
        removeItem: (key) => { delete store[key]; },
        clear: () => { store = {}; }
    };
})();

Object.defineProperty(global, 'localStorage', {
    value: mockLocalStorage,
    writable: true,
    configurable: true
});

// Set default mocks (tests can override)
mockNavigator('Mozilla/5.0 (iPhone; CPU iPhone OS 18_3_2 like Mac OS X) AppleWebKit/605.1.15');
mockScreen(375, 667);
mockLocation();

// Helper to reset all mocks between tests
export function resetMocks() {
    mockNavigator('Mozilla/5.0 (iPhone; CPU iPhone OS 18_3_2 like Mac OS X) AppleWebKit/605.1.15');
    mockScreen(375, 667);
    mockLocation();
    mockLocalStorage.clear();
}

// Mock fetch for API calls
export function mockFetch(responses = {}) {
    global.fetch = vi.fn((url) => {
        const response = responses[url] || { ok: true, json: () => Promise.resolve({}) };
        return Promise.resolve({
            ok: response.ok !== false,
            json: () => Promise.resolve(response.data || response),
            text: () => Promise.resolve(JSON.stringify(response.data || response))
        });
    });
}

// Mock confirm/alert for dialog tests
export function mockDialogs() {
    global.confirm = vi.fn(() => true);
    global.alert = vi.fn();
}

// Create a mock Supabase client with chainable query methods
export function createMockSupabaseClient(options = {}) {
    const { defaultData = [], defaultError = null } = options;

    const createChain = (data = defaultData, error = defaultError) => {
        const chain = {
            select: vi.fn(() => chain),
            insert: vi.fn(() => chain),
            update: vi.fn(() => chain),
            upsert: vi.fn(() => chain),
            delete: vi.fn(() => chain),
            eq: vi.fn(() => chain),
            neq: vi.fn(() => chain),
            in: vi.fn(() => chain),
            not: vi.fn(() => chain),
            gte: vi.fn(() => chain),
            lte: vi.fn(() => chain),
            order: vi.fn(() => chain),
            limit: vi.fn(() => chain),
            single: vi.fn(() => Promise.resolve({ data: data[0] || null, error })),
            then: (resolve) => resolve({ data, error })
        };
        return chain;
    };

    return {
        from: vi.fn(() => createChain())
    };
}

