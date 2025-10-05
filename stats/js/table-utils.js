// Table Utilities Module
// Provides reusable table functionality including column resizing and sorting

/**
 * Initialize column resizing for a table
 * @param {string} tableId - The ID of the table element
 * @param {Array<string>} defaultWidths - Default column widths as percentages
 */
export function initializeTableResizing(tableId, defaultWidths = []) {
    const table = document.getElementById(tableId);
    if (!table) return;

    // Set table layout to fixed for better control
    table.style.tableLayout = 'fixed';

    const resizeHandles = table.querySelectorAll('.table-resize-handle');

    resizeHandles.forEach(handle => {
        let startX = 0;
        let startWidth = 0;
        let column = null;
        let nextColumn = null;
        let nextStartWidth = 0;

        handle.addEventListener('mousedown', (e) => {
            column = handle.parentElement;
            nextColumn = column.nextElementSibling;

            startX = e.pageX;
            startWidth = column.offsetWidth;

            if (nextColumn) {
                nextStartWidth = nextColumn.offsetWidth;
            }

            // Add active resizing styles
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';

            // Add visual feedback
            handle.style.backgroundColor = 'rgba(255, 78, 138, 0.3)';

            // Prevent text selection during resize
            e.preventDefault();

            const handleMouseMove = (e) => {
                const diff = e.pageX - startX;
                const newWidth = Math.max(80, startWidth + diff); // Minimum width of 80px

                // Set the new width
                column.style.width = `${newWidth}px`;

                // Adjust next column to maintain table width if it exists and is resizable
                if (nextColumn && nextColumn.classList.contains('table-resizable')) {
                    const newNextWidth = Math.max(80, nextStartWidth - diff);
                    nextColumn.style.width = `${newNextWidth}px`;
                }
            };

            const handleMouseUp = () => {
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                handle.style.backgroundColor = '';

                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);

                // Save column widths to localStorage
                saveColumnWidths(tableId);
            };

            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        });
    });

    // Restore saved column widths
    restoreColumnWidths(tableId, defaultWidths);
}

/**
 * Save column widths to localStorage
 * @param {string} tableId - The ID of the table element
 */
function saveColumnWidths(tableId) {
    const table = document.getElementById(tableId);
    if (!table) return;

    const columns = table.querySelectorAll('th.table-resizable, th.analytics-table-th, th.analytics-table-th-center');
    const widths = {};

    columns.forEach((col, index) => {
        widths[`col${index}`] = col.style.width;
    });

    localStorage.setItem(`${tableId}_columnWidths`, JSON.stringify(widths));
}

/**
 * Restore column widths from localStorage
 * @param {string} tableId - The ID of the table element
 * @param {Array<string>} defaultWidths - Default column widths as percentages
 */
function restoreColumnWidths(tableId, defaultWidths = []) {
    const table = document.getElementById(tableId);
    if (!table) return;

    const savedWidths = localStorage.getItem(`${tableId}_columnWidths`);
    if (!savedWidths) {
        // Set default widths if no saved widths
        setDefaultColumnWidths(tableId, defaultWidths);
        return;
    }

    try {
        const widths = JSON.parse(savedWidths);
        const columns = table.querySelectorAll('th.table-resizable, th.analytics-table-th, th.analytics-table-th-center');

        // Validate that we have reasonable widths
        let totalWidth = 0;
        columns.forEach((col, index) => {
            const width = parseInt(widths[`col${index}`]) || 0;
            totalWidth += width;
        });

        // If widths seem corrupted (too small total), reset to defaults
        if (totalWidth < 400) {
            console.log(`Resetting ${tableId} column widths due to corrupted values`);
            localStorage.removeItem(`${tableId}_columnWidths`);
            setDefaultColumnWidths(tableId, defaultWidths);
            return;
        }

        columns.forEach((col, index) => {
            if (widths[`col${index}`]) {
                col.style.width = widths[`col${index}`];
            }
        });
    } catch (e) {
        console.error(`Error restoring column widths for ${tableId}:`, e);
        setDefaultColumnWidths(tableId, defaultWidths);
    }
}

/**
 * Set default column widths
 * @param {string} tableId - The ID of the table element
 * @param {Array<string>} defaultWidths - Default column widths as percentages
 */
function setDefaultColumnWidths(tableId, defaultWidths = []) {
    const table = document.getElementById(tableId);
    if (!table) return;

    const columns = table.querySelectorAll('th');

    columns.forEach((col, index) => {
        if (defaultWidths[index]) {
            col.style.width = defaultWidths[index];
        }
    });
}

/**
 * Reset column widths to defaults
 * @param {string} tableId - The ID of the table element
 * @param {Array<string>} defaultWidths - Default column widths as percentages
 */
export function resetTableColumnWidths(tableId, defaultWidths = []) {
    localStorage.removeItem(`${tableId}_columnWidths`);
    setDefaultColumnWidths(tableId, defaultWidths);
    saveColumnWidths(tableId);
}

/**
 * Check if we're on mobile
 * @returns {boolean} True if screen width is less than 1024px
 */
export function isMobile() {
    return window.innerWidth < 1024;
}

/**
 * Table Sorter Class
 * Handles sorting functionality for tables
 */
export class TableSorter {
    constructor(tableId, data, renderFunction, defaultSort = null) {
        this.tableId = tableId;
        this.data = data;
        this.renderFunction = renderFunction;
        this.currentSort = defaultSort ? { column: defaultSort.column, direction: defaultSort.direction } : null;
        this.sortListeners = new Map();
    }

    /**
     * Update the data for the table
     */
    updateData(newData) {
        this.data = newData;
        if (this.currentSort) {
            this.sortData(this.currentSort.column, this.currentSort.direction);
        }
    }

    /**
     * Sort the data by a specific column
     */
    sortData(column, direction = null) {
        // Toggle direction if clicking same column
        if (this.currentSort && this.currentSort.column === column && !direction) {
            direction = this.currentSort.direction === 'asc' ? 'desc' : 'asc';
        } else if (!direction) {
            direction = 'asc';
        }

        // Update current sort state
        this.currentSort = { column, direction };

        // Sort the data
        this.data.sort((a, b) => {
            let aVal = this.getNestedValue(a, column);
            let bVal = this.getNestedValue(b, column);

            // Handle null/undefined values
            if (aVal === null || aVal === undefined) aVal = '';
            if (bVal === null || bVal === undefined) bVal = '';

            // Convert to lowercase for string comparison
            if (typeof aVal === 'string') aVal = aVal.toLowerCase();
            if (typeof bVal === 'string') bVal = bVal.toLowerCase();

            // Handle date strings
            if (column.includes('_at') || column.includes('date') || column === 'firstVisit' || column === 'lastVisit') {
                aVal = new Date(aVal).getTime();
                bVal = new Date(bVal).getTime();
            }

            if (direction === 'asc') {
                return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
            } else {
                return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
            }
        });

        // Update visual indicators
        this.updateSortIndicators();

        // Re-render the table
        this.renderFunction(this.data);
    }

    /**
     * Get nested object value using dot notation
     */
    getNestedValue(obj, path) {
        return path.split('.').reduce((curr, prop) => curr?.[prop], obj);
    }

    /**
     * Update sort indicators in table headers
     */
    updateSortIndicators() {
        // Remove all existing sort indicators
        document.querySelectorAll(`#${this.tableId} .sort-indicator`).forEach(el => {
            el.textContent = ' ↕';
            el.classList.remove('text-brand-purple');
        });

        // Add active sort indicator
        if (this.currentSort) {
            const indicator = document.querySelector(`#${this.tableId} [data-sort-column="${this.currentSort.column}"] .sort-indicator`);
            if (indicator) {
                indicator.textContent = this.currentSort.direction === 'asc' ? ' ↑' : ' ↓';
                indicator.classList.add('text-brand-purple');
            }
        }
    }

    /**
     * Initialize sort handlers for table headers
     */
    initializeSortHandlers() {
        const headers = document.querySelectorAll(`#${this.tableId} [data-sort-column]`);
        headers.forEach(header => {
            const column = header.dataset.sortColumn;

            // Remove old listener if exists
            if (this.sortListeners.has(column)) {
                header.removeEventListener('click', this.sortListeners.get(column));
            }

            // Create new listener
            const listener = () => this.sortData(column);
            this.sortListeners.set(column, listener);
            header.addEventListener('click', listener);
        });

        // Apply default sort if specified
        if (this.currentSort) {
            this.updateSortIndicators();
        }
    }

    /**
     * Clean up event listeners
     */
    destroy() {
        this.sortListeners.forEach((listener, column) => {
            const header = document.querySelector(`#${this.tableId} [data-sort-column="${column}"]`);
            if (header) {
                header.removeEventListener('click', listener);
            }
        });
        this.sortListeners.clear();
    }
}