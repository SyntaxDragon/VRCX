const EXCLUDED_LOCATIONS = new Set(['', 'offline', 'traveling', 'private', 'private:private']);

function normalizeSession(session) {
    const location = String(session?.location || '');
    const duration = Number(session?.duration);
    const end = new Date(session?.leaveAt).getTime();

    if (EXCLUDED_LOCATIONS.has(location) || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(end)) {
        return null;
    }

    return {
        location,
        start: end - duration,
        end
    };
}

/**
 * Normalize and coalesce overlapping records for one user. The same stay can be
 * recorded by both the game log and the friend feed, so overlapping intervals
 * are treated as duplicate observations of one visit.
 *
 * @param {{ location: string; leaveAt: string; duration: number }[]} sessions
 * @returns {Map<string, { location: string; start: number; end: number }[]>}
 */
function coalesceSessionsByLocation(sessions) {
    const byLocation = new Map();

    for (const session of sessions || []) {
        const normalized = normalizeSession(session);
        if (!normalized) continue;
        if (!byLocation.has(normalized.location)) byLocation.set(normalized.location, []);
        byLocation.get(normalized.location).push(normalized);
    }

    for (const [location, entries] of byLocation) {
        entries.sort((a, b) => a.start - b.start || a.end - b.end);
        const merged = [];
        for (const entry of entries) {
            const previous = merged.at(-1);
            if (previous && entry.start <= previous.end) {
                previous.end = Math.max(previous.end, entry.end);
            } else {
                merged.push({ ...entry });
            }
        }
        byLocation.set(location, merged);
    }

    return byLocation;
}

/**
 * Find distinct periods where both users were observed in the same instance.
 * Repeat visits to the same instance remain separate sessions.
 *
 * @param {{ location: string; leaveAt: string; duration: number }[]} sessionsA
 * @param {{ location: string; leaveAt: string; duration: number }[]} sessionsB
 * @returns {{ location: string; start: number; end: number; duration: number }[]}
 */
function buildSharedInstanceHistory(sessionsA, sessionsB) {
    const byLocationA = coalesceSessionsByLocation(sessionsA);
    const byLocationB = coalesceSessionsByLocation(sessionsB);
    const overlaps = [];

    for (const [location, entriesA] of byLocationA) {
        const entriesB = byLocationB.get(location);
        if (!entriesB) continue;

        let aIndex = 0;
        let bIndex = 0;
        while (aIndex < entriesA.length && bIndex < entriesB.length) {
            const a = entriesA[aIndex];
            const b = entriesB[bIndex];
            const start = Math.max(a.start, b.start);
            const end = Math.min(a.end, b.end);

            if (end > start) {
                const previous = overlaps.at(-1);
                if (previous?.location === location && start <= previous.end) {
                    previous.end = Math.max(previous.end, end);
                    previous.duration = previous.end - previous.start;
                } else {
                    overlaps.push({ location, start, end, duration: end - start });
                }
            }

            if (a.end <= b.end) aIndex += 1;
            if (b.end <= a.end) bIndex += 1;
        }
    }

    return overlaps.sort((a, b) => b.start - a.start);
}

export { buildSharedInstanceHistory, coalesceSessionsByLocation };
