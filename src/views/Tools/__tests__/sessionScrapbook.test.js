import { describe, expect, test } from 'vitest';

import { buildScrapbookSessions, isPhotoInSession, sessionToMarkdown } from '../sessionScrapbook';

function segment(id, createdAt, duration, worldName, events = []) {
    return { id, created_at: createdAt, duration, worldName, worldId: `wrld_${id}`, events };
}

describe('session scrapbook model', () => {
    test('groups adjacent completed worlds and excludes the active segment', () => {
        const sessions = buildScrapbookSessions([
            segment(3, '2026-01-01T14:00:00Z', null, 'Still playing'),
            segment(2, '2026-01-01T12:35:00Z', 600_000, 'World B'),
            segment(1, '2026-01-01T12:00:00Z', 1_800_000, 'World A'),
            segment(0, '2025-12-30T10:00:00Z', 600_000, 'Older world')
        ]);

        expect(sessions).toHaveLength(2);
        expect(sessions[0].segments.map((item) => item.worldName)).toEqual(['World A', 'World B']);
        expect(sessions.flatMap((item) => item.segments)).not.toContainEqual(expect.objectContaining({ id: 3 }));
    });

    test('deduplicates people and collects media from aggregate events', () => {
        const [session] = buildScrapbookSessions([
            segment(1, '2026-01-01T12:00:00Z', 600_000, 'World', [
                { type: 'JoinGroup', members: [{ userId: 'usr_1', displayName: 'A' }] },
                { type: 'OnPlayerLeft', userId: 'usr_1', displayName: 'A' },
                { type: 'VideoPlay', videoName: 'Song', videoUrl: 'https://example.com/song' }
            ])
        ]);

        expect(session.people).toEqual([expect.objectContaining({ userId: 'usr_1', displayName: 'A' })]);
        expect(session.media).toEqual([expect.objectContaining({ name: 'Song' })]);
    });

    test('exports user annotations and timeline as markdown', () => {
        const [session] = buildScrapbookSessions([segment(1, '2026-01-01T12:00:00Z', 600_000, 'World [One]')]);
        const markdown = sessionToMarkdown(session, { title: 'Great night', notes: 'Met some friends.' });

        expect(markdown).toContain('# Great night');
        expect(markdown).toContain('Met some friends.');
        expect(markdown).toContain('World \\[One\\]');
    });

    test('matches photos within the session with capture-time padding', () => {
        const session = { start: Date.parse('2026-01-01T12:00:00Z'), end: Date.parse('2026-01-01T13:00:00Z') };
        expect(isPhotoInSession('2026-01-01T12:30:00Z', session)).toBe(true);
        expect(isPhotoInSession('2026-01-01T14:00:00Z', session)).toBe(false);
    });
});
