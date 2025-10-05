// Table Utilities Module
// Provides reusable table functionality including column resizing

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