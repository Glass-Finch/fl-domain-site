/**
 * Tests for Admin Config Editor Module (admin/config-editor.js)
 *
 * Tests pure utility functions: getNestedValue, setNestedValue
 */
import { describe, it, expect } from 'vitest';
import { getNestedValue, setNestedValue } from '../../admin/config-editor.js';

describe('Config Editor Utils', () => {
    describe('getNestedValue', () => {
        it('gets simple property', () => {
            const obj = { name: 'Frank' };
            expect(getNestedValue(obj, 'name')).toBe('Frank');
        });

        it('gets nested property with dot notation', () => {
            const obj = { hero: { name: 'Frank', headline: 'Hello' } };
            expect(getNestedValue(obj, 'hero.name')).toBe('Frank');
            expect(getNestedValue(obj, 'hero.headline')).toBe('Hello');
        });

        it('gets deeply nested property', () => {
            const obj = { seo: { og: { title: 'OG Title' } } };
            expect(getNestedValue(obj, 'seo.og.title')).toBe('OG Title');
        });

        it('returns undefined for non-existent path', () => {
            const obj = { hero: { name: 'Frank' } };
            expect(getNestedValue(obj, 'hero.missing')).toBeUndefined();
            expect(getNestedValue(obj, 'missing.deep.path')).toBeUndefined();
        });

        it('handles empty object', () => {
            expect(getNestedValue({}, 'any.path')).toBeUndefined();
        });

        it('handles null/undefined gracefully', () => {
            const obj = { hero: null };
            expect(getNestedValue(obj, 'hero.name')).toBeUndefined();
        });

        it('gets array values', () => {
            const obj = { skills: { items: ['JS', 'Python'] } };
            expect(getNestedValue(obj, 'skills.items')).toEqual(['JS', 'Python']);
        });
    });

    describe('setNestedValue', () => {
        it('sets simple property', () => {
            const obj = {};
            setNestedValue(obj, 'name', 'Frank');
            expect(obj.name).toBe('Frank');
        });

        it('sets nested property with dot notation', () => {
            const obj = { hero: {} };
            setNestedValue(obj, 'hero.name', 'Frank');
            expect(obj.hero.name).toBe('Frank');
        });

        it('creates intermediate objects if missing', () => {
            const obj = {};
            setNestedValue(obj, 'hero.name', 'Frank');
            expect(obj.hero).toBeDefined();
            expect(obj.hero.name).toBe('Frank');
        });

        it('sets deeply nested value', () => {
            const obj = {};
            setNestedValue(obj, 'seo.og.title', 'OG Title');
            expect(obj.seo.og.title).toBe('OG Title');
        });

        it('overwrites existing value', () => {
            const obj = { hero: { name: 'Old' } };
            setNestedValue(obj, 'hero.name', 'New');
            expect(obj.hero.name).toBe('New');
        });

        it('preserves sibling properties', () => {
            const obj = { hero: { name: 'Frank', headline: 'Hello' } };
            setNestedValue(obj, 'hero.name', 'Updated');
            expect(obj.hero.name).toBe('Updated');
            expect(obj.hero.headline).toBe('Hello');
        });

        it('sets array value', () => {
            const obj = { skills: {} };
            setNestedValue(obj, 'skills.items', ['JS', 'Python']);
            expect(obj.skills.items).toEqual(['JS', 'Python']);
        });

        it('sets null value', () => {
            const obj = { hero: { name: 'Frank' } };
            setNestedValue(obj, 'hero.name', null);
            expect(obj.hero.name).toBeNull();
        });

        it('sets empty string', () => {
            const obj = { hero: { name: 'Frank' } };
            setNestedValue(obj, 'hero.name', '');
            expect(obj.hero.name).toBe('');
        });
    });
});
