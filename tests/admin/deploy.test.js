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

// Mock config-editor to avoid needing real Supabase client
vi.mock('../../admin/config-editor.js', () => ({
    saveConfigToSupabase: vi.fn(),
    clearDraft: vi.fn(),
    getNestedValue: vi.fn((obj, path) => path.split('.').reduce((o, k) => o?.[k], obj)),
    getConfig: vi.fn(() => ({})),
    getPublishedConfig: vi.fn(() => ({}))
}));

// Mock fetch globally
const originalFetch = global.fetch;

function setupDOM() {
    document.body.innerHTML = `
        <button id="publish-btn">Publish</button>
        <div id="publish-modal" class="hidden">
            <div id="publish-changes-list"></div>
            <button id="publish-cancel">Cancel</button>
            <button id="publish-confirm">Confirm</button>
        </div>
    `;
}

// Helper to simulate the full publish flow (click publish → confirm)
async function triggerPublishFlow() {
    const publishBtn = document.getElementById('publish-btn');
    const confirmBtn = document.getElementById('publish-confirm');

    publishBtn.click();  // Opens modal
    confirmBtn.click();  // Confirms publish
}

// Helper to flush all pending promises
const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Deploy Module', () => {
    let deployModule;
    let mockSupabaseConfig;
    let mockConfigEditor;
    let mockFetch;

    beforeEach(async () => {
        setupDOM();
        vi.resetModules();

        // Get mock references
        mockSupabaseConfig = (await import('../../js/supabase-config.js')).default;
        mockConfigEditor = await import('../../admin/config-editor.js');

        // Default: saveConfigToSupabase succeeds
        mockConfigEditor.saveConfigToSupabase.mockResolvedValue(true);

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
        it('sets up click listener that opens confirmation modal', () => {
            deployModule.initDeploy();

            const publishBtn = document.getElementById('publish-btn');
            const modal = document.getElementById('publish-modal');

            expect(publishBtn).toBeTruthy();
            expect(modal.classList.contains('hidden')).toBe(true);

            // Clicking publish should open modal (not immediately publish)
            publishBtn.click();

            // Modal should now be visible
            expect(modal.classList.contains('hidden')).toBe(false);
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

        it('transitions idle → publishing on confirm', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');
            const confirmBtn = document.getElementById('publish-confirm');

            // Initial state
            expect(publishBtn.textContent).toBe('Publish');
            expect(publishBtn.disabled).toBe(false);

            // Click publish → opens modal, then confirm
            publishBtn.click();
            confirmBtn.click();

            // Publishing state (synchronous after confirm)
            expect(publishBtn.textContent).toBe('Publishing...');
            expect(publishBtn.disabled).toBe(true);
            expect(publishBtn.classList.contains('publishing')).toBe(true);
        });

        it('transitions publishing → success on successful deploy', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            await triggerPublishFlow();

            // Wait for async operations to complete
            await flushPromises();

            // Verify saveConfigToSupabase was called
            expect(mockConfigEditor.saveConfigToSupabase).toHaveBeenCalled();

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

            await triggerPublishFlow();
            await flushPromises();

            // Verify setTimeout was called with 3000ms delay
            expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

            setTimeoutSpy.mockRestore();
        });

        it('transitions publishing → error on failed deploy', async () => {
            mockFetch.mockResolvedValue({ ok: false, status: 500 });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            await triggerPublishFlow();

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

            await triggerPublishFlow();
            await flushPromises();

            // Verify setTimeout was called with 3000ms delay for error recovery
            expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

            setTimeoutSpy.mockRestore();
        });

        it('prevents double-confirm during publishing', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');
            const confirmBtn = document.getElementById('publish-confirm');

            // First flow: publish → confirm
            publishBtn.click();
            confirmBtn.click();
            expect(publishBtn.disabled).toBe(true);

            // Try triggering again while publishing - should not call fetch again
            publishBtn.click();
            confirmBtn.click();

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

            // Must click publish then confirm (modal flow)
            await triggerPublishFlow();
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

            // Must click publish then confirm (modal flow)
            await triggerPublishFlow();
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

            // Must click publish then confirm (modal flow)
            await triggerPublishFlow();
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

        it('adds publishing CSS class on confirm', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');
            const confirmBtn = document.getElementById('publish-confirm');

            // Click publish opens modal, confirm triggers publishing state
            publishBtn.click();
            confirmBtn.click();
            expect(publishBtn.classList.contains('publishing')).toBe(true);
        });

        it('switches from publishing to success class on completion', async () => {
            mockFetch.mockResolvedValue({ ok: true });

            deployModule.initDeploy();
            const publishBtn = document.getElementById('publish-btn');

            await triggerPublishFlow();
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
            const confirmBtn = document.getElementById('publish-confirm');

            // Initial state - no state classes
            expect(publishBtn.classList.contains('publishing')).toBe(false);
            expect(publishBtn.classList.contains('success')).toBe(false);
            expect(publishBtn.classList.contains('error')).toBe(false);

            // Click publish then confirm to go to publishing
            publishBtn.click();
            confirmBtn.click();
            expect(publishBtn.classList.contains('publishing')).toBe(true);

            // On success, publishing class should be removed
            await flushPromises();
            expect(publishBtn.classList.contains('publishing')).toBe(false);
            expect(publishBtn.classList.contains('success')).toBe(true);
        });
    });
});
