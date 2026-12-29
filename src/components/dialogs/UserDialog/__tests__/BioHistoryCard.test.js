import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    getBioHistory: vi.fn()
}));

vi.mock('../../../../services/database', () => ({
    database: {
        getBioHistory: mocks.getBioHistory
    }
}));

vi.mock('../../../../shared/utils', () => ({
    formatDateFilter: (value) => value,
    replaceBioSymbols: (value) => String(value ?? '')
}));

vi.mock('vue-i18n', () => ({
    useI18n: () => ({
        t: (key, params) => (params?.date ? `${key}: ${params.date}` : key)
    })
}));

import BioHistoryCard from '../BioHistoryCard.vue';

describe('BioHistoryCard', () => {
    beforeEach(() => {
        mocks.getBioHistory.mockReset();
    });

    test('selects the newest older bio and compares it with the current bio', async () => {
        mocks.getBioHistory.mockResolvedValue([
            {
                id: '2:current',
                bio: 'current bio',
                createdAt: '2026-02-02T00:00:00.000Z',
                previous: false
            },
            {
                id: '2:previous',
                bio: 'older bio',
                createdAt: '2026-02-02T00:00:00.000Z',
                previous: true
            }
        ]);

        const wrapper = mount(BioHistoryCard, {
            props: {
                userId: 'usr_target',
                currentBio: 'current bio',
                theme: { subtextColor: '#fff' }
            }
        });
        await flushPromises();

        expect(mocks.getBioHistory).toHaveBeenCalledWith('usr_target');
        expect(wrapper.text()).toContain('dialog.user.info.select_bio');
        expect(wrapper.find('.bio-diff').html()).toContain('x-text-removed');
        expect(wrapper.find('.bio-diff').html()).toContain('x-text-added');
        expect(wrapper.text()).not.toContain('dialog.user.info.no_cached_bios');
    });

    test('shows an empty state when the cache only contains the current bio', async () => {
        mocks.getBioHistory.mockResolvedValue([
            {
                id: '1:current',
                bio: 'current bio',
                createdAt: '2026-01-01T00:00:00.000Z',
                previous: false
            }
        ]);

        const wrapper = mount(BioHistoryCard, {
            props: {
                userId: 'usr_target',
                currentBio: 'current bio',
                theme: { subtextColor: '#fff' }
            }
        });
        await flushPromises();

        expect(wrapper.text()).toContain('dialog.user.info.no_cached_bios');
        expect(wrapper.find('.bio-diff').exists()).toBe(false);
    });
});
