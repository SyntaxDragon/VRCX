import { describe, expect, test } from 'vitest';

import {
    filterAndSortGroupInstances,
    getGroupInstanceAccessType,
    GROUP_INSTANCE_ACCESS_TYPES,
    GROUP_INSTANCE_SORTS
} from '../groupsSidebarUtils';

function instance(groupId, groupName, id, userCount, accessType, worldName = '') {
    return {
        group: { groupId, name: groupName },
        instance: {
            id,
            userCount,
            worldName,
            location: `wrld_test:${id}~group(${groupId})~groupAccessType(${accessType})`
        }
    };
}

const instances = [
    instance('grp_b', 'Beta', 'one', 2, 'members', 'Quiet Room'),
    instance('grp_a', 'Alpha', 'two', 4, 'public', 'Club World'),
    instance('grp_a', 'Alpha', 'three', 8, 'plus', 'Club World')
];

describe('group instance filters', () => {
    test('filters individual instances by access type', () => {
        const groups = filterAndSortGroupInstances(instances, {
            accessType: GROUP_INSTANCE_ACCESS_TYPES.PUBLIC,
            sort: GROUP_INSTANCE_SORTS.NAME
        });

        expect(groups).toHaveLength(1);
        expect(groups[0].map((ref) => ref.instance.id)).toEqual(['two']);
        expect(getGroupInstanceAccessType(groups[0][0])).toBe('public');
    });

    test('searches group and world names', () => {
        const groups = filterAndSortGroupInstances(instances, {
            search: 'quiet',
            accessType: GROUP_INSTANCE_ACCESS_TYPES.ALL,
            sort: GROUP_INSTANCE_SORTS.NAME
        });

        expect(groups.map((group) => group[0].group.name)).toEqual(['Beta']);
    });

    test('sorts groups by total population and instances by population', () => {
        const groups = filterAndSortGroupInstances(instances, {
            accessType: GROUP_INSTANCE_ACCESS_TYPES.ALL,
            sort: GROUP_INSTANCE_SORTS.PLAYERS
        });

        expect(groups.map((group) => group[0].group.name)).toEqual(['Alpha', 'Beta']);
        expect(groups[0].map((ref) => ref.instance.id)).toEqual(['three', 'two']);
    });

    test('preserves in-game priority with alphabetical fallback', () => {
        const groups = filterAndSortGroupInstances(
            instances,
            { accessType: GROUP_INSTANCE_ACCESS_TYPES.ALL, sort: GROUP_INSTANCE_SORTS.IN_GAME },
            (a, b) => (a[0].group.name === 'Beta' ? -1 : b[0].group.name === 'Beta' ? 1 : 0)
        );

        expect(groups.map((group) => group[0].group.name)).toEqual(['Beta', 'Alpha']);
    });
});
