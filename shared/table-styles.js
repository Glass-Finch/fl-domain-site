// Shared Table Styling Constants
// Common CSS classes used across all tables in the application

export const TableClasses = {
    // Table container classes
    container: 'overflow-x-auto rounded-lg border border-dark-border',
    wrapper: 'overflow-hidden',
    scrollWrapper: 'overflow-x-auto',

    // Table element classes
    table: 'w-full',
    tableFixed: 'w-full table-layout-fixed',

    // Header classes
    thead: 'analytics-table-header',
    theadSticky: 'analytics-table-header sticky top-0',
    th: 'analytics-table-th',
    thResizable: 'analytics-table-th table-resizable',
    thSortable: 'analytics-table-th table-resizable cursor-pointer hover:bg-dark-elevated',
    thCenter: 'analytics-table-th-center',

    // Body classes
    tbody: 'divide-y divide-dark-border',

    // Row classes
    tr: 'hover:bg-dark-elevated transition-colors',
    trActive: 'hover:bg-dark-elevated transition-colors bg-purple-500/5',
    trHighlight: 'hover:bg-dark-elevated transition-colors bg-orange-500/5',

    // Cell classes
    td: 'px-4 py-3',
    tdText: 'px-4 py-3 text-sm text-dark-text',
    tdNumber: 'px-4 py-3 text-sm text-dark-text text-right',
    tdTruncate: 'px-4 py-3 text-sm text-dark-text truncate',
    tdCenter: 'px-4 py-3 text-center',

    // Status badges
    badgeSuccess: 'px-2 py-1 text-xs bg-success bg-opacity-20 text-success rounded-full',
    badgeWarning: 'px-2 py-1 text-xs bg-warning bg-opacity-20 text-warning rounded-full',
    badgeInfo: 'px-2 py-1 text-xs bg-info bg-opacity-20 text-info rounded-full',
    badgeDefault: 'px-2 py-1 text-xs bg-dark-elevated text-dark-muted rounded-full',

    // Loading states
    loadingRow: 'px-6 py-8 text-center',
    loadingSpinner: 'loading-spinner mx-auto mb-2',
    loadingText: 'text-dark-muted',

    // Empty state
    emptyRow: 'px-6 py-8 text-center text-dark-muted',

    // Sort indicators
    sortIndicator: 'sort-indicator text-dark-muted',
    sortIndicatorActive: 'sort-indicator text-brand-purple',

    // Resize handle
    resizeHandle: 'table-resize-handle'
};

// Common table configurations
export const TableConfig = {
    // Default column widths
    defaultWidths: {
        narrow: '8%',
        small: '10%',
        medium: '15%',
        large: '20%',
        xlarge: '25%',
        wide: '30%',
        full: '100%'
    },

    // Responsive breakpoints
    responsive: {
        hideOnMobile: 'hidden lg:table-cell',
        hideOnTablet: 'hidden xl:table-cell',
        showOnlyMobile: 'lg:hidden',
        showOnlyDesktop: 'hidden lg:block'
    },

    // Animation durations
    animations: {
        rowHover: 'transition-colors duration-150',
        cellUpdate: 'transition-all duration-200',
        borderHighlight: 'transition-colors duration-500'
    }
};

// Helper function to build table classes
export function buildTableClasses(options = {}) {
    const {
        sortable = false,
        resizable = false,
        sticky = false,
        responsive = false
    } = options;

    return {
        table: TableClasses.tableFixed,
        thead: sticky ? TableClasses.theadSticky : TableClasses.thead,
        th: sortable ? TableClasses.thSortable : (resizable ? TableClasses.thResizable : TableClasses.th),
        tbody: TableClasses.tbody,
        tr: TableClasses.tr,
        td: TableClasses.tdText
    };
}

// Common table HTML structure generator
export function generateTableHTML(id, columns, options = {}) {
    const classes = buildTableClasses(options);

    const headerHTML = columns.map(col => `
        <th class="${classes.th}"
            style="width: ${col.width || 'auto'}"
            ${col.sortable ? `data-sort-column="${col.key}"` : ''}>
            ${col.sortable ? `
                <div class="flex items-center justify-between pr-4">
                    <span>${col.label}</span>
                    <span class="${TableClasses.sortIndicator}"> ↕</span>
                </div>
            ` : col.label}
            ${col.resizable ? `<div class="${TableClasses.resizeHandle}"></div>` : ''}
        </th>
    `).join('');

    return `
        <div class="${TableClasses.container}">
            <table class="${classes.table}" id="${id}">
                <thead class="${classes.thead}">
                    <tr>${headerHTML}</tr>
                </thead>
                <tbody id="${id}Body" class="${classes.tbody}">
                    <tr>
                        <td colspan="${columns.length}" class="${TableClasses.loadingRow}">
                            <div class="${TableClasses.loadingSpinner}"></div>
                            <div class="${TableClasses.loadingText}">Loading...</div>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    `;
}

// Common table row generator
export function generateTableRow(data, columns, options = {}) {
    const cellsHTML = columns.map(col => {
        const value = data[col.key] || '';
        const cellClass = col.className || TableClasses.tdText;

        if (col.renderer) {
            return `<td class="${cellClass}">${col.renderer(value, data)}</td>`;
        }

        return `<td class="${cellClass}">${value}</td>`;
    }).join('');

    return `<tr class="${options.highlight ? TableClasses.trHighlight : TableClasses.tr}">${cellsHTML}</tr>`;
}

export default {
    TableClasses,
    TableConfig,
    buildTableClasses,
    generateTableHTML,
    generateTableRow
};