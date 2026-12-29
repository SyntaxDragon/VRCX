const DEFAULT_CONCURRENCY = 4;

function parseJson(value, fallback = {}) {
    if (typeof value !== 'string') return value ?? fallback;
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

async function mapLimited(items, mapper, limit = DEFAULT_CONCURRENCY) {
    const results = new Array(items.length);
    let cursor = 0;

    async function worker() {
        while (cursor < items.length) {
            const index = cursor++;
            results[index] = await mapper(items[index]);
        }
    }

    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
}

/**
 * Loads screenshot metadata with bounded concurrency and returns newest-first photo rows.
 * Invalid or unreadable screenshots are ignored without failing the whole world gallery.
 */
export async function buildWorldPhotoItems(
    filePaths,
    { getMetadata, getExtraData },
    concurrency = DEFAULT_CONCURRENCY
) {
    const uniquePaths = [...new Set((filePaths || []).filter(Boolean))];
    const rows = await mapLimited(
        uniquePaths,
        async (filePath) => {
            try {
                const metadata = parseJson(await getMetadata(filePath));
                let timestamp = metadata.timestamp || '';
                if (!timestamp) {
                    const extra = parseJson(await getExtraData(filePath));
                    timestamp = extra.creationDate || '';
                }
                const epoch = Date.parse(timestamp);
                return {
                    filePath,
                    timestamp: Number.isFinite(epoch) ? epoch : 0,
                    worldName: metadata.world?.name || ''
                };
            } catch {
                return null;
            }
        },
        concurrency
    );

    return rows.filter(Boolean).sort((a, b) => b.timestamp - a.timestamp || a.filePath.localeCompare(b.filePath));
}
