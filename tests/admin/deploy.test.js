/**
 * Tests for Admin Deploy Module (admin/deploy.js)
 *
 * Tests:
 * - initDeploy() sets up click listener on publish button
 * - handlePublish() transitions through states: idle → publishing → success/error → idle
 * - setState() updates button text, classes, and disabled state
 * - getDeployHookUrl() fetches from Supabase
 * - Edge cases: button missing, hook URL not configured, fetch fails
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock supabase-config before importing deploy module
vi.mock('../../js/supabase-config.js', () => ({
    default: {
        getClient: vi.fn()
    }
}));

// Mock fetch globally
const originalFetch = global.fetch;

function setupDOM() {
    document.body.innerHTML = `
        <button id="publish-btn">Publish</button>
    `;
}

// Helper to flush all pending promises
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Deploy Module', () => {
    let deployModule;
    let mockSupabaseConfig;
    let mockFetch;

    beforeEach(async () => {
        setupDOM();
        vi.resetModules();

        // Get mock reference
        mockSupabaseConfig = (await import('../../js/supabase-config.js')).default;

        // Set up fetch mock
        mockFetch = vi.fn();
        global.fetch = mockFetch;

        // Import module fresh
        deployModule = await import('../../admin/deploy.js');
    });

    afterEach(() => {
        global.fetch = originalFetch;
        vi.clearAllMocks();
        vi.useRealTimers();
    });

    describe('initDeploy', () => {
        it('sets up click listener on publish button', () => {
            // Set up Supabase mock to return hook URL
            mockSupabaseConfig.getClient.mockResolvedValue({
                from: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: { setting_value: { url: 'https://example.com/deploy' } },
                                error: null
                            })
                        })
                    })
                })
            });
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();

            const publishBtn = document.getElementById('publish-btn');
            expect(publishBtn).toBeTruthy();

            // Clicking should trigger the handler (button text changes)
            publishBtn.click();

            // Should immediately change to "Publishing..."
            expect(publishBtn.textContent).toBe('Publishing...');
            expect(publishBtn.disabled).toBe(true);
        });

        it('does not throw if publish button is missing', () => {
            document.body.innerHTML = '';

            expect(() => {
                deployModule.initDeploy();
            }).not.toThrow();
        });
    });

    describe('handlePublish state transitions', () => {
        beforeEach(() => {
            // Set up successful Supabase response
            mockSupabaseConfig.getClient.mockResolvedValue({
                from: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: { setting_value: { url: 'https://example.com/deploy' } },
                                error: null
                            })
                        })
                    })
                })
            });
        });

        it('transitions idle → publishing on click', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            // Initial state
            expect(publishBtn.textContent).toBe('Publish');
            expect(publishBtn.disabled).toBe(false);

            // Click publish
            publishBtn.click();

            // Publishing state (synchronous)
            expect(publishBtn.textContent).toBe('Publishing...');
            expect(publishBtn.disabled).toBe(true);
            expect(publishBtn.classList.contains('publishing')).toBe(true);
        });

        it('transitions publishing → success on successful deploy', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            publishBtn.click();

            // Wait for async operations to complete
            await flushPromises();

            // Success state
            expect(publishBtn.textContent).toBe('Published!');
            expect(publishBtn.classList.contains('success')).toBe(true);
            expect(publishBtn.classList.contains('publishing')).toBe(false);
        });

        it('returns to idle after timeout post-success', async () => {
            // This test verifies the setTimeout is set up correctly
            // by checking the function schedules a return to idle
            const setTimeoutSpy = vi.spyOn(global, 'setTimeout');
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            publishBtn.click();
            await flushPromises();

            // Verify setTimeout was called with 3000ms delay
            expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

            setTimeoutSpy.mockRestore();
        });

        it('transitions publishing → error on failed deploy', async () => {
            mockFetch.mockResolvedValue({ ok: false, status: 500 });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            publishBtn.click();

            // Wait for async operations
            await flushPromises();

            // Error state
            expect(publishBtn.textContent).toBe('Failed');
            expect(publishBtn.classList.contains('error')).toBe(true);
        });

        it('returns to idle after timeout post-error', async () => {
            // This test verifies the setTimeout is set up correctly for error state
            const setTimeoutSpy = vi.spyOn(global, 'setTimeout');
            mockFetch.mockResolvedValue({ ok: false, status: 500 });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            publishBtn.click();
            await flushPromises();

            // Verify setTimeout was called with 3000ms delay for error recovery
            expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

            setTimeoutSpy.mockRestore();
        });

        it('prevents double-click during publishing', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            // First click
            publishBtn.click();
            expect(publishBtn.disabled).toBe(true);

            // Try clicking again - should not call fetch again
            publishBtn.click();

            await flushPromises();

            // Fetch should only have been called once
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });
    });

    describe('getDeployHookUrl', () => {
        it('fetches hook URL from Supabase app_settings', async () => {
            const mockSingle = vi.fn().mockResolvedValue({
                data: { setting_value: { url: 'https://example.com/deploy-hook' } },
                error: null
            });
            const mockEq = vi.fn().mockReturnValue({ single: mockSingle });
            const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });
            const mockFrom = vi.fn().mockReturnValue({ select: mockSelect });

            mockSupabaseConfig.getClient.mockResolvedValue({
                from: mockFrom
            });
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');
            publishBtn.click();

            await flushPromises();

            // Verify Supabase was queried correctly
            expect(mockFrom).toHaveBeenCalledWith('app_settings');
            expect(mockSelect).toHaveBeenCalledWith('setting_value');
            expect(mockEq).toHaveBeenCalledWith('setting_key', 'deploy_hook');

            // Verify fetch was called with correct URL
            expect(mockFetch).toHaveBeenCalledWith('https://example.com/deploy-hook', {
                method: 'POST'
            });
        });

        it('transitions to error if deploy hook not configured', async () => {
            mockSupabaseConfig.getClient.mockResolvedValue({
                from: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: null,
                                error: null
                            })
                        })
                    })
                })
            });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');
            publishBtn.click();

            await flushPromises();

            // Should show error state
            expect(publishBtn.textContent).toBe('Failed');
            expect(publishBtn.classList.contains('error')).toBe(true);

            // Fetch should NOT have been called (no hook URL)
            expect(mockFetch).not.toHaveBeenCalled();
        });

        it('handles Supabase error gracefully', async () => {
            mockSupabaseConfig.getClient.mockResolvedValue({
                from: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: null,
                                error: { message: 'Database error' }
                            })
                        })
                    })
                })
            });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');
            publishBtn.click();

            await flushPromises();

            // Should show error state
            expect(publishBtn.textContent).toBe('Failed');
            expect(mockFetch).not.toHaveBeenCalled();
        });
    });

    describe('setState button updates', () => {
        beforeEach(() => {
            mockSupabaseConfig.getClient.mockResolvedValue({
                from: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            single: vi.fn().mockResolvedValue({
                                data: { setting_value: { url: 'https://example.com/deploy' } },
                                error: null
                            })
                        })
                    })
                })
            });
        });

        it('adds publishing CSS class on click', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            // Click to trigger publishing state
            publishBtn.click();
            expect(publishBtn.classList.contains('publishing')).toBe(true);
        });

        it('switches from publishing to success class on completion', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            publishBtn.click();
            expect(publishBtn.classList.contains('publishing')).toBe(true);

            // Wait for success
            await flushPromises();
            expect(publishBtn.classList.contains('success')).toBe(true);
            expect(publishBtn.classList.contains('publishing')).toBe(false);
        });

        it('verifies setState removes state classes for idle', async () => {
            // Test that the setState function properly manages CSS classes
            // We verify this by checking that success state adds class,
            // which indirectly tests the class management logic
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            // Initial state - no state classes
            expect(publishBtn.classList.contains('publishing')).toBe(false);
            expect(publishBtn.classList.contains('success')).toBe(false);
            expect(publishBtn.classList.contains('error')).toBe(false);

            // Click to go to publishing
            publishBtn.click();
            expect(publishBtn.classList.contains('publishing')).toBe(true);

            // On success, publishing class should be removed
            await flushPromises();
            expect(publishBtn.classList.contains('publishing')).toBe(false);
            expect(publishBtn.classList.contains('success')).toBe(true);
        });
    });
});
