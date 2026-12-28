import { describe, expect, test } from 'vitest';

import { analyzeCrashIncidents, CRASH_INCIDENT_PREFIX, isCrashIncidentEvent } from '../crashInvestigator';

const at = (seconds) => new Date(Date.UTC(2026, 0, 1, 12, 0, seconds)).toISOString();

describe('crashInvestigator', () => {
    test('correlates warnings and context without naming joined users', () => {
        const incidents = analyzeCrashIncidents([
            { created_at: at(0), type: 'Location', location: 'wrld_test:1', worldName: 'Test World' },
            { created_at: at(10), type: 'OnPlayerJoined', displayName: 'Someone' },
            { created_at: at(20), type: 'Event', data: 'Out of memory while allocating a texture' },
            { created_at: at(30), type: 'Event', data: CRASH_INCIDENT_PREFIX }
        ]);

        expect(incidents).toHaveLength(1);
        expect(incidents[0]).toMatchObject({ confidence: 'high', worldName: 'Test World' });
        expect(incidents[0].evidence).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ kind: 'warning', category: 'memory' }),
                expect.objectContaining({ kind: 'join-activity', count: 1 })
            ])
        );
        expect(JSON.stringify(incidents[0])).not.toContain('Someone');
    });

    test('detects a resource burst as medium-confidence temporal evidence', () => {
        const rows = Array.from({ length: 12 }, (_, index) => ({
            created_at: at(index),
            type: index % 2 ? 'ImageLoad' : 'StringLoad',
            resourceUrl: `https://example.com/${index}`
        }));
        rows.push({ created_at: at(20), type: 'Event', data: CRASH_INCIDENT_PREFIX });

        const [incident] = analyzeCrashIncidents(rows);
        expect(incident.confidence).toBe('medium');
        expect(incident.evidence).toContainEqual(expect.objectContaining({ kind: 'resource-burst', count: 12 }));
    });

    test('merges the legacy restart entry with a nearby incident marker', () => {
        const incidents = analyzeCrashIncidents([
            { created_at: at(20), type: 'Event', data: CRASH_INCIDENT_PREFIX },
            { created_at: at(25), type: 'Event', data: 'VRChat crashed, attempting to rejoin last instance' }
        ]);

        expect(incidents).toHaveLength(1);
        expect(isCrashIncidentEvent({ type: 'Event', data: 'ordinary event' })).toBe(false);
    });
});
