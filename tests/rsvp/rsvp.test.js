/**
 * Tests for RSVP Confirmation Message Logic
 *
 * Tests the confirmation message generation based on:
 * - "Yes" response (immediate confirmation)
 * - "Need time" response with preferred date (relative to Feb 3rd original date)
 *
 * Functions now accept config as optional parameter:
 * - When called without config, uses RSVP_DEFAULTS
 * - Tests can pass custom config to verify different scenarios
 */

import { describe, it, expect } from 'vitest';
import { calculateWaitTime, generateConfirmationMessage, getEventDate, RSVP_DEFAULTS } from '../../rsvp/rsvp-utils.js';

describe('RSVP Confirmation Messages', () => {

    describe('calculateWaitTime', () => {

        describe('Earlier dates (before Feb 3rd)', () => {

            it('returns "a day earlier" for Feb 2nd', () => {
                const result = calculateWaitTime('2026-02-02');
                expect(result.isEarlier).toBe(true);
                expect(result.message).toBe('a day earlier');
            });

            it('returns "3 days earlier" for Jan 31st', () => {
                const result = calculateWaitTime('2026-01-31');
                expect(result.isEarlier).toBe(true);
                expect(result.message).toBe('3 days earlier');
            });

            it('returns "6 days earlier" for Jan 28th', () => {
                const result = calculateWaitTime('2026-01-28');
                expect(result.isEarlier).toBe(true);
                expect(result.message).toBe('6 days earlier');
            });

            it('returns "even sooner" for 7+ days earlier (Jan 27th)', () => {
                const result = calculateWaitTime('2026-01-27');
                expect(result.isEarlier).toBe(true);
                expect(result.message).toBe('even sooner');
            });

            it('returns "even sooner" for Jan 20th', () => {
                const result = calculateWaitTime('2026-01-20');
                expect(result.isEarlier).toBe(true);
                expect(result.message).toBe('even sooner');
            });
        });

        describe('Same day or later dates', () => {

            it('returns "a bit longer" for same day (Feb 3rd)', () => {
                const result = calculateWaitTime('2026-02-03');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('a bit longer');
            });

            it('returns "one more day" for Feb 4th', () => {
                const result = calculateWaitTime('2026-02-04');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('one more day');
            });

            it('returns "5 more days" for Feb 8th', () => {
                const result = calculateWaitTime('2026-02-08');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('5 more days');
            });

            it('returns "one more week" for 7-9 days later (Feb 10th)', () => {
                const result = calculateWaitTime('2026-02-10');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('one more week');
            });

            it('returns "another week or so" for 10-13 days later (Feb 13th)', () => {
                const result = calculateWaitTime('2026-02-13');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('another week or so');
            });

            it('returns "two more weeks" for 14-17 days later (Feb 17th)', () => {
                const result = calculateWaitTime('2026-02-17');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('two more weeks');
            });

            it('returns "three more weeks" for 18-23 days later (Feb 21st)', () => {
                const result = calculateWaitTime('2026-02-21');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('three more weeks');
            });

            it('returns "a few more weeks" for 24+ days later (Feb 28th)', () => {
                const result = calculateWaitTime('2026-02-28');
                expect(result.isEarlier).toBe(false);
                expect(result.message).toBe('a few more weeks');
            });
        });

        describe('Boundary conditions', () => {

            it('handles exactly 7 days earlier (Jan 27th) as "even sooner"', () => {
                const result = calculateWaitTime('2026-01-27');
                expect(result.message).toBe('even sooner');
            });

            it('handles exactly 6 days earlier (Jan 28th) as "6 days earlier"', () => {
                const result = calculateWaitTime('2026-01-28');
                expect(result.message).toBe('6 days earlier');
            });

            it('handles exactly 7 days later (Feb 10th) as "one more week"', () => {
                const result = calculateWaitTime('2026-02-10');
                expect(result.message).toBe('one more week');
            });

            it('handles exactly 10 days later (Feb 13th) as "another week or so"', () => {
                const result = calculateWaitTime('2026-02-13');
                expect(result.message).toBe('another week or so');
            });

            it('handles exactly 14 days later (Feb 17th) as "two more weeks"', () => {
                const result = calculateWaitTime('2026-02-17');
                expect(result.message).toBe('two more weeks');
            });

            it('handles exactly 18 days later (Feb 21st) as "three more weeks"', () => {
                const result = calculateWaitTime('2026-02-21');
                expect(result.message).toBe('three more weeks');
            });

            it('handles exactly 24 days later (Feb 27th) as "a few more weeks"', () => {
                const result = calculateWaitTime('2026-02-27');
                expect(result.message).toBe('a few more weeks');
            });
        });
    });

    describe('generateConfirmationMessage', () => {

        describe('"Yes" response', () => {

            it('returns no take-backs message for yes response', () => {
                const message = generateConfirmationMessage(true);
                expect(message).toContain('No take-backs');
                expect(message).toContain('See you soon, love');
            });

            it('ignores preferredDateStr when isYes is true', () => {
                const message = generateConfirmationMessage(true, '2026-02-10');
                expect(message).toContain('No take-backs');
                expect(message).not.toContain('waited');
            });
        });

        describe('"Need time" response - earlier dates', () => {

            it('returns excitement message for earlier arrival', () => {
                const message = generateConfirmationMessage(false, '2026-02-02');
                expect(message).toContain('a day earlier');
                expect(message).toContain("You're not messing with me?");
                expect(message).toContain('See you soon, love');
            });

            it('returns correct message for several days earlier', () => {
                const message = generateConfirmationMessage(false, '2026-01-30');
                expect(message).toContain('4 days earlier');
                expect(message).toContain("You're not messing with me?");
            });

            it('returns "even sooner" for week+ earlier', () => {
                const message = generateConfirmationMessage(false, '2026-01-20');
                expect(message).toContain('even sooner');
            });
        });

        describe('"Need time" response - same day or later', () => {

            it('returns patience message for same day', () => {
                const message = generateConfirmationMessage(false, '2026-02-03');
                expect(message).toContain("I've waited 5 months");
                expect(message).toContain('a bit longer');
            });

            it('returns patience message for later date', () => {
                const message = generateConfirmationMessage(false, '2026-02-10');
                expect(message).toContain("I've waited 5 months");
                expect(message).toContain('one more week');
            });

            it('includes logistics message for any need_time response', () => {
                const message = generateConfirmationMessage(false, '2026-02-15');
                expect(message).toContain("I'll be in touch with logistics");
            });
        });
    });

    describe('getEventDate', () => {

        it('returns Feb 3rd, 2026 from default config', () => {
            expect(getEventDate()).toBe('2026-02-03');
        });

        it('returns event date from custom config', () => {
            const customConfig = { eventDate: '2026-03-15' };
            expect(getEventDate(customConfig)).toBe('2026-03-15');
        });
    });

    describe('custom config support', () => {

        it('calculateWaitTime uses custom event date', () => {
            // Custom config with event date of March 15
            const customConfig = {
                eventDate: '2026-03-15',
                messages: RSVP_DEFAULTS.messages
            };

            // March 14 is 1 day earlier than March 15
            const result = calculateWaitTime('2026-03-14', customConfig);
            expect(result.isEarlier).toBe(true);
            expect(result.message).toBe('a day earlier');
        });

        it('generateConfirmationMessage uses custom messages', () => {
            const customConfig = {
                eventDate: '2026-02-03',
                messages: {
                    ...RSVP_DEFAULTS.messages,
                    yesResponse: 'Custom yes response!'
                }
            };

            const message = generateConfirmationMessage(true, null, customConfig);
            expect(message).toBe('Custom yes response!');
        });
    });
});
