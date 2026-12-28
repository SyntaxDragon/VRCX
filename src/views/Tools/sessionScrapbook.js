const SESSION_GAP_MS = 45 * 60 * 1000;

function toEpoch(value) {
    const epoch = Date.parse(value);
    return Number.isNaN(epoch) ? 0 : epoch;
}

function getSegmentEnd(segment) {
    return toEpoch(segment.created_at) + Math.max(0, Number(segment.duration) || 0);
}

function expandEvent(event) {
    if ((event.type === 'JoinGroup' || event.type === 'LeftGroup') && Array.isArray(event.members)) {
        return event.members.map((member) => ({
            ...member,
            type: event.type === 'JoinGroup' ? 'OnPlayerJoined' : 'OnPlayerLeft'
        }));
    }
    return [event];
}

function finalizeSession(session) {
    const people = new Map();
    const media = [];
    for (const segment of session.segments) {
        for (const rawEvent of segment.events || []) {
            for (const event of expandEvent(rawEvent)) {
                if ((event.type === 'OnPlayerJoined' || event.type === 'OnPlayerLeft') && event.userId) {
                    people.set(event.userId, {
                        userId: event.userId,
                        displayName: event.displayName || event.userId,
                        isFriend: Boolean(event.isFriend),
                        isFavorite: Boolean(event.isFavorite)
                    });
                }
                if (event.type === 'VideoPlay' && (event.videoName || event.videoUrl)) {
                    media.push({
                        name: event.videoName || event.videoUrl,
                        url: event.videoUrl || '',
                        created_at: event.created_at
                    });
                }
            }
        }
    }

    return {
        ...session,
        id: `${session.start}-${session.segments[0].id}`,
        people: [...people.values()].sort((a, b) => a.displayName.localeCompare(b.displayName)),
        media
    };
}

/**
 * Groups completed location segments into play sessions. A long idle gap starts a new scrapbook entry.
 *
 * @param {object[]} segments
 * @param {number} gapMs
 */
export function buildScrapbookSessions(segments, gapMs = SESSION_GAP_MS) {
    const completed = (segments || [])
        .filter((segment) => toEpoch(segment.created_at) > 0 && Number(segment.duration) > 0)
        .sort((a, b) => toEpoch(a.created_at) - toEpoch(b.created_at));
    const sessions = [];
    let current = null;

    for (const segment of completed) {
        const start = toEpoch(segment.created_at);
        const end = getSegmentEnd(segment);
        if (!current || start - current.end > gapMs) {
            if (current) sessions.push(finalizeSession(current));
            current = { start, end, segments: [segment] };
        } else {
            current.segments.push(segment);
            current.end = Math.max(current.end, end);
        }
    }
    if (current) sessions.push(finalizeSession(current));
    return sessions.reverse();
}

function escapeMarkdown(value) {
    return String(value || '')
        .replaceAll('\\', '\\\\')
        .replaceAll('[', '\\[')
        .replaceAll(']', '\\]');
}

/** @param {object} session @param {{title?: string, notes?: string}} annotation */
export function sessionToMarkdown(session, annotation = {}) {
    const fallbackTitle = new Date(session.start).toLocaleString();
    const lines = [`# ${annotation.title?.trim() || fallbackTitle}`, ''];
    lines.push(`- Started: ${new Date(session.start).toLocaleString()}`);
    lines.push(`- Ended: ${new Date(session.end).toLocaleString()}`);
    lines.push(`- Worlds visited: ${session.segments.length}`);
    lines.push(`- People encountered: ${session.people.length}`);

    if (annotation.notes?.trim()) lines.push('', annotation.notes.trim());
    lines.push('', '## Worlds', '');
    for (const segment of session.segments) {
        lines.push(`- ${escapeMarkdown(segment.worldName || segment.worldId || segment.location || 'Unknown world')}`);
    }
    if (session.people.length) {
        lines.push('', '## People', '');
        for (const person of session.people) lines.push(`- ${escapeMarkdown(person.displayName)}`);
    }
    if (session.media.length) {
        lines.push('', '## Media', '');
        for (const item of session.media) {
            const name = escapeMarkdown(item.name);
            lines.push(item.url ? `- [${name}](${item.url})` : `- ${name}`);
        }
    }
    return `${lines.join('\n')}\n`;
}

export function isPhotoInSession(timestamp, session, paddingMs = 60_000) {
    const epoch = toEpoch(timestamp);
    return epoch > 0 && epoch >= session.start - paddingMs && epoch <= session.end + paddingMs;
}
