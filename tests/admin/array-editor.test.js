/**
 * Tests for Admin Array Editor Module (admin/array-editor.js)
 *
 * Tests pure utility functions, config structure, and DOM operations.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { capitalizeFirst, ARRAY_CONFIG, initArrayEditor } from '../../admin/array-editor.js';

// Mock preview.js
vi.mock('../../admin/preview.js', () => ({
    reloadPreview: vi.fn()
}));

// Mock config-editor.js
vi.mock('../../admin/config-editor.js', () => ({
    getNestedValue: (obj, path) => {
        return path.split('.').reduce((o, k) => o?.[k], obj);
    }
}));

describe('Array Editor Utils', () => {
    describe('capitalizeFirst', () => {
        it('capitalizes first letter of lowercase string', () => {
            expect(capitalizeFirst('hello')).toBe('Hello');
        });

        it('keeps first letter capitalized if already uppercase', () => {
            expect(capitalizeFirst('Hello')).toBe('Hello');
        });

        it('handles single character', () => {
            expect(capitalizeFirst('a')).toBe('A');
        });

        it('handles empty string', () => {
            expect(capitalizeFirst('')).toBe('');
        });

        it('handles string with spaces', () => {
            expect(capitalizeFirst('hello world')).toBe('Hello world');
        });

        it('capitalizes field names correctly', () => {
            // These are the actual field names used in the admin
            expect(capitalizeFirst('dates')).toBe('Dates');
            expect(capitalizeFirst('title')).toBe('Title');
            expect(capitalizeFirst('company')).toBe('Company');
            expect(capitalizeFirst('institution')).toBe('Institution');
        });
    });

    describe('ARRAY_CONFIG', () => {
        it('has jobs config with correct path', () => {
            expect(ARRAY_CONFIG.jobs).toBeDefined();
            expect(ARRAY_CONFIG.jobs.path).toBe('about.workExperience.jobs');
        });

        it('jobs config has required fields', () => {
            expect(ARRAY_CONFIG.jobs.fields).toContain('dates');
            expect(ARRAY_CONFIG.jobs.fields).toContain('title');
            expect(ARRAY_CONFIG.jobs.fields).toContain('company');
            expect(ARRAY_CONFIG.jobs.fields).toContain('location');
            expect(ARRAY_CONFIG.jobs.displayField).toBe('title');
        });

        it('has education config with correct path', () => {
            expect(ARRAY_CONFIG.education).toBeDefined();
            expect(ARRAY_CONFIG.education.path).toBe('about.education.items');
        });

        it('education config has location field', () => {
            expect(ARRAY_CONFIG.education.fields).toContain('institution');
            expect(ARRAY_CONFIG.education.fields).toContain('location');
        });

        it('has skills config as simple string array', () => {
            expect(ARRAY_CONFIG.skills).toBeDefined();
            expect(ARRAY_CONFIG.skills.isSimple).toBe(true);
            expect(ARRAY_CONFIG.skills.path).toBe('about.skills.items');
        });

        it('has languages config as simple string array', () => {
            expect(ARRAY_CONFIG.languages).toBeDefined();
            expect(ARRAY_CONFIG.languages.isSimple).toBe(true);
        });

        it('has social config with icon field', () => {
            expect(ARRAY_CONFIG.social).toBeDefined();
            expect(ARRAY_CONFIG.social.fields).toContain('icon');
            expect(ARRAY_CONFIG.social.path).toBe('social.links');
        });

        it('has nav config with label field only (href auto-generated)', () => {
            expect(ARRAY_CONFIG.nav).toBeDefined();
            expect(ARRAY_CONFIG.nav.fields).toContain('label');
            // href is auto-generated from label, not user-editable
            expect(ARRAY_CONFIG.nav.fields).not.toContain('href');
            expect(ARRAY_CONFIG.nav.draggable).toBe(true);
        });

        it('has privateLinks config with draggable', () => {
            expect(ARRAY_CONFIG.privateLinks).toBeDefined();
            expect(ARRAY_CONFIG.privateLinks.path).toBe('privateLinks.links');
            expect(ARRAY_CONFIG.privateLinks.draggable).toBe(true);
        });

        it('all configs have listId', () => {
            Object.values(ARRAY_CONFIG).forEach(cfg => {
                expect(cfg.listId).toBeDefined();
            });
        });

        it('non-simple configs have displayField', () => {
            Object.entries(ARRAY_CONFIG).forEach(([key, cfg]) => {
                if (!cfg.isSimple) {
                    expect(cfg.displayField).toBeDefined();
                }
            });
        });
    });
});

describe('Array Editor DOM Operations', () => {
    let mockConfig;
    let mockSaveFn;

    beforeEach(() => {
        // Set up mock config
        mockConfig = {
            about: {
                skills: {
                    items: ['JavaScript', 'Python', 'CSS']
                },
                workExperience: {
                    jobs: [
                        { title: 'Developer', company: 'Acme Inc', dates: '2020-2023' }
                    ]
                }
            },
            nav: {
                links: [
                    { label: 'Home', href: '#home' },
                    { label: 'About', href: '#about' }
                ]
            },
            privateLinks: {
                links: [
                    { label: 'Admin', url: '/admin' }
                ]
            }
        };

        mockSaveFn = vi.fn();

        // Set up minimal DOM
        document.body.innerHTML = `
            <div id="skills-list" class="array-list simple-list"></div>
            <div id="jobs-list" class="array-list"></div>
            <div id="nav-list" class="array-list"></div>
            <div id="private-links-list" class="array-list"></div>
            <span id="skills-count"></span>
            <span id="jobs-count"></span>
            <button class="add-btn" data-array="skills">+ Add Skill</button>
            <button class="add-btn" data-array="jobs">+ Add Job</button>
            <button class="add-btn" data-array="nav">+ Add Nav Link</button>
            <div id="delete-modal" class="hidden">
                <button id="delete-modal-cancel">Cancel</button>
                <button id="delete-modal-confirm">Delete</button>
            </div>
        `;
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.clearAllMocks();
    });

    // Mock scrollIntoView which isn't available in jsdom
    beforeEach(() => {
        Element.prototype.scrollIntoView = vi.fn();
    });

    describe('initArrayEditor', () => {
        it('renders simple array items with correct count', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const skillsList = document.getElementById('skills-list');
            const skillsCount = document.getElementById('skills-count');

            expect(skillsList.querySelectorAll('.array-item').length).toBe(3);
            expect(skillsCount.textContent).toBe('3');
        });

        it('renders object array items with titles', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const jobItem = jobsList.querySelector('.array-item');

            expect(jobItem).toBeTruthy();
            expect(jobItem.querySelector('.array-item-title').textContent).toBe('Developer');
        });

        it('renders nav items with drag handles', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const navList = document.getElementById('nav-list');
            const navItem = navList.querySelector('.array-item');

            expect(navItem.classList.contains('draggable')).toBe(true);
            expect(navItem.querySelector('.drag-handle')).toBeTruthy();
        });

        it('does not render drag handles for non-draggable arrays', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const jobItem = jobsList.querySelector('.array-item');

            expect(jobItem.classList.contains('draggable')).toBe(false);
            expect(jobItem.querySelector('.drag-handle')).toBeFalsy();
        });
    });

    describe('Add Item', () => {
        it('adds new item to simple array when add button clicked', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const addBtn = document.querySelector('.add-btn[data-array="skills"]');
            // Use dispatchEvent with bubbles for event delegation
            addBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));

            expect(mockConfig.about.skills.items.length).toBe(4);
            expect(mockConfig.about.skills.items[3]).toBe('');
            expect(mockSaveFn).toHaveBeenCalled();
        });

        it('adds new object item with empty fields', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const addBtn = document.querySelector('.add-btn[data-array="jobs"]');
            addBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));

            expect(mockConfig.about.workExperience.jobs.length).toBe(2);
            const newJob = mockConfig.about.workExperience.jobs[1];
            expect(newJob.title).toBe('');
            expect(newJob.company).toBe('');
            expect(newJob.dates).toBe('');
        });
    });

    describe('Edit Item', () => {
        it('updates simple array value on input change', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const skillsList = document.getElementById('skills-list');
            const input = skillsList.querySelector('.array-item input');

            input.value = 'TypeScript';
            input.dispatchEvent(new Event('input', { bubbles: true }));

            expect(mockConfig.about.skills.items[0]).toBe('TypeScript');
            expect(mockSaveFn).toHaveBeenCalled();
        });

        it('updates object field on input change', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            // First expand the item
            const header = jobsList.querySelector('.array-item-header');
            header.click();

            // Find the title input and change it
            const titleInput = jobsList.querySelector('[data-field="title"]');
            if (titleInput) {
                titleInput.value = 'Senior Developer';
                titleInput.dispatchEvent(new Event('input', { bubbles: true }));

                expect(mockConfig.about.workExperience.jobs[0].title).toBe('Senior Developer');
            }
        });
    });

    describe('Toggle Expand/Collapse', () => {
        it('expands item fields when header clicked', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const item = jobsList.querySelector('.array-item');
            const header = item.querySelector('.array-item-header');
            const fields = item.querySelector('.array-item-fields');

            expect(fields.classList.contains('hidden')).toBe(true);

            header.click();

            expect(item.classList.contains('editing')).toBe(true);
            expect(fields.classList.contains('hidden')).toBe(false);
        });

        it('collapses other items when one is expanded (single-focus)', () => {
            // Add second job
            mockConfig.about.workExperience.jobs.push({ title: 'Manager', company: 'Corp', dates: '2023+' });

            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const items = jobsList.querySelectorAll('.array-item');
            const headers = jobsList.querySelectorAll('.array-item-header');

            // Expand first item
            headers[0].click();
            expect(items[0].classList.contains('editing')).toBe(true);

            // Expand second item - first should collapse
            headers[1].click();
            expect(items[0].classList.contains('editing')).toBe(false);
            expect(items[1].classList.contains('editing')).toBe(true);
        });
    });

    describe('Delete Item', () => {
        it('shows delete confirmation modal when delete button clicked', async () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const deleteBtn = jobsList.querySelector('.array-item-btn.delete');
            const modal = document.getElementById('delete-modal');

            expect(modal.classList.contains('hidden')).toBe(true);

            deleteBtn.click();

            // Modal should be shown
            expect(modal.classList.contains('hidden')).toBe(false);
        });

        it('removes item when delete confirmed', async () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const deleteBtn = jobsList.querySelector('.array-item-btn.delete');
            const confirmBtn = document.getElementById('delete-modal-confirm');

            deleteBtn.click();

            // Wait for modal to show, then confirm
            await new Promise(resolve => setTimeout(resolve, 0));
            confirmBtn.click();

            // Wait for delete to process
            await new Promise(resolve => setTimeout(resolve, 0));

            expect(mockConfig.about.workExperience.jobs.length).toBe(0);
            expect(mockSaveFn).toHaveBeenCalled();
        });

        it('keeps item when delete cancelled', async () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const jobsList = document.getElementById('jobs-list');
            const deleteBtn = jobsList.querySelector('.array-item-btn.delete');
            const cancelBtn = document.getElementById('delete-modal-cancel');

            deleteBtn.click();

            // Wait for modal to show, then cancel
            await new Promise(resolve => setTimeout(resolve, 0));
            cancelBtn.click();

            expect(mockConfig.about.workExperience.jobs.length).toBe(1);
        });
    });

    describe('Drag and Drop', () => {
        it('sets draggable attribute on nav items', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const navList = document.getElementById('nav-list');
            const item = navList.querySelector('.array-item');

            expect(item.getAttribute('draggable')).toBe('true');
        });

        it('reorders items on successful drop', () => {
            initArrayEditor(mockConfig, mockSaveFn);

            const navList = document.getElementById('nav-list');
            const items = navList.querySelectorAll('.array-item');

            // Simulate drag start on first item
            const dragStartEvent = new Event('dragstart', { bubbles: true });
            dragStartEvent.dataTransfer = { setData: vi.fn(), effectAllowed: '' };
            items[0].dispatchEvent(dragStartEvent);

            // Simulate drag over second item
            const dragOverEvent = new Event('dragover', { bubbles: true });
            dragOverEvent.preventDefault = vi.fn();
            dragOverEvent.dataTransfer = { dropEffect: '' };
            dragOverEvent.clientY = 100;
            items[1].dispatchEvent(dragOverEvent);

            // Simulate drop
            const dropEvent = new Event('drop', { bubbles: true });
            dropEvent.preventDefault = vi.fn();
            dropEvent.dataTransfer = {};
            dropEvent.clientY = 100;
            items[1].dispatchEvent(dropEvent);

            // Check order changed - Home should now be after About
            expect(mockConfig.nav.links[0].label).toBe('About');
            expect(mockConfig.nav.links[1].label).toBe('Home');
            expect(mockSaveFn).toHaveBeenCalled();
        });
    });
});
