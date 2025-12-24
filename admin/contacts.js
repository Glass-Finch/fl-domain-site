/**
 * Admin Contact Viewer Module
 * Fetches and displays portfolio contact submissions
 */

import { DOMUtils, DateUtils } from '../shared/utils.js';

let supabase = null;
let contacts = [];
let currentFilter = 'all';

/**
 * Initialize contacts module
 * @param {Object} supabaseClient - Supabase client instance
 */
export async function initContacts(supabaseClient) {
    supabase = supabaseClient;

    // Set up filter listener
    document.getElementById('contact-filter')?.addEventListener('change', (e) => {
        currentFilter = e.target.value;
        renderContacts();
    });

    // Set up contact action delegation
    document.getElementById('contact-list')?.addEventListener('click', handleContactAction);

    // Load initial data
    await loadContacts();
}

/**
 * Fetch contacts from Supabase
 */
async function loadContacts() {
    const contactList = document.getElementById('contact-list');
    if (!contactList) return;

    contactList.innerHTML = '<div class="loading-indicator">Loading...</div>';

    try {
        const { data, error } = await supabase
            .from('portfolio_contacts')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100);

        if (error) throw error;

        contacts = data || [];
        renderContacts();

    } catch (error) {
        console.error('Failed to load contacts:', error);
        contactList.innerHTML = `
            <div class="empty-state error">
                <p>Failed to load contacts</p>
                <button onclick="location.reload()">Retry</button>
            </div>
        `;
    }
}

/**
 * Render contacts based on current filter
 */
function renderContacts() {
    const contactList = document.getElementById('contact-list');
    if (!contactList) return;

    // Apply filter
    let filtered = contacts;
    switch (currentFilter) {
        case 'unread':
            filtered = contacts.filter(c => !c.is_read && !c.is_deleted);
            break;
        case 'read':
            filtered = contacts.filter(c => c.is_read && !c.is_deleted);
            break;
        case 'deleted':
            filtered = contacts.filter(c => c.is_deleted);
            break;
        case 'all':
        default:
            filtered = contacts.filter(c => !c.is_deleted);
            break;
    }

    // Empty state
    if (filtered.length === 0) {
        const messages = {
            all: 'No contact submissions yet',
            unread: 'No unread messages',
            read: 'No read messages',
            deleted: 'No deleted messages'
        };
        contactList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">&#x1F4EC;</div>
                <p>${messages[currentFilter]}</p>
            </div>
        `;
        return;
    }

    // Render list
    contactList.innerHTML = filtered.map(contact => `
        <div class="contact-item ${contact.is_read ? '' : 'unread'} ${contact.is_deleted ? 'deleted' : ''}"
             data-id="${contact.id}">
            <div class="contact-item-header">
                <span class="contact-name">${DOMUtils.escapeHtml(contact.name || 'Anonymous')}</span>
                <span class="contact-date">${DateUtils.formatTimeAgo(contact.created_at)}</span>
            </div>
            ${contact.email ? `<div class="contact-email">${DOMUtils.escapeHtml(contact.email)}</div>` : ''}
            <div class="contact-message">${DOMUtils.escapeHtml(contact.message || '')}</div>
            <div class="contact-actions">
                ${contact.is_deleted ? `
                    <button class="contact-action-btn" data-action="restore" data-id="${contact.id}">
                        Restore
                    </button>
                ` : `
                    <button class="contact-action-btn" data-action="${contact.is_read ? 'mark-unread' : 'mark-read'}" data-id="${contact.id}">
                        ${contact.is_read ? 'Mark Unread' : 'Mark Read'}
                    </button>
                    <button class="contact-action-btn danger" data-action="delete" data-id="${contact.id}">
                        Delete
                    </button>
                `}
            </div>
        </div>
    `).join('');
}

/**
 * Handle contact action button clicks
 */
async function handleContactAction(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;

    const action = btn.dataset.action;
    const id = btn.dataset.id;

    try {
        btn.disabled = true;

        switch (action) {
            case 'mark-read':
                await updateContact(id, { is_read: true });
                break;
            case 'mark-unread':
                await updateContact(id, { is_read: false });
                break;
            case 'delete':
                await updateContact(id, { is_deleted: true });
                break;
            case 'restore':
                await updateContact(id, { is_deleted: false });
                break;
        }

    } catch (error) {
        console.error('Contact action error:', error);
        btn.disabled = false;
        // Re-render to reset UI state
        renderContacts();
    }
}

/**
 * Update contact in database and local state
 */
async function updateContact(id, updates) {
    const { error } = await supabase
        .from('portfolio_contacts')
        .update(updates)
        .eq('id', id);

    if (error) throw error;

    // Update local state
    const contact = contacts.find(c => c.id === id);
    if (contact) {
        Object.assign(contact, updates);
        renderContacts();
    }
}

// Export for testing
export { loadContacts, renderContacts, handleContactAction };
