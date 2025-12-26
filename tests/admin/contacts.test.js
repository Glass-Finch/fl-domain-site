/**
 * Tests for Admin Contacts Module (admin/contacts.js)
 *
 * Tests the filterContacts pure function.
 */
import { describe, it, expect } from 'vitest';
import { filterContacts } from '../../admin/contacts.js';

describe('Contacts Utils', () => {
    // Sample contacts for testing
    const sampleContacts = [
        { id: 1, name: 'Unread Active', is_read: false, is_deleted: false },
        { id: 2, name: 'Read Active', is_read: true, is_deleted: false },
        { id: 3, name: 'Deleted Read', is_read: true, is_deleted: true },
        { id: 4, name: 'Deleted Unread', is_read: false, is_deleted: true },
        { id: 5, name: 'Another Unread', is_read: false, is_deleted: false },
    ];

    describe('filterContacts', () => {
        describe('all filter', () => {
            it('returns all non-deleted contacts', () => {
                const result = filterContacts(sampleContacts, 'all');
                expect(result).toHaveLength(3);
                expect(result.every(c => !c.is_deleted)).toBe(true);
            });

            it('includes both read and unread', () => {
                const result = filterContacts(sampleContacts, 'all');
                expect(result.some(c => c.is_read)).toBe(true);
                expect(result.some(c => !c.is_read)).toBe(true);
            });
        });

        describe('unread filter', () => {
            it('returns only unread and non-deleted contacts', () => {
                const result = filterContacts(sampleContacts, 'unread');
                expect(result).toHaveLength(2);
                expect(result.every(c => !c.is_read && !c.is_deleted)).toBe(true);
            });

            it('excludes deleted contacts even if unread', () => {
                const result = filterContacts(sampleContacts, 'unread');
                expect(result.find(c => c.name === 'Deleted Unread')).toBeUndefined();
            });
        });

        describe('read filter', () => {
            it('returns only read and non-deleted contacts', () => {
                const result = filterContacts(sampleContacts, 'read');
                expect(result).toHaveLength(1);
                expect(result[0].name).toBe('Read Active');
            });

            it('excludes deleted contacts even if read', () => {
                const result = filterContacts(sampleContacts, 'read');
                expect(result.find(c => c.name === 'Deleted Read')).toBeUndefined();
            });
        });

        describe('deleted filter', () => {
            it('returns only deleted contacts', () => {
                const result = filterContacts(sampleContacts, 'deleted');
                expect(result).toHaveLength(2);
                expect(result.every(c => c.is_deleted)).toBe(true);
            });

            it('includes both read and unread deleted contacts', () => {
                const result = filterContacts(sampleContacts, 'deleted');
                expect(result.some(c => c.is_read)).toBe(true);
                expect(result.some(c => !c.is_read)).toBe(true);
            });
        });

        describe('edge cases', () => {
            it('handles empty array', () => {
                const result = filterContacts([], 'all');
                expect(result).toHaveLength(0);
            });

            it('handles unknown filter as "all"', () => {
                const result = filterContacts(sampleContacts, 'unknown');
                expect(result).toHaveLength(3);
                expect(result.every(c => !c.is_deleted)).toBe(true);
            });

            it('handles undefined filter as "all"', () => {
                const result = filterContacts(sampleContacts, undefined);
                expect(result).toHaveLength(3);
            });

            it('handles all contacts deleted', () => {
                const allDeleted = [
                    { id: 1, is_read: false, is_deleted: true },
                    { id: 2, is_read: true, is_deleted: true },
                ];
                expect(filterContacts(allDeleted, 'all')).toHaveLength(0);
                expect(filterContacts(allDeleted, 'unread')).toHaveLength(0);
                expect(filterContacts(allDeleted, 'read')).toHaveLength(0);
                expect(filterContacts(allDeleted, 'deleted')).toHaveLength(2);
            });

            it('handles all contacts unread', () => {
                const allUnread = [
                    { id: 1, is_read: false, is_deleted: false },
                    { id: 2, is_read: false, is_deleted: false },
                ];
                expect(filterContacts(allUnread, 'unread')).toHaveLength(2);
                expect(filterContacts(allUnread, 'read')).toHaveLength(0);
            });
        });
    });
});
