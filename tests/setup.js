// Test Setup File
// Mocks for Supabase, navigator, and screen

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
export function mockLocation(hostname = 'franklisk.com', pathname = '/', search = '') {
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
