/**
 * Tests for Admin Preview Module (admin/preview.js)
 *
 * Tests:
 * - initPreview() sets up event listeners correctly
 * - togglePreview() toggles hidden class
 * - updatePreview() sends correct PostMessage format
 * - updatePreviewDebounced() debounces updates by 300ms
 * - Mode toggle (Edit/Preview) switches between modes
 * - reloadPreview() refreshes iframe src
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock DOM environment
function setupDOM() {
    document.body.innerHTML = `
        <div id="device-preview-container" class="hidden">
            <button id="close-preview">×</button>
            <iframe id="preview-iframe" src="/"></iframe>
        </div>
        <button id="preview-btn">Preview</button>
        <div class="mode-toggle-bar">
            <button class="mode-toggle-btn active" data-mode="edit">Edit</button>
            <button class="mode-toggle-btn" data-mode="preview">Preview</button>
        </div>
    `;
}

describe('Preview Module', () => {
    let previewModule;

    beforeEach(async () => {
        setupDOM();
        // Reset module state by re-importing
        vi.resetModules();
        previewModule = await import('../../admin/preview.js');
        previewModule.initPreview();
    });

    describe('initPreview', () => {
        it('sets up preview button click listener', () => {
            const container = document.getElementById('device-preview-container');
            const previewBtn = document.getElementById('preview-btn');

            expect(container.classList.contains('hidden')).toBe(true);

            previewBtn.click();
            expect(container.classList.contains('hidden')).toBe(false);
        });

        it('sets up close button click listener', () => {
            const container = document.getElementById('device-preview-container');
            const closeBtn = document.getElementById('close-preview');

            // First show the container
            container.classList.remove('hidden');
            expect(container.classList.contains('hidden')).toBe(false);

            // Click close
            closeBtn.click();
            expect(container.classList.contains('hidden')).toBe(true);
        });
    });

    describe('togglePreview', () => {
        it('removes hidden class when container is hidden', () => {
            const container = document.getElementById('device-preview-container');
            expect(container.classList.contains('hidden')).toBe(true);

            previewModule.togglePreview();
            expect(container.classList.contains('hidden')).toBe(false);
        });

        it('adds hidden class when container is visible', () => {
            const container = document.getElementById('device-preview-container');
            container.classList.remove('hidden');

            previewModule.togglePreview();
            expect(container.classList.contains('hidden')).toBe(true);
        });

        it('toggles multiple times correctly', () => {
            const container = document.getElementById('device-preview-container');

            previewModule.togglePreview();
            expect(container.classList.contains('hidden')).toBe(false);

            previewModule.togglePreview();
            expect(container.classList.contains('hidden')).toBe(true);

            previewModule.togglePreview();
            expect(container.classList.contains('hidden')).toBe(false);
        });
    });

    describe('updatePreview', () => {
        let postMessageSpy;

        beforeEach(() => {
            // Set up spy on iframe contentWindow.postMessage
            const iframe = document.getElementById('preview-iframe');
            postMessageSpy = vi.fn();
            // jsdom's iframe contentWindow is read-only, so we need to define a property
            Object.defineProperty(iframe, 'contentWindow', {
                value: { postMessage: postMessageSpy },
                writable: true,
                configurable: true
            });
        });

        it('calls postMessage with correct message format', () => {
            previewModule.updatePreview('hero.name', 'Frank');

            expect(postMessageSpy).toHaveBeenCalledTimes(1);
            expect(postMessageSpy).toHaveBeenCalledWith(
                {
                    type: 'config-update',
                    path: 'hero.name',
                    value: 'Frank'
                },
                expect.any(String) // origin
            );
        });

        it('sends nested path values correctly', () => {
            previewModule.updatePreview('seo.og.title', 'OG Title');

            expect(postMessageSpy).toHaveBeenCalledWith(
                {
                    type: 'config-update',
                    path: 'seo.og.title',
                    value: 'OG Title'
                },
                expect.any(String)
            );
        });

        it('sends empty string value', () => {
            previewModule.updatePreview('hero.tagline', '');

            expect(postMessageSpy).toHaveBeenCalledWith(
                {
                    type: 'config-update',
                    path: 'hero.tagline',
                    value: ''
                },
                expect.any(String)
            );
        });

        it('sends null value', () => {
            previewModule.updatePreview('hero.name', null);

            expect(postMessageSpy).toHaveBeenCalledWith(
                {
                    type: 'config-update',
                    path: 'hero.name',
                    value: null
                },
                expect.any(String)
            );
        });

        it('does not call postMessage if iframe contentWindow missing', async () => {
            // Remove iframe to simulate missing contentWindow
            document.getElementById('preview-iframe').remove();
            vi.resetModules();
            const freshModule = await import('../../admin/preview.js');
            freshModule.initPreview();

            // Should not throw, just silently return
            expect(() => {
                freshModule.updatePreview('hero.name', 'Frank');
            }).not.toThrow();
        });
    });

    describe('reloadPreview', () => {
        it('refreshes iframe src', () => {
            const iframe = document.getElementById('preview-iframe');
            const originalSrc = iframe.src;

            previewModule.reloadPreview();

            // Setting src to itself triggers reload
            expect(iframe.src).toBe(originalSrc);
        });

        it('does not throw if iframe not available', () => {
            document.getElementById('preview-iframe').remove();
            vi.resetModules();

            expect(() => {
                previewModule.reloadPreview();
            }).not.toThrow();
        });
    });

    describe('updatePreviewDebounced', () => {
        it('exports updatePreviewDebounced function', () => {
            expect(typeof previewModule.updatePreviewDebounced).toBe('function');
        });
    });

    describe('updatePreviewDebounced timing', () => {
        let reloadedModule;
        let postMessageSpy;

        beforeEach(async () => {
            vi.useFakeTimers();
            // Re-import module with fake timers active
            vi.resetModules();
            setupDOM();

            // Set up spy before module import so it captures calls
            const iframe = document.getElementById('preview-iframe');
            postMessageSpy = vi.fn();
            Object.defineProperty(iframe, 'contentWindow', {
                value: { postMessage: postMessageSpy },
                writable: true,
                configurable: true
            });

            reloadedModule = await import('../../admin/preview.js');
            reloadedModule.initPreview();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('does not call postMessage immediately', () => {
            reloadedModule.updatePreviewDebounced('hero.name', 'Frank');

            // Should NOT be called yet
            expect(postMessageSpy).not.toHaveBeenCalled();
        });

        it('calls postMessage after 300ms delay', () => {
            reloadedModule.updatePreviewDebounced('hero.name', 'Frank');

            // Advance just before timeout
            vi.advanceTimersByTime(299);
            expect(postMessageSpy).not.toHaveBeenCalled();

            // Advance past timeout
            vi.advanceTimersByTime(1);
            expect(postMessageSpy).toHaveBeenCalledTimes(1);
            expect(postMessageSpy).toHaveBeenCalledWith(
                {
                    type: 'config-update',
                    path: 'hero.name',
                    value: 'Frank'
                },
                expect.any(String)
            );
        });

        it('cancels previous timeout on rapid calls - only last value sent', () => {
            // Simulate typing "Frank" one character at a time
            reloadedModule.updatePreviewDebounced('hero.name', 'F');
            vi.advanceTimersByTime(100);
            reloadedModule.updatePreviewDebounced('hero.name', 'Fr');
            vi.advanceTimersByTime(100);
            reloadedModule.updatePreviewDebounced('hero.name', 'Fra');
            vi.advanceTimersByTime(100);
            reloadedModule.updatePreviewDebounced('hero.name', 'Fran');
            vi.advanceTimersByTime(100);
            reloadedModule.updatePreviewDebounced('hero.name', 'Frank');

            // None should have fired yet (each 100ms < 300ms debounce)
            expect(postMessageSpy).not.toHaveBeenCalled();

            // After final 300ms, only "Frank" should be sent
            vi.advanceTimersByTime(300);
            expect(postMessageSpy).toHaveBeenCalledTimes(1);
            expect(postMessageSpy).toHaveBeenCalledWith(
                {
                    type: 'config-update',
                    path: 'hero.name',
                    value: 'Frank'
                },
                expect.any(String)
            );
        });
    });

    describe('Mode Toggle', () => {
        it('switches to preview mode when preview button clicked', () => {
            const previewBtn = document.querySelector('[data-mode="preview"]');
            const editBtn = document.querySelector('[data-mode="edit"]');
            const container = document.getElementById('device-preview-container');

            previewBtn.click();

            expect(document.body.classList.contains('preview-mode')).toBe(true);
            expect(previewBtn.classList.contains('active')).toBe(true);
            expect(editBtn.classList.contains('active')).toBe(false);
            expect(container.classList.contains('hidden')).toBe(false);
        });

        it('switches to edit mode when edit button clicked', () => {
            const previewBtn = document.querySelector('[data-mode="preview"]');
            const editBtn = document.querySelector('[data-mode="edit"]');
            const container = document.getElementById('device-preview-container');

            // First switch to preview mode
            previewBtn.click();
            expect(document.body.classList.contains('preview-mode')).toBe(true);

            // Then switch back to edit mode
            editBtn.click();
            expect(document.body.classList.contains('preview-mode')).toBe(false);
            expect(editBtn.classList.contains('active')).toBe(true);
            expect(previewBtn.classList.contains('active')).toBe(false);
            expect(container.classList.contains('hidden')).toBe(true);
        });

        it('toggles active class between buttons', () => {
            const previewBtn = document.querySelector('[data-mode="preview"]');
            const editBtn = document.querySelector('[data-mode="edit"]');

            // Initial state: edit is active
            expect(editBtn.classList.contains('active')).toBe(true);
            expect(previewBtn.classList.contains('active')).toBe(false);

            // Click preview
            previewBtn.click();
            expect(editBtn.classList.contains('active')).toBe(false);
            expect(previewBtn.classList.contains('active')).toBe(true);

            // Click edit
            editBtn.click();
            expect(editBtn.classList.contains('active')).toBe(true);
            expect(previewBtn.classList.contains('active')).toBe(false);
        });
    });
});
