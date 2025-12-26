/**
 * Admin Array Editor Module
 * Handles CRUD for array fields in portfolio_config
 * Mobile-first design for iPhone SE (375px)
 */

import { reloadPreview } from './preview.js';
import { getNestedValue } from './config-editor.js';
import { trackChange } from './deploy.js';
import { DOMUtils } from '../shared/utils.js';

let config = null;
let saveConfigFn = null;
let deleteResolve = null; // For modal promise resolution
let initialized = false; // Guard against re-initialization

// Array configurations
const ARRAY_CONFIG = {
    jobs: {
        path: 'about.workExperience.jobs',
        fields: ['dates', 'title', 'company', 'location'],
        displayField: 'title',
        listId: 'jobs-list',
        countId: 'jobs-count'
    },
    education: {
        path: 'about.education.items',
        fields: ['dates', 'title', 'institution', 'location', 'honors'],
        displayField: 'title',
        listId: 'education-list',
        countId: 'education-count'
    },
    projects: {
        path: 'about.projects.items',
        fields: ['title', 'description', 'subtext'],
        displayField: 'title',
        listId: 'projects-list',
        countId: 'projects-count'
    },
    skills: {
        path: 'about.skills.items',
        isSimple: true,
        listId: 'skills-list',
        countId: 'skills-count'
    },
    languages: {
        path: 'about.languages.items',
        isSimple: true,
        listId: 'languages-list',
        countId: 'languages-count'
    },
    social: {
        path: 'social.links',
        fields: ['name', 'url', 'icon'],
        displayField: 'name',
        listId: 'social-list'
    },
    nav: {
        path: 'nav.links',
        fields: ['label'],
        displayField: 'label',
        listId: 'nav-list',
        readOnlyNote: 'Links point to page sections automatically',
        draggable: true
    },
    privateLinks: {
        path: 'privateLinks.links',
        fields: ['label', 'url'],
        displayField: 'label',
        listId: 'private-links-list',
        draggable: true
    }
};

// Icon options for social links dropdown
const SOCIAL_ICONS = ['instagram', 'palette', 'facebook', 'threads', 'x'];

/**
 * Initialize array editor with config reference and save function
 * @param {Object} configRef - Reference to config object from config-editor
 * @param {Function} saveFn - Debounced save function from config-editor
 */
export function initArrayEditor(configRef, saveFn) {
    config = configRef;
    saveConfigFn = saveFn;
    renderAllArrays();

    // Only set up event listeners once to prevent memory leaks
    if (!initialized) {
        setupEventListeners();
        initialized = true;
    }
}

/**
 * Render all arrays on initial load
 */
function renderAllArrays() {
    for (const [key, cfg] of Object.entries(ARRAY_CONFIG)) {
        renderArray(key, cfg);
    }
}

/**
 * Render a single array
 * @param {string} key - Array key (e.g., 'jobs')
 * @param {Object} cfg - Array configuration
 * @param {number} expandIndex - Index of item to auto-expand (-1 for none)
 */
function renderArray(key, cfg, expandIndex = -1) {
    const list = document.getElementById(cfg.listId);
    if (!list) return;

    const items = getNestedValue(config, cfg.path) || [];

    // Update count badge
    if (cfg.countId) {
        const badge = document.getElementById(cfg.countId);
        if (badge) badge.textContent = items.length;
    }

    // Empty state
    if (items.length === 0) {
        list.innerHTML = '<div class="empty-state">No items yet</div>';
        return;
    }

    // Render items
    if (cfg.isSimple) {
        // String arrays: inline editable inputs
        list.innerHTML = items.map((item, i) => `
            <div class="array-item simple" data-array="${key}" data-index="${i}">
                <input type="text" class="form-input inline" value="${DOMUtils.escapeHtml(item)}">
                <button class="array-item-btn delete" title="Delete">&#x2715;</button>
            </div>
        `).join('');
    } else {
        // Object arrays: collapsible cards (tap header to expand)
        const isExpanded = (i) => i === expandIndex;
        const dragHandle = cfg.draggable ? '<span class="drag-handle" title="Drag to reorder">&#x2630;</span>' : '';
        list.innerHTML = items.map((item, i) => `
            <div class="array-item${isExpanded(i) ? ' editing' : ''}${cfg.draggable ? ' draggable' : ''}" data-array="${key}" data-index="${i}" ${cfg.draggable ? 'draggable="true"' : ''}>
                <div class="array-item-header">
                    ${dragHandle}
                    <span class="array-item-title">${DOMUtils.escapeHtml(item[cfg.displayField] || 'Untitled')}</span>
                    <button class="array-item-btn delete" title="Delete">&#x2715;</button>
                </div>
                <div class="array-item-fields${isExpanded(i) ? '' : ' hidden'}">
                    ${cfg.fields.map(field => renderField(key, field, item[field])).join('')}
                </div>
            </div>
        `).join('');

        // Focus first input if expanded
        if (expandIndex >= 0) {
            setTimeout(() => {
                const item = list.querySelector('.array-item.editing');
                item?.querySelector('input, select')?.focus();
                item?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 0);
        }
    }
}

/**
 * Render a single field - special handling for icon dropdown
 */
function renderField(arrayKey, field, value) {
    if (arrayKey === 'social' && field === 'icon') {
        return `
            <div class="form-group">
                <label>Icon</label>
                <select class="form-input" data-field="icon">
                    ${SOCIAL_ICONS.map(icon => `
                        <option value="${icon}" ${value === icon ? 'selected' : ''}>
                            ${icon}
                        </option>
                    `).join('')}
                </select>
            </div>
        `;
    }
    return `
        <div class="form-group">
            <label>${capitalizeFirst(field)}</label>
            <input type="text" class="form-input"
                   data-field="${field}"
                   value="${DOMUtils.escapeHtml(value || '')}">
        </div>
    `;
}

// Drag state
let draggedItem = null;
let draggedKey = null;
let draggedIndex = null;

/**
 * Set up event delegation for array operations
 */
function setupEventListeners() {
    document.addEventListener('click', handleArrayClick);
    document.addEventListener('input', handleArrayInput);
    document.addEventListener('change', handleArrayInput); // For select dropdowns

    // Drag and drop events
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('dragend', handleDragEnd);
    document.addEventListener('drop', handleDrop);
}

/**
 * Handle click events on array items
 */
function handleArrayClick(e) {
    // Add button
    if (e.target.closest('.add-btn[data-array]')) {
        const key = e.target.closest('.add-btn').dataset.array;
        addItem(key);
        return;
    }

    // Delete button (check first to prevent header toggle)
    if (e.target.closest('.array-item-btn.delete')) {
        const item = e.target.closest('.array-item');
        const key = item.dataset.array;
        const index = parseInt(item.dataset.index);
        showDeleteConfirmation().then(confirmed => {
            if (confirmed) {
                deleteItem(key, index);
            }
        });
        return;
    }

    // Header tap (full row) - toggle expand/collapse
    if (e.target.closest('.array-item-header')) {
        const item = e.target.closest('.array-item');
        const key = item.dataset.array;
        toggleItem(item, key);
        return;
    }
}

/**
 * Toggle item expand/collapse with single-focus behavior
 */
function toggleItem(item, key) {
    const fields = item.querySelector('.array-item-fields');
    const wasHidden = fields?.classList.contains('hidden');

    // Collapse all other items in this array (single-focus)
    const list = item.parentElement;
    list.querySelectorAll('.array-item.editing').forEach(other => {
        if (other !== item) {
            other.classList.remove('editing');
            other.querySelector('.array-item-fields')?.classList.add('hidden');
        }
    });

    // Toggle this item
    fields?.classList.toggle('hidden');
    item.classList.toggle('editing', wasHidden);

    // Focus and scroll into view
    if (wasHidden) {
        fields?.querySelector('input, select')?.focus();
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

/**
 * Handle input changes on array items
 */
function handleArrayInput(e) {
    const item = e.target.closest('.array-item');
    if (!item) return;

    const key = item.dataset.array;
    const index = parseInt(item.dataset.index);
    const cfg = ARRAY_CONFIG[key];

    const items = getNestedValue(config, cfg.path);
    if (!items) return; // Guard against undefined config path

    if (cfg.isSimple) {
        // Simple string array - input is the value
        items[index] = e.target.value;
    } else {
        // Object array - get field name
        const field = e.target.dataset.field;
        if (field && items[index]) {
            items[index][field] = e.target.value;
        }
    }

    trackChange(cfg.path);
    saveConfigFn(); // Debounced save from config-editor.js
}

/**
 * Add new item to array
 */
function addItem(key) {
    const cfg = ARRAY_CONFIG[key];
    const items = getNestedValue(config, cfg.path);

    if (cfg.isSimple) {
        items.push('');
        renderArray(key, cfg);
        // Focus the new input
        const list = document.getElementById(cfg.listId);
        list?.querySelector('.array-item:last-child input')?.focus();
    } else {
        const newItem = {};
        cfg.fields.forEach(f => newItem[f] = '');
        items.push(newItem);
        // Expand new item (last index)
        renderArray(key, cfg, items.length - 1);
    }

    trackChange(cfg.path);
    saveConfigFn();
    reloadPreview();
}

/**
 * Delete item from array
 */
function deleteItem(key, index) {
    const cfg = ARRAY_CONFIG[key];
    const items = getNestedValue(config, cfg.path);
    items.splice(index, 1);
    renderArray(key, cfg);
    trackChange(cfg.path);
    saveConfigFn();
    reloadPreview();
}

/**
 * Show delete confirmation modal
 * @returns {Promise<boolean>} - Resolves true if confirmed, false if cancelled
 */
function showDeleteConfirmation() {
    return new Promise((resolve) => {
        const modal = document.getElementById('delete-modal');
        const cancelBtn = document.getElementById('delete-modal-cancel');
        const confirmBtn = document.getElementById('delete-modal-confirm');

        if (!modal || !cancelBtn || !confirmBtn) {
            // Fallback to native confirm if modal not found
            resolve(confirm('Delete this item?'));
            return;
        }

        deleteResolve = resolve;

        // Show modal
        modal.classList.remove('hidden');

        // Set up one-time event listeners
        const handleCancel = () => {
            cleanup();
            resolve(false);
        };

        const handleConfirm = () => {
            cleanup();
            resolve(true);
        };

        const handleOverlayClick = (e) => {
            if (e.target === modal) {
                cleanup();
                resolve(false);
            }
        };

        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                cleanup();
                resolve(false);
            }
        };

        const cleanup = () => {
            modal.classList.add('hidden');
            cancelBtn.removeEventListener('click', handleCancel);
            confirmBtn.removeEventListener('click', handleConfirm);
            modal.removeEventListener('click', handleOverlayClick);
            document.removeEventListener('keydown', handleEscape);
            deleteResolve = null;
        };

        cancelBtn.addEventListener('click', handleCancel);
        confirmBtn.addEventListener('click', handleConfirm);
        modal.addEventListener('click', handleOverlayClick);
        document.addEventListener('keydown', handleEscape);

        // Focus the cancel button (safer default)
        cancelBtn.focus();
    });
}

/**
 * Handle drag start
 */
function handleDragStart(e) {
    const item = e.target.closest('.array-item.draggable');
    if (!item) return;

    draggedItem = item;
    draggedKey = item.dataset.array;
    draggedIndex = parseInt(item.dataset.index);

    item.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggedIndex);
}

/**
 * Handle drag over - show drop position
 */
function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const target = e.target.closest('.array-item.draggable');
    if (!target || target === draggedItem) return;

    // Only allow drop in same array type
    if (target.dataset.array !== draggedKey) return;

    // Show drop indicator
    const list = target.parentElement;
    const items = [...list.querySelectorAll('.array-item.draggable')];
    const targetRect = target.getBoundingClientRect();
    const midY = targetRect.top + targetRect.height / 2;

    // Remove previous indicators
    items.forEach(i => i.classList.remove('drop-above', 'drop-below'));

    // Add indicator based on cursor position
    if (e.clientY < midY) {
        target.classList.add('drop-above');
    } else {
        target.classList.add('drop-below');
    }
}

/**
 * Handle drag end - cleanup
 */
function handleDragEnd(e) {
    if (draggedItem) {
        draggedItem.classList.remove('dragging');
    }

    // Remove all drop indicators
    document.querySelectorAll('.drop-above, .drop-below').forEach(el => {
        el.classList.remove('drop-above', 'drop-below');
    });

    draggedItem = null;
    draggedKey = null;
    draggedIndex = null;
}

/**
 * Handle drop - reorder items
 */
function handleDrop(e) {
    e.preventDefault();

    const target = e.target.closest('.array-item.draggable');
    if (!target || target === draggedItem) {
        handleDragEnd(e);
        return;
    }

    // Only allow drop in same array type
    if (target.dataset.array !== draggedKey) {
        handleDragEnd(e);
        return;
    }

    const targetIndex = parseInt(target.dataset.index);
    const cfg = ARRAY_CONFIG[draggedKey];
    const items = getNestedValue(config, cfg.path);

    if (!items || draggedIndex === targetIndex) {
        handleDragEnd(e);
        return;
    }

    // Determine final position based on drop indicator
    const targetRect = target.getBoundingClientRect();
    const midY = targetRect.top + targetRect.height / 2;
    let newIndex = e.clientY < midY ? targetIndex : targetIndex + 1;

    // Adjust for removal of dragged item
    if (draggedIndex < newIndex) {
        newIndex--;
    }

    // Reorder array
    const [removed] = items.splice(draggedIndex, 1);
    items.splice(newIndex, 0, removed);

    // Re-render and save
    renderArray(draggedKey, cfg);
    trackChange(cfg.path);
    saveConfigFn();
    reloadPreview();

    handleDragEnd(e);
}

/**
 * Capitalize first letter
 */
export function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// Export config for testing
export { ARRAY_CONFIG };
