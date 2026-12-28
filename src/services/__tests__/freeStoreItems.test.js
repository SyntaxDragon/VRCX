import { describe, expect, test, vi } from 'vitest';

import { claimFreeStoreListings, selectFreeStoreListings, shouldCheckFreeStoreItems } from '../freeStoreItems';

function listing(id, overrides = {}) {
    return { id, active: true, priceTokens: 0, productIds: [`prod_${id}`], ...overrides };
}

describe('free store items', () => {
    test('checks only while signed in with notifications or automatic claiming enabled', () => {
        expect(
            shouldCheckFreeStoreItems({ isLoggedIn: true, notificationEnabled: false, autoClaimEnabled: false })
        ).toBe(false);
        expect(
            shouldCheckFreeStoreItems({ isLoggedIn: false, notificationEnabled: true, autoClaimEnabled: true })
        ).toBe(false);
        expect(
            shouldCheckFreeStoreItems({ isLoggedIn: true, notificationEnabled: false, autoClaimEnabled: true })
        ).toBe(true);
    });

    test('selects active zero-price unowned listings and keeps only the containing bundle', () => {
        const child = listing('child', { productIds: ['prod_1'] });
        const bundle = listing('bundle', { productIds: ['prod_1', 'prod_2'] });
        const result = selectFreeStoreListings({
            shelves: [
                {
                    listings: [
                        child,
                        bundle,
                        listing('paid', { priceTokens: 100 }),
                        listing('inactive', { active: false }),
                        listing('owned'),
                        listing('failed'),
                        listing('shown')
                    ]
                }
            ],
            getEffectivePrice: (item) => item.priceTokens,
            isOwned: (item) => item.id === 'owned',
            failedListingIds: new Set(['failed']),
            shownListingIds: new Set(['shown']),
            excludeShown: true
        });

        expect(result.map((item) => item.id)).toEqual(['bundle']);
    });

    test('deduplicates claims and reports partial failures', async () => {
        const purchase = vi.fn(async ({ listingId }) => {
            if (listingId === 'bad') throw new Error('unavailable');
        });
        const result = await claimFreeStoreListings([listing('good'), listing('good'), listing('bad')], purchase);

        expect(result).toEqual({ claimed: 1, failedListingIds: ['bad'] });
        expect(purchase).toHaveBeenCalledTimes(2);
    });

    test('shares an in-progress claim between concurrent callers', async () => {
        let release;
        const blocked = new Promise((resolve) => {
            release = resolve;
        });
        const purchase = vi.fn(() => blocked);
        const first = claimFreeStoreListings([listing('one')], purchase);
        const second = claimFreeStoreListings([listing('one')], purchase);

        expect(second).toBe(first);
        expect(purchase).toHaveBeenCalledTimes(1);
        release();
        await expect(first).resolves.toEqual({ claimed: 1, failedListingIds: [] });
    });
});
