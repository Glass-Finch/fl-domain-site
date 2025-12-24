/**
 * Admin Array Editor Module
 * Handles CRUD for array fields in portfolio_config
 * Mobile-first design for iPhone SE (375px)
 */

let config = null;
let saveConfigFn = null;

// Array configurations
const ARRAY_CONFIG = {
    jobs: {
        path: 'about.workExperience.jobs',
        fields: ['dates', 'title', 'company'],
        displayField: 'title',
        listId: 'jobs-list',
        countId: 'jobs-count'
    },
    education: {
        path: 'about.education.items',
        fields: ['dates', 'title', 'institution', 'honors'],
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
        fields: ['label', 'href'],
        displayField: 'label',
        listId: 'nav-list'
    },
    privateLinks: {
        path: 'privateLinks.links',
        fields: ['label', 'url'],
        displayField: 'label',
        listId: 'private-links-list'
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
    setupEventListeners();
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
                <input type="text" class="form-input inline" value="${escapeHtml(item)}">
                <button class="array-item-btn delete" title="Delete">&#x2715;</button>
            </div>
        `).join('');
    } else {
        // Object arrays: collapsible cards (tap header to expand)
        const isExpanded = (i) => i === expandIndex;
        list.innerHTML = items.map((item, i) => `
            <div class="array-item${isExpanded(i) ? ' editing' : ''}" data-array="${key}" data-index="${i}">
                <div class="array-item-header">
                    <span class="array-item-title">${escapeHtml(item[cfg.displayField] || 'Untitled')}</span>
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
                   value="${escapeHtml(value || '')}">
        </div>
    `;
}

/**
 * Set up event delegation for array operations
 */
function setupEventListeners() {
    document.addEventListener('click', handleArrayClick);
    document.addEventListener('input', handleArrayInput);
    document.addEventListener('change', handleArrayInput); // For select dropdowns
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
        if (confirm('Delete this item?')) {
            deleteItem(key, index);
        }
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

    if (cfg.isSimple) {
        // Simple string array - input is the value
        const items = getNestedValue(config, cfg.path);
        items[index] = e.target.value;
    } else {
        // Object array - get field name
        const field = e.target.dataset.field;
        if (field) {
            const items = getNestedValue(config, cfg.path);
            items[index][field] = e.target.value;
        }
    }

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

    saveConfigFn();
}

/**
 * Delete item from array
 */
function deleteItem(key, index) {
    const cfg = ARRAY_CONFIG[key];
    const items = getNestedValue(config, cfg.path);
    items.splice(index, 1);
    renderArray(key, cfg);
    saveConfigFn();
}

/**
 * Get nested value from object using dot notation path
 */
function getNestedValue(obj, path) {
    return path.split('.').reduce((o, k) => o?.[k], obj);
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

/**
 * Capitalize first letter
 */
function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}
