/**
 * Admin Contact Viewer Module
 * Fetches and displays portfolio contact submissions
 */

import { DOMUtils, DateUtils } from '../shared/utils.js';
import supabaseConfig from '../js/supabase-config.js';
import { DOMAIN_ROUTING_CONFIG } from '../config/domain-routing-config.js';

// Centralized email config
const CONTACT_EMAIL = DOMAIN_ROUTING_CONFIG.emails.contact;

let supabase = null;
let contacts = [];
let currentFilter = 'all';
let notificationConfig = null;
let currentReplyContact = null;
let modalListenersInitialized = false; // Guard against re-initialization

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

    // Set up reply modal handlers
    setupReplyModal();

    // Load initial data
    await loadContacts();
    await loadNotificationConfig();
}

/**
 * Fetch contacts from Supabase
 */
async function loadContacts() {
    const contactList = document.getElementById('contact-list');
    if (!contactList) {return;}

    contactList.innerHTML = '<div class="loading-indicator">Loading...</div>';

    try {
        const { data, error } = await supabase
            .from('portfolio_contacts')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100);

        if (error) {throw error;}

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
 * Filter contacts by status
 * @param {Array} contactList - Array of contact objects
 * @param {string} filter - Filter type: 'all', 'unread', 'read', 'deleted'
 * @returns {Array} Filtered contacts
 */
export function filterContacts(contactList, filter) {
    switch (filter) {
        case 'unread':
            return contactList.filter(c => !c.is_read && !c.is_deleted);
        case 'read':
            return contactList.filter(c => c.is_read && !c.is_deleted);
        case 'deleted':
            return contactList.filter(c => c.is_deleted);
        case 'all':
        default:
            return contactList.filter(c => !c.is_deleted);
    }
}

/**
 * Render contacts based on current filter
 */
function renderContacts() {
    const contactList = document.getElementById('contact-list');
    if (!contactList) {return;}

    // Apply filter
    const filtered = filterContacts(contacts, currentFilter);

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
                    ${contact.email ? `
                        <button class="contact-action-btn primary" data-action="reply" data-id="${contact.id}">
                            Reply
                        </button>
                    ` : ''}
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
    if (!btn) {return;}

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
            case 'reply':
                btn.disabled = false;
                openReplyModal(id);
                return;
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

    if (error) {throw error;}

    // Update local state
    const contact = contacts.find(c => c.id === id);
    if (contact) {
        Object.assign(contact, updates);
        renderContacts();
    }
}

/**
 * Load notification config for reply from address
 */
async function loadNotificationConfig() {
    try {
        const { data, error } = await supabase
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'portfolio_contact_config')
            .single();

        if (error) {throw error;}
        notificationConfig = data.setting_value;
    } catch (error) {
        console.error('Failed to load notification config:', error);
        notificationConfig = { from_name: 'Frank Lisk', from_email: CONTACT_EMAIL };
    }
}

/**
 * Set up reply modal event handlers
 */
function setupReplyModal() {
    // Only set up listeners once to prevent memory leaks
    if (modalListenersInitialized) {return;}

    const modal = document.getElementById('reply-modal');
    const cancelBtn = document.getElementById('reply-cancel');
    const sendBtn = document.getElementById('reply-send');

    if (!modal) {return;}

    cancelBtn?.addEventListener('click', closeReplyModal);
    sendBtn?.addEventListener('click', sendReply);

    // Close on overlay click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeReplyModal();
        }
    });

    // Close on escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeReplyModal();
        }
    });

    modalListenersInitialized = true;
}

/**
 * Open reply modal for a contact
 */
function openReplyModal(contactId) {
    const contact = contacts.find(c => c.id === contactId);
    if (!contact || !contact.email) {return;}

    currentReplyContact = contact;

    const modal = document.getElementById('reply-modal');
    const fromInput = document.getElementById('reply-from');
    const toInput = document.getElementById('reply-to');
    const messageInput = document.getElementById('reply-message');
    const sendBtn = document.getElementById('reply-send');

    if (!modal) {return;}

    // Pre-fill fields
    fromInput.value = notificationConfig?.from_email || CONTACT_EMAIL;
    toInput.value = contact.email;
    messageInput.value = '';

    // Reset send button
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send';

    // Show modal
    modal.classList.remove('hidden');
    messageInput.focus();
}

/**
 * Close reply modal
 */
function closeReplyModal() {
    const modal = document.getElementById('reply-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
    currentReplyContact = null;
}

/**
 * Send reply via edge function
 */
async function sendReply() {
    if (!currentReplyContact) {return;}

    const fromInput = document.getElementById('reply-from');
    const messageInput = document.getElementById('reply-message');
    const sendBtn = document.getElementById('reply-send');

    const message = messageInput.value.trim();
    if (!message) {
        messageInput.focus();
        return;
    }

    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending...';

    try {
        const response = await fetch(
            `${supabaseConfig.supabaseUrl}/functions/v1/reply-portfolio-contact`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${supabaseConfig.supabaseKey}`
                },
                body: JSON.stringify({
                    contactId: currentReplyContact.id,
                    fromEmail: fromInput.value.trim(),
                    fromName: notificationConfig?.from_name || 'Frank Lisk',
                    message: message
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || 'Failed to send reply');
        }

        // Success - update local state and close modal
        const contact = contacts.find(c => c.id === currentReplyContact.id);
        if (contact) {
            contact.is_read = true;
        }

        sendBtn.textContent = 'Sent!';
        setTimeout(() => {
            closeReplyModal();
            renderContacts();
        }, 1000);

    } catch (error) {
        console.error('Reply send error:', error);
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send';
        alert('Failed to send reply: ' + error.message);
    }
}

// Export for testing
export { loadContacts, renderContacts, handleContactAction, openReplyModal, closeReplyModal, sendReply };
