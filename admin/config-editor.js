/**
 * Admin Config Editor Module
 * Handles simple text field editing with auto-save
 */

let supabase = null;
let config = null;
let saveTimeout = null;
const SAVE_DELAY = 1500; // 1.5 seconds

// Field mappings: HTML ID -> config path
const FIELD_MAPPINGS = {
    // About (basic fields)
    'about-fullName': 'about.fullName',
    'about-title': 'about.title',
    'about-location': 'about.location',
    // Hero
    'hero-name': 'hero.name',
    'hero-headline': 'hero.headline',
    'hero-subtitle': 'hero.subtitle',
    'hero-tagline': 'hero.tagline',
    'hero-cta': 'hero.ctaButton',
    // Footer
    'footer-location': 'footer.location',
    'footer-copyright': 'footer.copyright',
    'footer-copyrightUrl': 'footer.copyrightUrl',
    // SEO
    'seo-title': 'seo.title',
    'seo-description': 'seo.description',
    'seo-keywords': 'seo.keywords',
    'seo-author': 'seo.author',
    'seo-canonical': 'seo.canonicalUrl',
    'og-title': 'seo.og.title',
    'og-description': 'seo.og.description',
    'og-siteName': 'seo.og.siteName',
    'og-type': 'seo.og.type'
};

/**
 * Initialize config editor module
 * @param {Object} supabaseClient - Supabase client instance
 */
export async function initConfigEditor(supabaseClient) {
    supabase = supabaseClient;
    await loadConfig();
    setupInputListeners();
}

/**
 * Load portfolio_config from Supabase
 */
async function loadConfig() {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_config')
            .single();

        if (error) throw error;
        config = data.setting_value;
        populateFields();
    } catch (error) {
        console.error('Failed to load config:', error);
        showStatus('error', 'Failed to load config');
    }
}

/**
 * Populate form fields with config values
 */
function populateFields() {
    for (const [id, path] of Object.entries(FIELD_MAPPINGS)) {
        const input = document.getElementById(id);
        if (input) {
            input.value = getNestedValue(config, path) || '';
        }
    }
}

/**
 * Set up input listeners for auto-save
 */
function setupInputListeners() {
    for (const id of Object.keys(FIELD_MAPPINGS)) {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', handleInputChange);
        }
    }
}

/**
 * Handle input change - update local config and trigger debounced save
 */
function handleInputChange(e) {
    const id = e.target.id;
    const path = FIELD_MAPPINGS[id];
    const value = e.target.value;

    // Update local config
    setNestedValue(config, path, value);

    // Debounced save
    clearTimeout(saveTimeout);
    showStatus('saving');
    saveTimeout = setTimeout(() => saveConfig(), SAVE_DELAY);
}

/**
 * Save config to Supabase
 */
async function saveConfig() {
    try {
        const { error } = await supabase
            .from('app_settings')
            .update({ setting_value: config })
            .eq('setting_key', 'portfolio_config');

        if (error) throw error;
        showStatus('saved');
    } catch (error) {
        console.error('Failed to save config:', error);
        showStatus('error', 'Failed to save');
    }
}

/**
 * Show status in status bar
 */
function showStatus(state, message) {
    const statusBar = document.getElementById('status-bar');
    const statusText = document.getElementById('status-text');
    if (!statusBar || !statusText) return;

    statusBar.classList.remove('hidden', 'saving', 'saved', 'error');
    statusBar.classList.add(state);

    switch (state) {
        case 'saving':
            statusText.textContent = 'Saving...';
            break;
        case 'saved':
            statusText.textContent = 'Saved';
            setTimeout(() => statusBar.classList.add('hidden'), 2000);
            break;
        case 'error':
            statusText.textContent = message || 'Error';
            break;
    }
}

/**
 * Get nested value from object using dot notation path
 */
function getNestedValue(obj, path) {
    return path.split('.').reduce((o, k) => o?.[k], obj);
}

/**
 * Set nested value in object using dot notation path
 */
function setNestedValue(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const parent = keys.reduce((o, k) => o[k] = o[k] || {}, obj);
    parent[last] = value;
}

/**
 * Get config reference for array-editor
 */
export function getConfig() {
    return config;
}

/**
 * Trigger debounced save (for array-editor)
 */
export function triggerSave() {
    clearTimeout(saveTimeout);
    showStatus('saving');
    saveTimeout = setTimeout(() => saveConfig(), SAVE_DELAY);
}
