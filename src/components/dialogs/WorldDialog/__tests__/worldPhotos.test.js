import { describe, expect, test, vi } from 'vitest';

import { buildWorldPhotoItems } from '../worldPhotos';

describe('world photos', () => {
    test('deduplicates paths, skips unreadable metadata, and sorts newest first', async () => {
        const getMetadata = vi.fn(async (path) => {
            if (path === 'broken.png') throw new Error('invalid image');
            if (path === 'old.png') return JSON.stringify({ timestamp: '2026-01-01T10:00:00Z' });
            return JSON.stringify({ world: { name: 'Test World' } });
        });
        const getExtraData = vi.fn(async () => JSON.stringify({ creationDate: '2026-01-02T10:00:00Z' }));

        const rows = await buildWorldPhotoItems(
            ['old.png', 'new.png', 'old.png', 'broken.png'],
            { getMetadata, getExtraData },
            2
        );

        expect(rows.map((row) => row.filePath)).toEqual(['new.png', 'old.png']);
        expect(rows[0]).toMatchObject({ worldName: 'Test World', timestamp: Date.parse('2026-01-02T10:00:00Z') });
        expect(getMetadata).toHaveBeenCalledTimes(3);
        expect(getExtraData).toHaveBeenCalledTimes(1);
    });
});
