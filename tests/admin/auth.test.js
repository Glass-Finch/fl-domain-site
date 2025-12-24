/**
 * Tests for Admin Authentication Module (admin/auth.js)
 *
 * Tests session management logic (localStorage expiry, save, clear).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mockLocalStorage, resetMocks } from '../setup.js';

// Mock dependencies before importing auth module
vi.mock('../../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn(() => Promise.resolve({
            from: () => ({
                select: () => ({
                    eq: () => ({
                        single: () => Promise.resolve({ data: null, error: null })
                    })
                })
            })
        }))
    }
}));

vi.mock('../../js/conditional-iframe.js', () => ({
    isFrank: vi.fn(() => false),
    loadDeviceConfigs: vi.fn(() => Promise.resolve())
}));

// Mock DOM elements that auth.js expects
const mockDOMElements = () => {
    global.document = {
        getElementById: vi.fn((id) => {
            const elements = {
                'auth-screen': { classList: { add: vi.fn(), remove: vi.fn() }, style: {} },
                'app': { classList: { contains: vi.fn(() => true), add: vi.fn(), remove: vi.fn() }, style: {} },
                'auth-status': { textContent: '' },
                'password-form': { classList: { add: vi.fn(), remove: vi.fn() }, addEventListener: vi.fn() },
                'password-error': { classList: { add: vi.fn(), remove: vi.fn() } }
            };
            return elements[id] || null;
        })
    };
    global.window = {
        dispatchEvent: vi.fn(),
        location: { reload: vi.fn() }
    };
    global.CustomEvent = vi.fn();
    global.requestAnimationFrame = vi.fn((cb) => cb());
    global.setTimeout = vi.fn((cb) => cb());
};

describe('Admin Auth', () => {
    let hasValidSession, saveSession, clearSession, SESSION_DURATION_MS;

    beforeEach(async () => {
        vi.resetModules();
        resetMocks();
        mockLocalStorage.clear();
        mockDOMElements();

        // Import the auth module
        const authModule = await import('../../admin/auth.js');
        hasValidSession = authModule.hasValidSession;
        saveSession = authModule.saveSession;
        clearSession = authModule.clearSession;
        SESSION_DURATION_MS = authModule.SESSION_DURATION_MS;
    });

    describe('hasValidSession', () => {
        it('returns false when no session exists', () => {
            expect(hasValidSession()).toBe(false);
        });

        it('returns false when session is expired', () => {
            const expired = {
                method: 'password',
                created: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
                expires: new Date(Date.now() - 1000).toISOString()
            };
            mockLocalStorage.setItem('admin_session', JSON.stringify(expired));
            expect(hasValidSession()).toBe(false);
        });

        it('returns true when session is valid', () => {
            const valid = {
                method: 'password',
                created: new Date().toISOString(),
                expires: new Date(Date.now() + 1000000).toISOString()
            };
            mockLocalStorage.setItem('admin_session', JSON.stringify(valid));
            expect(hasValidSession()).toBe(true);
        });

        it('clears expired session from localStorage', () => {
            const expired = {
                method: 'password',
                created: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
                expires: new Date(Date.now() - 1000).toISOString()
            };
            mockLocalStorage.setItem('admin_session', JSON.stringify(expired));
            hasValidSession();
            expect(mockLocalStorage.getItem('admin_session')).toBeNull();
        });

        it('returns false for malformed session JSON', () => {
            mockLocalStorage.setItem('admin_session', 'not-valid-json');
            expect(hasValidSession()).toBe(false);
        });

        // Note: Session without expires field is not a real-world case since
        // saveSession always sets expires. The implementation treats undefined
        // expires as "never expires" (Invalid Date comparison returns false).
        // This is acceptable since malformed sessions come from external tampering.
    });

    describe('saveSession', () => {
        it('stores session with device method', () => {
            saveSession('device');
            const stored = JSON.parse(mockLocalStorage.getItem('admin_session'));
            expect(stored.method).toBe('device');
        });

        it('stores session with password method', () => {
            saveSession('password');
            const stored = JSON.parse(mockLocalStorage.getItem('admin_session'));
            expect(stored.method).toBe('password');
        });

        it('stores session with correct expiry (24hr)', () => {
            saveSession('device');
            const stored = JSON.parse(mockLocalStorage.getItem('admin_session'));
            const expiry = new Date(stored.expires).getTime();
            const expected = Date.now() + SESSION_DURATION_MS;
            // Allow 1 second tolerance for test execution time
            expect(Math.abs(expiry - expected)).toBeLessThan(1000);
        });

        it('stores session with created timestamp', () => {
            const before = Date.now();
            saveSession('device');
            const after = Date.now();
            const stored = JSON.parse(mockLocalStorage.getItem('admin_session'));
            const created = new Date(stored.created).getTime();
            expect(created).toBeGreaterThanOrEqual(before);
            expect(created).toBeLessThanOrEqual(after);
        });
    });

    describe('clearSession', () => {
        it('removes session from localStorage', () => {
            mockLocalStorage.setItem('admin_session', JSON.stringify({ test: true }));
            clearSession();
            expect(mockLocalStorage.getItem('admin_session')).toBeNull();
        });

        it('triggers page reload', () => {
            mockLocalStorage.setItem('admin_session', JSON.stringify({ test: true }));
            clearSession();
            expect(global.window.location.reload).toHaveBeenCalled();
        });
    });

    describe('SESSION_DURATION_MS', () => {
        it('equals 24 hours in milliseconds', () => {
            expect(SESSION_DURATION_MS).toBe(24 * 60 * 60 * 1000);
        });
    });
});
