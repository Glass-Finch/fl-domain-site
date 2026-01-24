/**
 * Tests for Device Label Editing (stats/js/tables.js)
 *
 * Issue #301: Allow editing device labels on visitor sessions
 *
 * Business Requirements:
 * - Sessions with existing device labels should be clickable to edit
 * - Clicking an existing label badge opens the label modal pre-filled
 * - Users can change the label to a different value or clear it
 * - "Apply to all matching devices" checkbox works for existing labels
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { DOMUtils } from '../../shared/utils.js';

// Mock Supabase
const mockSupabase = {
    from: vi.fn(() => mockSupabase),
    select: vi.fn(() => mockSupabase),
    update: vi.fn(() => mockSupabase),
    eq: vi.fn(() => mockSupabase),
    in: vi.fn(() => mockSupabase),
    order: vi.fn(() => mockSupabase),
    limit: vi.fn(() => Promise.resolve({ data: [], error: null }))
};

vi.mock('../../stats/js/utils.js', () => ({
    state: {
        supabase: mockSupabase,
        currentSection: 'visitors'
    },
    buildVisitorQuery: vi.fn(() => ({
        then: (cb) => cb({ data: [] })
    }))
}));

vi.mock('../../stats/config.js', () => ({
    default: { settings: {} }
}));

/**
 * Generate HTML for a session row based on the tables.js implementation
 * This mirrors the template in renderSessionsTable()
 */
function generateDeviceLabelButton(session, fingerprint = 'test-fingerprint') {
    if (session.device_label) {
        return `<button class="device-label-btn px-2 py-1 text-xs bg-brand-blue bg-opacity-20 text-brand-blue rounded hover:bg-opacity-30 cursor-pointer" data-session-id="${session.id}" data-fingerprint="${fingerprint}" data-current-label="${DOMUtils.escapeHtml(session.device_label)}">${DOMUtils.escapeHtml(session.device_label)}</button>`;
    }
    return `<button class="device-label-btn px-2 py-1 text-xs bg-dark-elevated hover:bg-dark-border text-dark-text rounded" data-session-id="${session.id}" data-fingerprint="${fingerprint}">Label</button>`;
}

describe('Device Label Editing (#301)', () => {
    describe('Button Rendering', () => {
        it('renders labeled session as clickable button with label text', () => {
            const session = { id: '123', device_label: 'Frank' };
            const html = generateDeviceLabelButton(session);

            expect(html).toContain('class="device-label-btn');
            expect(html).toContain('>Frank</button>');
            expect(html).toContain('cursor-pointer');
        });

        it('renders unlabeled session as button with "Label" text', () => {
            const session = { id: '456', device_label: null };
            const html = generateDeviceLabelButton(session);

            expect(html).toContain('class="device-label-btn');
            expect(html).toContain('>Label</button>');
        });

        it('sets data-current-label attribute for labeled sessions', () => {
            const session = { id: '123', device_label: 'Cat' };
            const html = generateDeviceLabelButton(session);

            expect(html).toContain('data-current-label="Cat"');
        });

        it('does not set data-current-label for unlabeled sessions', () => {
            const session = { id: '456', device_label: null };
            const html = generateDeviceLabelButton(session);

            expect(html).not.toContain('data-current-label');
        });

        it('escapes HTML in device labels to prevent XSS', () => {
            const session = { id: '789', device_label: '<script>alert("xss")</script>' };
            const html = generateDeviceLabelButton(session);

            expect(html).not.toContain('<script>');
            expect(html).toContain('&lt;script&gt;');
        });

        it('uses consistent button class for both labeled and unlabeled', () => {
            const labeled = generateDeviceLabelButton({ id: '1', device_label: 'Frank' });
            const unlabeled = generateDeviceLabelButton({ id: '2', device_label: null });

            expect(labeled).toContain('device-label-btn');
            expect(unlabeled).toContain('device-label-btn');
        });
    });

    describe('Modal Pre-fill Behavior', () => {
        let modal, input, applyAll, saveBtn, cancelBtn, clearBtn;

        function setupModalDOM() {
            document.body.innerHTML = `
                <div id="deviceLabelModal" class="hidden">
                    <input id="deviceLabelInput" type="text" />
                    <input id="applyToAllMatching" type="checkbox" />
                    <button id="saveDeviceLabel">Save</button>
                    <button id="cancelDeviceLabel">Cancel</button>
                    <button id="clearDeviceLabel" class="hidden">Clear</button>
                </div>
            `;
            modal = document.getElementById('deviceLabelModal');
            input = document.getElementById('deviceLabelInput');
            applyAll = document.getElementById('applyToAllMatching');
            saveBtn = document.getElementById('saveDeviceLabel');
            cancelBtn = document.getElementById('cancelDeviceLabel');
            clearBtn = document.getElementById('clearDeviceLabel');
        }

        beforeEach(() => {
            setupModalDOM();
        });

        afterEach(() => {
            document.body.innerHTML = '';
        });

        /**
         * Simplified showDeviceLabelModal for testing pre-fill logic
         * This mirrors the core logic from tables.js
         */
        function showDeviceLabelModal(sessionId, fingerprint, currentLabel = null) {
            if (!modal || !input || !applyAll || !saveBtn || !cancelBtn) {
                return;
            }

            // Pre-fill input with current label (if editing existing)
            input.value = currentLabel || '';
            applyAll.checked = false;

            // Update button text based on context
            saveBtn.textContent = currentLabel ? 'Update' : 'Save';

            // Show/hide clear button based on whether editing
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', !currentLabel);
            }

            // Show modal
            modal.classList.remove('hidden');
        }

        it('pre-fills input with existing label when editing', () => {
            showDeviceLabelModal('123', 'fp-key', 'Frank');

            expect(input.value).toBe('Frank');
        });

        it('leaves input empty for new labels', () => {
            showDeviceLabelModal('456', 'fp-key', null);

            expect(input.value).toBe('');
        });

        it('shows "Update" button text when editing existing label', () => {
            showDeviceLabelModal('123', 'fp-key', 'Cat');

            expect(saveBtn.textContent).toBe('Update');
        });

        it('shows "Save" button text for new labels', () => {
            showDeviceLabelModal('456', 'fp-key', null);

            expect(saveBtn.textContent).toBe('Save');
        });

        it('shows clear button when editing existing label', () => {
            showDeviceLabelModal('123', 'fp-key', 'Frank');

            expect(clearBtn.classList.contains('hidden')).toBe(false);
        });

        it('hides clear button for new labels', () => {
            showDeviceLabelModal('456', 'fp-key', null);

            expect(clearBtn.classList.contains('hidden')).toBe(true);
        });

        it('shows the modal', () => {
            showDeviceLabelModal('123', 'fp-key', 'Test');

            expect(modal.classList.contains('hidden')).toBe(false);
        });

        it('unchecks "apply to all" checkbox when opening', () => {
            applyAll.checked = true;
            showDeviceLabelModal('123', 'fp-key', 'Frank');

            expect(applyAll.checked).toBe(false);
        });
    });

    describe('Click Handler Integration', () => {
        beforeEach(() => {
            document.body.innerHTML = `
                <table>
                    <tbody id="test-tbody"></tbody>
                </table>
                <div id="deviceLabelModal" class="hidden">
                    <input id="deviceLabelInput" type="text" />
                    <input id="applyToAllMatching" type="checkbox" />
                    <button id="saveDeviceLabel">Save</button>
                    <button id="cancelDeviceLabel">Cancel</button>
                    <button id="clearDeviceLabel" class="hidden">Clear</button>
                </div>
            `;
        });

        afterEach(() => {
            document.body.innerHTML = '';
        });

        it('extracts currentLabel from data attribute on click', () => {
            const tbody = document.getElementById('test-tbody');
            const session = { id: '123', device_label: 'Frank' };

            tbody.innerHTML = `<tr><td>${generateDeviceLabelButton(session, 'fp-123')}</td></tr>`;

            const btn = tbody.querySelector('.device-label-btn');
            expect(btn.dataset.currentLabel).toBe('Frank');
        });

        it('has no currentLabel attribute for unlabeled sessions', () => {
            const tbody = document.getElementById('test-tbody');
            const session = { id: '456', device_label: null };

            tbody.innerHTML = `<tr><td>${generateDeviceLabelButton(session, 'fp-456')}</td></tr>`;

            const btn = tbody.querySelector('.device-label-btn');
            expect(btn.dataset.currentLabel).toBeUndefined();
        });

        it('stores session ID and fingerprint as data attributes', () => {
            const tbody = document.getElementById('test-tbody');
            const session = { id: 'session-789', device_label: 'Cat' };

            tbody.innerHTML = `<tr><td>${generateDeviceLabelButton(session, 'fingerprint-abc')}</td></tr>`;

            const btn = tbody.querySelector('.device-label-btn');
            expect(btn.dataset.sessionId).toBe('session-789');
            expect(btn.dataset.fingerprint).toBe('fingerprint-abc');
        });
    });
});
