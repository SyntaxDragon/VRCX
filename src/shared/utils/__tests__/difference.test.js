import { describe, expect, test } from 'vitest';

import { formatDifference } from '../difference';

describe('formatDifference', () => {
    test('marks removed and added words', () => {
        const result = formatDifference('hello old world', 'hello new world');

        expect(result).toContain('<span class="x-text-removed">old</span>');
        expect(result).toContain('<span class="x-text-added">new</span>');
    });

    test('escapes bio content before adding markup', () => {
        const result = formatDifference('<old>', '<new>');

        expect(result).toContain('&lt;old&gt;');
        expect(result).toContain('&lt;new&gt;');
        expect(result).not.toContain('<old>');
        expect(result).not.toContain('<new>');
    });
});
