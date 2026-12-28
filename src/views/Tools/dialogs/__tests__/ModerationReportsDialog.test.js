import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    getModerationReports: vi.fn(),
    deleteModerationReport: vi.fn(),
    confirm: vi.fn(),
    currentUser: { __v_isRef: true, value: { id: 'usr_me' } },
    cachedConfig: {
        __v_isRef: true,
        value: {
            reportOptions: { user: {} },
            reportCategories: { behavior: { text: 'Behavior' } },
            reportReasons: { harassment: { text: 'Harassment' } }
        }
    }
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('pinia', async (importOriginal) => ({ ...(await importOriginal()), storeToRefs: (store) => store }));
vi.mock('../../../../stores', () => ({
    useAuthStore: () => ({ cachedConfig: mocks.cachedConfig }),
    useModalStore: () => ({ confirm: mocks.confirm }),
    useUserStore: () => ({ currentUser: mocks.currentUser })
}));
vi.mock('../../../../api', () => ({
    moderationReportRequest: {
        getModerationReports: mocks.getModerationReports,
        deleteModerationReport: mocks.deleteModerationReport
    }
}));
vi.mock('../../../../shared/utils', () => ({ formatDateFilter: (value) => String(value) }));
vi.mock('../../../../coordinators/avatarCoordinator', () => ({ showAvatarDialog: vi.fn() }));
vi.mock('../../../../coordinators/groupCoordinator', () => ({ showGroupDialog: vi.fn() }));
vi.mock('../../../../coordinators/userCoordinator', () => ({ showUserDialog: vi.fn() }));
vi.mock('../../../../coordinators/worldCoordinator', () => ({ showWorldDialog: vi.fn() }));

vi.mock('@/components/ui/dialog', () => ({
    Dialog: { template: '<div><slot /></div>' },
    DialogContent: { template: '<div><slot /></div>' },
    DialogFooter: { template: '<div><slot /></div>' },
    DialogHeader: { template: '<div><slot /></div>' },
    DialogTitle: { template: '<h2><slot /></h2>' }
}));
vi.mock('@/components/ui/select', () => ({
    Select: {
        emits: ['update:modelValue'],
        template:
            '<div data-testid="select"><button class="select-closed" @click="$emit(\'update:modelValue\', \'closed\')" /><slot /></div>'
    },
    SelectContent: { template: '<div><slot /></div>' },
    SelectItem: { template: '<div><slot /></div>' },
    SelectTrigger: { template: '<div><slot /></div>' },
    SelectValue: { template: '<div />' }
}));
vi.mock('@/components/ui/button', () => ({ Button: { template: '<button><slot /></button>' } }));
vi.mock('@/components/ui/badge', () => ({ Badge: { template: '<span><slot /></span>' } }));
vi.mock('@/components/ui/data-table', () => ({ DataTableEmpty: { template: '<div data-testid="empty" />' } }));
vi.mock('@/components/ui/spinner', () => ({ Spinner: { template: '<span data-testid="spinner" />' } }));

import ModerationReportsDialog from '../ModerationReportsDialog.vue';

const report = {
    id: 'rpt_1',
    type: 'user',
    contentId: 'usr_other',
    contentName: 'Reported user',
    category: 'behavior',
    reason: 'harassment',
    description: 'Details',
    created: '2026-01-01T00:00:00Z'
};

async function openDialog() {
    const wrapper = mount(ModerationReportsDialog, {
        props: { isModerationReportsDialogVisible: false }
    });
    await wrapper.setProps({ isModerationReportsDialogVisible: true });
    await flushPromises();
    return wrapper;
}

describe('ModerationReportsDialog', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getModerationReports.mockResolvedValue({
            json: { results: [report], hasNext: false, totalCount: 1 }
        });
        mocks.deleteModerationReport.mockResolvedValue({ json: { success: true } });
        mocks.confirm.mockResolvedValue({ ok: true });
    });

    test('loads open reports by omitting the undocumented status query', async () => {
        const wrapper = await openDialog();

        expect(mocks.getModerationReports).toHaveBeenCalledWith({
            reportingUserId: 'usr_me',
            n: 100,
            offset: 0
        });
        expect(wrapper.text()).toContain('Reported user');
        expect(wrapper.text()).toContain('dialog.moderation_reports.open');
    });

    test('reloads closed reports with the supported closed status query', async () => {
        const wrapper = await openDialog();

        await wrapper.findAll('[data-testid="select"]')[0].get('.select-closed').trigger('click');
        await flushPromises();

        expect(mocks.getModerationReports).toHaveBeenLastCalledWith({
            reportingUserId: 'usr_me',
            n: 100,
            offset: 0,
            status: 'closed'
        });
        expect(wrapper.text()).toContain('dialog.moderation_reports.closed');
    });

    test('confirms and deletes an open report', async () => {
        const wrapper = await openDialog();

        await wrapper.get('[aria-label="dialog.moderation_reports.delete"]').trigger('click');
        await flushPromises();

        expect(mocks.confirm).toHaveBeenCalledWith({
            title: 'confirm.title',
            description: 'dialog.moderation_reports.delete_confirm'
        });
        expect(mocks.deleteModerationReport).toHaveBeenCalledWith({ moderationReportId: 'rpt_1' });
        expect(wrapper.text()).not.toContain('Reported user');
    });

    test('shows a recoverable error state when loading fails', async () => {
        mocks.getModerationReports.mockRejectedValueOnce(new Error('Unavailable'));

        const wrapper = await openDialog();

        expect(wrapper.text()).toContain('dialog.moderation_reports.load_error');
        expect(wrapper.text()).toContain('dialog.moderation_reports.retry');
    });
});
