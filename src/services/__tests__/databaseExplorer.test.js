import { afterEach, describe, expect, test, vi } from 'vitest';

import { quoteSqlIdentifier, quoteSqlString, runReadOnlyQuery } from '../databaseExplorer';

describe('databaseExplorer', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    test('parses native read-only query results', async () => {
        const execute = vi.fn().mockResolvedValue(
            JSON.stringify({
                columns: ['id', 'name'],
                rows: [[1, 'Test']],
                truncated: false,
                maxRows: 250
            })
        );
        vi.stubGlobal('SQLite', { ExecuteReadOnlyQueryJson: execute });

        await expect(runReadOnlyQuery('SELECT * FROM test', 250)).resolves.toEqual({
            columns: ['id', 'name'],
            rows: [[1, 'Test']],
            truncated: false,
            maxRows: 250
        });
        expect(execute).toHaveBeenCalledWith('SELECT * FROM test', 250);
    });

    test('clamps the maximum row count', async () => {
        const execute = vi
            .fn()
            .mockResolvedValue(JSON.stringify({ columns: [], rows: [], truncated: false, maxRows: 5000 }));
        vi.stubGlobal('SQLite', { ExecuteReadOnlyQueryJson: execute });

        await runReadOnlyQuery('SELECT 1', 100000);
        expect(execute).toHaveBeenCalledWith('SELECT 1', 5000);
    });

    test('quotes identifiers and string values', () => {
        expect(quoteSqlIdentifier('odd"table')).toBe('"odd""table"');
        expect(quoteSqlString("it's")).toBe("'it''s'");
    });
});
