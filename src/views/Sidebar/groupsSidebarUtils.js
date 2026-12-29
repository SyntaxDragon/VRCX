import { parseLocation } from '../../shared/utils';

export const GROUP_INSTANCE_SORTS = Object.freeze({
    IN_GAME: 'in-game',
    NAME: 'name',
    PLAYERS: 'players'
});

export const GROUP_INSTANCE_ACCESS_TYPES = Object.freeze({
    ALL: 'all',
    PUBLIC: 'public',
    PLUS: 'plus',
    MEMBERS: 'members'
});

export function getGroupInstanceAccessType(ref) {
    const parsed = parseLocation(ref?.instance?.location || ref?.location || '');
    return parsed.groupAccessType || GROUP_INSTANCE_ACCESS_TYPES.MEMBERS;
}

function groupName(group) {
    return String(group[0]?.group?.name || '');
}

function groupPlayerCount(group) {
    return group.reduce((total, ref) => total + (Number(ref?.instance?.userCount) || 0), 0);
}

function refMatchesSearch(ref, query) {
    if (!query) return true;
    const haystack = [
        ref?.group?.name,
        ref?.group?.shortCode,
        ref?.instance?.name,
        ref?.instance?.world?.name,
        ref?.instance?.worldName
    ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase();
    return haystack.includes(query);
}

/**
 * Filters individual instances before grouping them, then applies a deterministic group order.
 */
export function filterAndSortGroupInstances(instances, options, inGameComparator = () => 0) {
    const query = String(options?.search || '')
        .trim()
        .toLocaleLowerCase();
    const accessType = options?.accessType || GROUP_INSTANCE_ACCESS_TYPES.ALL;
    const sort = options?.sort || GROUP_INSTANCE_SORTS.IN_GAME;
    const grouped = new Map();

    for (const ref of instances || []) {
        if (!refMatchesSearch(ref, query)) continue;
        if (accessType !== GROUP_INSTANCE_ACCESS_TYPES.ALL && getGroupInstanceAccessType(ref) !== accessType) continue;
        const groupId = ref?.group?.groupId;
        if (!groupId) continue;
        if (!grouped.has(groupId)) grouped.set(groupId, []);
        grouped.get(groupId).push(ref);
    }

    const groups = [...grouped.values()];
    for (const group of groups) {
        group.sort(
            (a, b) =>
                (Number(b?.instance?.userCount) || 0) - (Number(a?.instance?.userCount) || 0) ||
                String(a?.instance?.id || '').localeCompare(String(b?.instance?.id || ''))
        );
    }

    const byName = (a, b) => groupName(a).localeCompare(groupName(b), undefined, { sensitivity: 'base' });
    if (sort === GROUP_INSTANCE_SORTS.NAME) return groups.sort(byName);
    if (sort === GROUP_INSTANCE_SORTS.PLAYERS) {
        return groups.sort((a, b) => groupPlayerCount(b) - groupPlayerCount(a) || byName(a, b));
    }
    return groups.sort((a, b) => inGameComparator(a, b) || byName(a, b));
}

/**
 * @param {Array} group - Array of group instance refs
 * @returns {string} The groupId, or empty string
 */
export function getGroupId(group) {
    return group[0]?.group?.groupId || '';
}

/**
 * @param {Array} group - Array of group instance refs
 * @param {number} index - Index of the group in the list
 * @param {object} cfg - Collapsed state config object
 * @returns {object} Row object
 */
export function buildGroupHeaderRow(group, index, cfg) {
    const groupId = getGroupId(group);
    return {
        type: 'group-header',
        key: `group-header:${groupId}`,
        groupId,
        label: group[0]?.group?.name ?? '',
        count: group.length,
        isCollapsed: Boolean(cfg[groupId]?.isCollapsed),
        headerPaddingTop: index === 0 ? '0px' : '10px'
    };
}

/**
 * @param {object} ref - Group instance ref object
 * @param {number} index - Index within the group
 * @param {string} groupId - Parent group ID
 * @param {boolean} isAgeGatedVisible - Whether age-gated instances should be visible
 * @returns {object} Row object
 */
export function buildGroupItemRow(ref, index, groupId, isAgeGatedVisible) {
    return {
        type: 'group-item',
        key: `group-item:${groupId}:${ref?.instance?.id ?? index}`,
        ownerId: ref?.instance?.ownerId ?? '',
        iconUrl: ref?.group?.iconUrl ?? '',
        name: ref?.group?.name ?? '',
        userCount: ref?.instance?.userCount ?? 0,
        capacity: ref?.instance?.capacity ?? 0,
        location: ref?.instance?.location ?? '',
        isVisible: Boolean(isAgeGatedVisible || !(ref?.ageGate || ref?.location?.includes('~ageGate')))
    };
}

/**
 * @param {object} row - Row object with type property
 * @returns {number} Estimated height in pixels
 */
export function estimateGroupRowSize(row) {
    if (!row) return 44;
    if (row.type === 'group-header') {
        return 30;
    }
    return 52;
}
