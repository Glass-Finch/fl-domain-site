# Analytics Dashboard (`/stats/`)

Comprehensive admin dashboard for visitor tracking, blog management, newsletter operations, and quote rotation.

## Quick Start

- **Access**: Navigate to `/stats/` on any domain
- **Auth**: Supabase Auth with email allowlist (configured in `js/auth.js`)
- **Requirements**: Valid Supabase session

## Architecture

- Single-page app with tab-based navigation
- Shared state managed in `js/utils.js` (Supabase client, filters, date ranges)
- Real-time data fetched from Supabase on tab switch
- 207KB `index.html` contains all dashboard HTML (no template system)

## Module Overview

### Core (`/js/`)

| Module | Size | Purpose |
|--------|------|---------|
| `utils.js` | 21KB | Shared state, Supabase queries, date/IP filters |
| `auth.js` | 4KB | Supabase Auth with email allowlist |
| `navigation.js` | 4KB | Tab/section routing, init orchestration |
| `tables.js` | 32KB | Data table rendering, sorting, device labels |
| `table-utils.js` | 10KB | Table resize, sort utilities |

### Analytics

| Module | Size | Purpose |
|--------|------|---------|
| `analytics.js` | 6KB | Visitor metrics, summary stats |
| `charts.js` | 8KB | Chart.js visualizations |
| `visitor-logs.js` | 47KB | Session analysis, main entry point |

### Content Management

| Module | Size | Purpose |
|--------|------|---------|
| `football-blog.js` | 57KB | Post CRUD, Writer/Editor/QA pipeline, version history with diff & restore |
| `newsletter.js` | 72KB | Subscribers, sends, open/click tracking, AI summaries |
| `quotes.js` | 40KB | Quote management, rotation history, user messages |
| `banner-edits.js` | 16KB | Banner message editor |

### Device & Tracking

| Module | Size | Purpose |
|--------|------|---------|
| `device-utils.js` | 2KB | iOS fingerprint parsing, formatting |
| `auto-label-devices.js` | 5KB | Auto-label Frank/Cat devices by fingerprint |
| `cat-activity.js` | 7KB | Cat-specific visit tracking |
| `escape-fund-ui.js` | 14KB | Escape fund tracker (Cat contributions) |
| `iframe-settings.js` | 6KB | Device routing configuration UI |
| `iframe-redirects.js` | 7KB | Redirect rule management |

### Visitor Logs (`/js/visitor-logs/`)

Specialized modules for visitor log analysis:

| Module | Size | Purpose |
|--------|------|---------|
| `click-events-ui.js` | 19KB | Click event display & filtering |
| `click-events-analysis.js` | 14KB | Click pattern analysis |
| `session-detection.js` | 16KB | Session identification & grouping |
| `blog-view.js` | 11KB | Blog content in session context |
| `blog-content.js` | 24KB | Blog comment management |
| `csv-export.js` | 19KB | Export sessions to CSV |
| `csv-upload.js` | 15KB | Import sessions from CSV |
| `paste-upload.js` | 18KB | Paste-to-upload functionality |
| `device-matching.js` | 10KB | Device fingerprint matching |
| `wordpress-sync.js` | 12KB | WordPress post/comment sync |
| `summary-charts.js` | 7KB | Summary visualizations |
| `upload-shared.js` | 4KB | Shared upload utilities |
| `session-ui/` | - | Session UI components (subdirectory) |

### Services (`/js/services/`)

Modular service functions extracted for reusability.

## Key Patterns

### Supabase Queries

All visitor queries should use the shared builder:

```javascript
import { buildVisitorQuery, applyIPFilter } from './utils.js';

// Basic query with date range and IP filtering
const query = buildVisitorQuery('column1, column2');
const { data } = await query;

// Custom query with IP filtering
let customQuery = state.supabase.from('table').select('*');
customQuery = applyIPFilter(customQuery);
```

### State Management

Global state is in `utils.js`:

```javascript
import { state } from './utils.js';

// Access Supabase client
state.supabase

// Current filters
state.dateRange      // { start, end }
state.excludeIPs     // Array of IPs to exclude
state.maxRows        // Row limit for queries
```

### Table Rendering

Tables use the `TableSorter` class for client-side sorting:

```javascript
import { TableSorter } from './table-utils.js';

const sorter = new TableSorter(
    'tableId',
    data,
    renderFunction,
    { column: 'created_at', direction: 'desc' }
);
```

### HTML Escaping

Always escape user content:

```javascript
import { DOMUtils } from '../../shared/utils.js';

const safe = DOMUtils.escapeHtml(userInput);
```

## Adding a New Dashboard Tab

1. **Add HTML section** in `index.html`:
   ```html
   <section id="myNewTab" class="hidden">
       <!-- Tab content -->
   </section>
   ```

2. **Add navigation button** in the nav area of `index.html`

3. **Register in `navigation.js`**:
   ```javascript
   import { initMyNewTab } from './my-new-tab.js';

   // In the tab switching logic
   case 'myNewTab':
       await initMyNewTab();
       break;
   ```

4. **Create module** `js/my-new-tab.js`:
   ```javascript
   import { state, buildVisitorQuery } from './utils.js';

   export async function initMyNewTab() {
       // Load data and render
   }
   ```

## Common Tasks

### Add a New Metric Card

1. Add HTML in `index.html` stats section
2. Update `loadVisitorAnalytics()` in `utils.js`
3. Set element content: `document.getElementById('metricId').textContent = value`

### Add a New Table Column

1. Update table header in `index.html`
2. Modify `renderXxxTable()` in `tables.js`
3. Update column width array if using resizing

### Add a New Chart

1. Add canvas element in `index.html`
2. Create chart in `charts.js`
3. Call from relevant module's init function

## Related Documentation

- [NEWSLETTER.md](NEWSLETTER.md) - Newsletter system details
- [../docs/database-schema.md](../docs/database-schema.md) - Database reference
- [../CLAUDE.md](../CLAUDE.md) - Code style and testing rules
