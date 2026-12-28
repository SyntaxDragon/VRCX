import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    execute: vi.fn()
}));

vi.mock('../../sqlite.js', () => ({
    default: {
        execute: mocks.execute,
        executeNonQuery: vi.fn()
    }
}));
vi.mock('../index.js', () => ({
    dbVars: {
        maxTableSize: 500,
        userPrefix: ''
    }
}));

import { gameLog } from '../gameLog.js';

describe('gameLog.getMyTopWorlds', () => {
    beforeEach(() => {
        mocks.execute.mockReset();
    });

    test('adds an exclude clause when a home world id is provided', async () => {
        mocks.execute.mockImplementation(async (callback, _sql, _params) => {
            callback(['wrld_1', 'World One', 3, 9000]);
            return undefined;
        });

        const result = await gameLog.getMyTopWorlds(30, 5, 'time', 'wrld_home');

        expect(result).toEqual([
            {
                worldId: 'wrld_1',
                worldName: 'World One',
                visitCount: 3,
                totalTime: 9000
            }
        ]);
        expect(mocks.execute).toHaveBeenCalledTimes(1);
        expect(mocks.execute.mock.calls[0][1]).toContain('AND world_id != @excludeWorldId');
        expect(mocks.execute.mock.calls[0][2]).toMatchObject({
            '@limit': 5,
            '@daysOffset': '-30 days',
            '@excludeWorldId': 'wrld_home'
        });
    });
});

describe('gameLog.getCrashInvestigatorRows', () => {
    beforeEach(() => {
        mocks.execute.mockReset();
    });

    test('loads the four local evidence sources with a bounded date range', async () => {
        mocks.execute.mockImplementation(async (callback, sql) => {
            if (sql.includes('gamelog_location')) callback([1, '2026-01-01T00:00:00Z', 'wrld_1:1', 'wrld_1', 'World']);
            if (sql.includes('gamelog_join_leave'))
                callback([2, '2026-01-01T00:01:00Z', 'OnPlayerJoined', 'User', 'wrld_1:1']);
            if (sql.includes('gamelog_event')) callback([3, '2026-01-01T00:02:00Z', 'warning']);
            if (sql.includes('gamelog_resource_load'))
                callback([4, '2026-01-01T00:03:00Z', 'https://example.com', 'ImageLoad', 'wrld_1:1']);
        });

        const result = await gameLog.getCrashInvestigatorRows(999);

        expect(result.map((row) => row.type)).toEqual(['Location', 'OnPlayerJoined', 'Event', 'ImageLoad']);
        expect(mocks.execute).toHaveBeenCalledTimes(4);
        expect(mocks.execute.mock.calls[0][2]).toMatchObject({ '@daysOffset': '-365 days', '@limit': 5000 });
    });
});
