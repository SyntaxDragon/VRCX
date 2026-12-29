const MIN_ROW_LIMIT = 1;
const MAX_ROW_LIMIT = 5000;

/**
 * Executes a query through the native read-only SQLite connection.
 *
 * @param {string} sql
 * @param {number} [maxRows]
 * @returns {Promise<{ columns: string[]; rows: unknown[][]; truncated: boolean; maxRows: number }>}
 */
export async function runReadOnlyQuery(sql, maxRows = 500) {
    const query = String(sql ?? '').trim();
    if (!query) {
        throw new Error('Query cannot be empty.');
    }

    const limit = Math.min(MAX_ROW_LIMIT, Math.max(MIN_ROW_LIMIT, Math.trunc(Number(maxRows)) || 500));
    const response = await SQLite.ExecuteReadOnlyQueryJson(query, limit);
    const result = typeof response === 'string' ? JSON.parse(response) : response;

    if (!result || !Array.isArray(result.columns) || !Array.isArray(result.rows)) {
        throw new Error('SQLite returned an invalid query result.');
    }

    return {
        columns: result.columns.map(String),
        rows: result.rows,
        truncated: Boolean(result.truncated),
        maxRows: Number(result.maxRows) || limit
    };
}

export function quoteSqlIdentifier(value) {
    return `"${String(value).replaceAll('"', '""')}"`;
}

export function quoteSqlString(value) {
    return `'${String(value).replaceAll("'", "''")}'`;
}
