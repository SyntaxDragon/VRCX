import { describe, expect, test } from 'vitest';

import { buildSharedInstanceHistory, coalesceSessionsByLocation } from '../relationshipHistory';

const iso = (milliseconds) => new Date(milliseconds).toISOString();

describe('relationship history', () => {
    test('coalesces duplicate observations of the same stay', () => {
        const result = coalesceSessionsByLocation([
            { location: 'wrld_a:1', leaveAt: iso(10_000), duration: 8_000 },
            { location: 'wrld_a:1', leaveAt: iso(9_000), duration: 6_000 }
        ]);

        expect(result.get('wrld_a:1')).toEqual([{ location: 'wrld_a:1', start: 2_000, end: 10_000 }]);
    });

    test('keeps repeat visits to the same instance separate', () => {
        const result = buildSharedInstanceHistory(
            [
                { location: 'wrld_a:1', leaveAt: iso(10_000), duration: 10_000 },
                { location: 'wrld_a:1', leaveAt: iso(30_000), duration: 10_000 }
            ],
            [
                { location: 'wrld_a:1', leaveAt: iso(8_000), duration: 4_000 },
                { location: 'wrld_a:1', leaveAt: iso(28_000), duration: 4_000 }
            ]
        );

        expect(result).toEqual([
            { location: 'wrld_a:1', start: 24_000, end: 28_000, duration: 4_000 },
            { location: 'wrld_a:1', start: 4_000, end: 8_000, duration: 4_000 }
        ]);
    });

    test('excludes private placeholders and non-overlapping visits', () => {
        const result = buildSharedInstanceHistory(
            [
                { location: 'private', leaveAt: iso(10_000), duration: 5_000 },
                { location: 'wrld_a:1', leaveAt: iso(10_000), duration: 5_000 }
            ],
            [
                { location: 'private', leaveAt: iso(9_000), duration: 5_000 },
                { location: 'wrld_a:1', leaveAt: iso(20_000), duration: 5_000 }
            ]
        );

        expect(result).toEqual([]);
    });
});
