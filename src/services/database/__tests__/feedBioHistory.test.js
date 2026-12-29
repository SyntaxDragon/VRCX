import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    execute: vi.fn()
}));

vi.mock('../../sqlite.js', () => ({
    default: {
        execute: mocks.execute,
        executeInsert: vi.fn(),
        executeNonQuery: vi.fn()
    }
}));
vi.mock('../index.js', () => ({
    dbVars: {
        maxTableSize: 500,
        searchTableSize: 5000,
        userPrefix: 'usr'
    }
}));

import { feed } from '../feed.js';

describe('feed.getBioHistory', () => {
    beforeEach(() => {
        mocks.execute.mockReset();
    });

    test('returns unique cached bio versions newest first', async () => {
        mocks.execute.mockImplementation(async (callback) => {
            callback([2, '2026-02-02T00:00:00.000Z', 'new bio', 'old bio']);
            callback([1, '2026-01-01T00:00:00.000Z', 'old bio', 'first bio']);
        });

        const result = await feed.getBioHistory('usr_target');

        expect(result).toEqual([
            {
                id: '2:current',
                bio: 'new bio',
                createdAt: '2026-02-02T00:00:00.000Z',
                previous: false
            },
            {
                id: '2:previous',
                bio: 'old bio',
                createdAt: '2026-02-02T00:00:00.000Z',
                previous: true
            },
            {
                id: '1:previous',
                bio: 'first bio',
                createdAt: '2026-01-01T00:00:00.000Z',
                previous: true
            }
        ]);
        expect(mocks.execute.mock.calls[0][1]).toContain('WHERE user_id = @user_id');
        expect(mocks.execute.mock.calls[0][2]).toEqual({
            '@user_id': 'usr_target',
            '@limit': 100
        });
    });

    test('does not query without a user id', async () => {
        await expect(feed.getBioHistory('')).resolves.toEqual([]);
        expect(mocks.execute).not.toHaveBeenCalled();
    });
});
