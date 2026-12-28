export const CRASH_INCIDENT_PREFIX = '[Crash Investigator] Abnormal VRChat termination';

const LEGACY_CRASH_MESSAGE = 'VRChat crashed, attempting to rejoin last instance';
const DEFAULT_EVIDENCE_WINDOW_MS = 10 * 60 * 1000;
const INCIDENT_MERGE_WINDOW_MS = 2 * 60 * 1000;

const MEMORY_WARNING = /out of memory|low memory|allocation failed|could not allocate|memory pressure/i;
const GRAPHICS_WARNING =
    /shader keyword|device removed|graphics device|d3d\d*.*(?:error|failed)|gpu.*(?:error|failed)/i;
const PERFORMANCE_WARNING = /performance|timed? out|failed to load|assetbundle.*(?:error|failed)/i;

function timestamp(row) {
    const value = Date.parse(row.created_at);
    return Number.isFinite(value) ? value : 0;
}

export function isCrashIncidentEvent(row) {
    if (row?.type !== 'Event' || typeof row.data !== 'string') {
        return false;
    }
    return row.data.startsWith(CRASH_INCIDENT_PREFIX) || row.data === LEGACY_CRASH_MESSAGE;
}

function classifyWarning(row) {
    if (row.type !== 'Event' || !row.data || isCrashIncidentEvent(row)) {
        return null;
    }
    if (MEMORY_WARNING.test(row.data)) {
        return { category: 'memory', strength: 'high', message: row.data };
    }
    if (GRAPHICS_WARNING.test(row.data)) {
        return { category: 'graphics', strength: 'medium', message: row.data };
    }
    if (PERFORMANCE_WARNING.test(row.data)) {
        return { category: 'performance', strength: 'low', message: row.data };
    }
    return null;
}

function mergeCrashMarkers(rows) {
    const markers = rows.filter(isCrashIncidentEvent).sort((a, b) => timestamp(a) - timestamp(b));
    return markers.filter((marker, index) => {
        if (index === 0) return true;
        return timestamp(marker) - timestamp(markers[index - 1]) > INCIDENT_MERGE_WINDOW_MS;
    });
}

function findLocation(rows, crashAt) {
    for (let index = rows.length - 1; index >= 0; index -= 1) {
        const row = rows[index];
        if (row.type === 'Location' && timestamp(row) <= crashAt && crashAt - timestamp(row) <= 8 * 60 * 60 * 1000) {
            return row;
        }
    }
    return null;
}

/**
 * Builds neutral, evidence-based crash incident summaries from local GameLog rows.
 * Findings describe temporal correlation only; they never assign causation.
 */
export function analyzeCrashIncidents(rows, options = {}) {
    const evidenceWindowMs = options.evidenceWindowMs ?? DEFAULT_EVIDENCE_WINDOW_MS;
    const sortedRows = [...(rows || [])]
        .filter((row) => timestamp(row) > 0)
        .sort((a, b) => timestamp(a) - timestamp(b));

    return mergeCrashMarkers(sortedRows)
        .map((marker) => {
            const crashAt = timestamp(marker);
            const windowStart = crashAt - evidenceWindowMs;
            const nearby = sortedRows.filter((row) => {
                const at = timestamp(row);
                return at >= windowStart && at <= crashAt && row !== marker && !isCrashIncidentEvent(row);
            });
            const warnings = nearby
                .map((row) => ({ row, warning: classifyWarning(row) }))
                .filter(({ warning }) => warning);
            const resources = nearby.filter((row) => row.type === 'StringLoad' || row.type === 'ImageLoad');
            const recentResources = resources.filter((row) => crashAt - timestamp(row) <= 60 * 1000);
            const joins = nearby.filter((row) => row.type === 'OnPlayerJoined');
            const location = findLocation(sortedRows, crashAt);

            /** @type {Record<string, any>[]} */
            const evidence = warnings.map(({ row, warning }) => ({
                kind: 'warning',
                at: row.created_at,
                strength: warning.strength,
                category: warning.category,
                message: warning.message
            }));

            if (recentResources.length >= 10) {
                evidence.push({
                    kind: 'resource-burst',
                    at: recentResources[0].created_at,
                    strength: 'medium',
                    count: recentResources.length,
                    windowSeconds: 60
                });
            }
            if (location && crashAt - timestamp(location) <= evidenceWindowMs) {
                evidence.push({
                    kind: 'world-change',
                    at: location.created_at,
                    strength: 'context',
                    worldName: location.worldName,
                    location: location.location
                });
            }
            if (joins.length > 0) {
                evidence.push({
                    kind: 'join-activity',
                    at: joins[0].created_at,
                    strength: 'context',
                    count: joins.length
                });
            }

            let confidence = 'low';
            if (evidence.some((item) => item.strength === 'high')) {
                confidence = 'high';
            } else if (evidence.some((item) => item.strength === 'medium')) {
                confidence = 'medium';
            }

            return {
                id: `${marker.created_at}-${marker.rowId ?? 'event'}`,
                createdAt: marker.created_at,
                confidence,
                location: location?.location || '',
                worldName: location?.worldName || '',
                evidence: evidence.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
                counts: {
                    warnings: warnings.length,
                    resources: resources.length,
                    joins: joins.length
                }
            };
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
