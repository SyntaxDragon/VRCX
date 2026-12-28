let activeClaim = null;

export function shouldCheckFreeStoreItems({ isLoggedIn, notificationEnabled, autoClaimEnabled }) {
    return Boolean(isLoggedIn && (notificationEnabled || autoClaimEnabled));
}

/**
 * Claims each distinct free listing once. Concurrent callers share the same run so
 * the manual dialog and background checker cannot purchase the same listing twice.
 *
 * @param {object[]} listings
 * @param {(params: { listingId: string; totalPrice: number; quantity: number }) => Promise<unknown>} purchaseListing
 */
export function claimFreeStoreListings(listings, purchaseListing) {
    if (activeClaim) {
        return activeClaim;
    }

    const uniqueListings = [
        ...new Map((listings || []).filter((item) => item?.id).map((item) => [item.id, item])).values()
    ];
    activeClaim = (async () => {
        let claimed = 0;
        const failedListingIds = [];
        for (const listing of uniqueListings) {
            try {
                await purchaseListing({ listingId: listing.id, totalPrice: 0, quantity: 1 });
                claimed += 1;
            } catch (error) {
                console.error('Error claiming free store item:', error);
                failedListingIds.push(listing.id);
            }
        }
        return { claimed, failedListingIds };
    })().finally(() => {
        activeClaim = null;
    });
    return activeClaim;
}

function isListingInBundle(listing, listings) {
    const productIds = listing.productIds ?? [];
    if (productIds.length === 0) return false;
    for (const other of listings.values()) {
        const bundleProductIds = other.productIds ?? [];
        if (
            other.id !== listing.id &&
            bundleProductIds.length > productIds.length &&
            productIds.every((id) => bundleProductIds.includes(id))
        ) {
            return true;
        }
    }
    return false;
}

/**
 * Applies the same conservative eligibility rules to manual notifications and
 * automatic claiming. A zero effective price is required at the time of the check.
 *
 * @param {object} options
 * @param {object[]} options.shelves
 * @param {(listing: object) => number} options.getEffectivePrice
 * @param {(listing: object) => boolean} options.isOwned
 * @param {Set<string>} options.failedListingIds
 * @param {Set<string>} [options.shownListingIds]
 * @param {boolean} [options.excludeShown]
 */
export function selectFreeStoreListings({
    shelves,
    getEffectivePrice,
    isOwned,
    failedListingIds,
    shownListingIds = new Set(),
    excludeShown = false
}) {
    const candidates = new Map();
    for (const shelf of shelves || []) {
        for (const listing of shelf.listings ?? []) {
            if (
                listing.active &&
                getEffectivePrice(listing) === 0 &&
                !isOwned(listing) &&
                !failedListingIds.has(listing.id) &&
                (!excludeShown || !shownListingIds.has(listing.id))
            ) {
                candidates.set(listing.id, listing);
            }
        }
    }
    return [...candidates.values()].filter((listing) => !isListingInBundle(listing, candidates));
}
