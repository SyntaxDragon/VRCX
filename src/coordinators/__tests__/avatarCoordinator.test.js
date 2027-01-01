import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    avatarDialog: null,
    cachedAvatars: new Map(),
    fetchAvatar: vi.fn(),
    jumpBackDialogCrumb: vi.fn(),
    openDialog: vi.fn(() => false),
    setDialogCrumbLabel: vi.fn(),
    toastError: vi.fn()
}));

vi.mock('vue-sonner', () => ({
    toast: {
        error: mocks.toastError
    }
}));

vi.mock('../../plugins/i18n', () => ({
    i18n: {
        global: {
            t: (key) => key
        }
    }
}));

vi.mock('../../api', () => ({
    avatarRequest: {
        getAvatar: mocks.fetchAvatar
    },
    miscRequest: {},
    queryRequest: {
        fetch: mocks.fetchAvatar
    }
}));

vi.mock('../../stores/avatar', () => ({
    useAvatarStore: () => ({
        avatarDialog: mocks.avatarDialog,
        cachedAvatarModerations: new Map(),
        cachedAvatars: mocks.cachedAvatars
    })
}));

vi.mock('../../stores/favorite', () => ({
    useFavoriteStore: () => ({
        getCachedFavoritesByObjectId: vi.fn(() => false),
        localAvatarFavoritesList: []
    })
}));

vi.mock('../../stores/ui', () => ({
    useUiStore: () => ({
        jumpBackDialogCrumb: mocks.jumpBackDialogCrumb,
        openDialog: mocks.openDialog,
        setDialogCrumbLabel: mocks.setDialogCrumbLabel
    })
}));

vi.mock('../../stores/user', () => ({
    useUserStore: () => ({
        isLocalUserVrcPlusSupporter: false
    })
}));

import { showAvatarDialog } from '../avatarCoordinator';

function createAvatarDialog() {
    return {
        visible: false,
        loading: false,
        id: '',
        ref: {},
        isUnavailable: false,
        fileAnalysis: {}
    };
}

describe('showAvatarDialog', () => {
    beforeEach(() => {
        mocks.avatarDialog = createAvatarDialog();
        mocks.cachedAvatars.clear();
        mocks.fetchAvatar.mockReset();
        mocks.fetchAvatar.mockRejectedValue(new Error('not found'));
        mocks.jumpBackDialogCrumb.mockClear();
        mocks.openDialog.mockClear();
        mocks.setDialogCrumbLabel.mockClear();
        mocks.toastError.mockClear();
    });

    test('keeps the dialog open and marks cached data unavailable when the request fails', async () => {
        const cachedAvatar = { id: 'avtr_cached', name: 'Cached avatar' };
        mocks.cachedAvatars.set(cachedAvatar.id, cachedAvatar);

        showAvatarDialog(cachedAvatar.id);

        await vi.waitFor(() => expect(mocks.avatarDialog.isUnavailable).toBe(true));
        expect(mocks.avatarDialog.visible).toBe(true);
        expect(mocks.avatarDialog.id).toBe(cachedAvatar.id);
        expect(mocks.avatarDialog.ref).toBe(cachedAvatar);
        expect(mocks.jumpBackDialogCrumb).not.toHaveBeenCalled();
        expect(mocks.toastError).not.toHaveBeenCalled();
    });
});
