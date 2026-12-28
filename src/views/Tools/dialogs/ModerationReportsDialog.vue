<template>
    <Dialog :open="isModerationReportsDialogVisible" @update:open="(open) => !open && closeDialog()">
        <DialogContent class="sm:max-w-3xl">
            <DialogHeader>
                <DialogTitle>{{ t('dialog.moderation_reports.header') }}</DialogTitle>
            </DialogHeader>

            <div class="flex flex-wrap items-center gap-2">
                <Select :model-value="statusFilter" @update:modelValue="setStatusFilter">
                    <SelectTrigger size="sm" class="w-36" :aria-label="t('dialog.moderation_reports.filter_status')">
                        <SelectValue :placeholder="t('dialog.moderation_reports.filter_status')" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="open">{{ t('dialog.moderation_reports.open') }}</SelectItem>
                        <SelectItem value="closed">{{ t('dialog.moderation_reports.closed') }}</SelectItem>
                    </SelectContent>
                </Select>
                <Select :model-value="typeFilter" @update:modelValue="setTypeFilter">
                    <SelectTrigger size="sm" class="w-40" :aria-label="t('dialog.moderation_reports.filter_type')">
                        <SelectValue :placeholder="t('dialog.moderation_reports.filter_type')" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem v-for="option in typeOptions" :key="option.value" :value="option.value">
                            {{ option.label }}
                        </SelectItem>
                    </SelectContent>
                </Select>
                <span v-if="totalCount !== null" class="text-xs text-muted-foreground">
                    {{ t('dialog.moderation_reports.report_count', { count: totalCount }) }}
                </span>
                <Button
                    size="icon-sm"
                    variant="outline"
                    class="ml-auto"
                    :aria-label="t('dialog.moderation_reports.refresh')"
                    :disabled="isLoading"
                    @click="loadReports(true)">
                    <RefreshCw class="size-4" :class="{ 'animate-spin': isLoading }" />
                </Button>
            </div>

            <div class="max-h-[60vh] overflow-y-auto">
                <div v-if="loadError && !reports.length" class="flex flex-col items-center gap-3 py-10 text-center">
                    <AlertCircle class="size-8 text-destructive" />
                    <p class="text-sm text-destructive">{{ t('dialog.moderation_reports.load_error') }}</p>
                    <Button size="sm" variant="outline" @click="loadReports(true)">
                        {{ t('dialog.moderation_reports.retry') }}
                    </Button>
                </div>
                <div v-else-if="isLoading && !reports.length" class="flex justify-center py-10">
                    <Spinner />
                </div>
                <div v-else-if="!reports.length" class="py-8 text-center">
                    <DataTableEmpty type="nodata" />
                    <p class="mt-2 text-sm text-muted-foreground">
                        {{
                            statusFilter === 'closed'
                                ? t('dialog.moderation_reports.no_closed_reports')
                                : t('dialog.moderation_reports.no_open_reports')
                        }}
                    </p>
                </div>
                <div
                    v-for="report in reports"
                    :key="report.id"
                    class="flex items-start gap-3 border-b py-3 last:border-b-0">
                    <img
                        v-if="report.contentThumbnailImageUrl"
                        :src="report.contentThumbnailImageUrl"
                        class="size-12 flex-none rounded-md object-cover"
                        loading="lazy" />
                    <div class="min-w-0 flex-1 text-sm">
                        <div class="flex items-center gap-2">
                            <button
                                type="button"
                                class="truncate font-medium hover:underline"
                                @click="showContent(report)"
                                v-text="report.contentName || report.contentId"></button>
                            <Badge variant="outline">{{ report.type }}</Badge>
                            <Badge :variant="statusFilter === 'closed' ? 'secondary' : 'default'">
                                {{
                                    statusFilter === 'closed'
                                        ? t('dialog.moderation_reports.closed')
                                        : t('dialog.moderation_reports.open')
                                }}
                            </Badge>
                            <Button
                                v-if="statusFilter === 'open'"
                                size="icon-sm"
                                variant="ghost"
                                class="ml-auto text-destructive hover:text-destructive"
                                :aria-label="t('dialog.moderation_reports.delete')"
                                :disabled="deletingReportId === report.id"
                                @click="deleteReport(report)">
                                <Spinner v-if="deletingReportId === report.id" />
                                <Trash2 v-else />
                            </Button>
                        </div>
                        <div class="text-muted-foreground">
                            {{ categoryLabel(report.category) }} · {{ reasonLabel(report.reason) }}
                        </div>
                        <div v-if="report.description" class="mt-1 whitespace-pre-wrap break-words">
                            {{ report.description }}
                        </div>
                        <div class="mt-1 text-xs text-muted-foreground">
                            {{ formatDateFilter(report.created, 'long') }}
                        </div>
                        <div v-if="report.evidenceRequired || report.supportRequired" class="mt-2 flex flex-wrap gap-1">
                            <Badge v-if="report.evidenceRequired" variant="secondary">
                                {{ t('dialog.moderation_reports.evidence_required') }}
                            </Badge>
                            <Badge v-if="report.supportRequired" variant="secondary">
                                {{ t('dialog.moderation_reports.support_required') }}
                            </Badge>
                        </div>
                    </div>
                </div>
            </div>

            <DialogFooter v-if="hasNext">
                <Button size="sm" variant="outline" class="w-full" :disabled="isLoading" @click="loadReports(false)">
                    {{ t('dialog.moderation_reports.load_more') }}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>

<script setup>
    import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
    import { AlertCircle, RefreshCw, Trash2 } from 'lucide-vue-next';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { computed, ref, watch } from 'vue';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { DataTableEmpty } from '@/components/ui/data-table';
    import { Spinner } from '@/components/ui/spinner';
    import { storeToRefs } from 'pinia';
    import { useI18n } from 'vue-i18n';

    import { useAuthStore, useModalStore, useUserStore } from '../../../stores';
    import { formatDateFilter } from '../../../shared/utils';
    import { moderationReportRequest } from '../../../api';
    import { showAvatarDialog } from '../../../coordinators/avatarCoordinator';
    import { showGroupDialog } from '../../../coordinators/groupCoordinator';
    import { showUserDialog } from '../../../coordinators/userCoordinator';
    import { showWorldDialog } from '../../../coordinators/worldCoordinator';

    const PAGE_SIZE = 100;

    const props = defineProps({
        isModerationReportsDialogVisible: {
            type: Boolean,
            default: false
        }
    });

    const emit = defineEmits(['close']);

    const { t } = useI18n();
    const modalStore = useModalStore();
    const { currentUser } = storeToRefs(useUserStore());
    const { cachedConfig } = storeToRefs(useAuthStore());

    const reports = ref([]);
    const hasNext = ref(false);
    const isLoading = ref(false);
    const loadError = ref(false);
    const deletingReportId = ref(null);
    const totalCount = ref(null);
    const statusFilter = ref('open');
    const typeFilter = ref('all');
    let requestId = 0;

    const typeOptions = computed(() => [
        { value: 'all', label: t('dialog.moderation_reports.all') },
        ...Object.keys(cachedConfig.value?.reportOptions ?? {}).map((type) => ({
            value: type,
            label: type.charAt(0).toUpperCase() + type.slice(1)
        }))
    ]);

    watch(
        () => props.isModerationReportsDialogVisible,
        (visible) => {
            if (visible) {
                loadReports(true);
            }
        }
    );

    function closeDialog() {
        emit('close');
    }

    /**
     * @param {string} value
     */
    function setTypeFilter(value) {
        typeFilter.value = value;
        loadReports(true);
    }

    /** @param {'open' | 'closed'} value */
    function setStatusFilter(value) {
        statusFilter.value = value;
        loadReports(true);
    }

    /**
     * @param {boolean} reset
     */
    async function loadReports(reset) {
        const thisRequest = ++requestId;
        if (reset) {
            reports.value = [];
            hasNext.value = false;
            totalCount.value = null;
        }
        const params = {
            reportingUserId: currentUser.value.id,
            n: PAGE_SIZE,
            offset: reports.value.length
        };
        if (typeFilter.value !== 'all') {
            params.type = typeFilter.value;
        }
        // The endpoint treats an omitted status as open reports. `closed` is the only documented status value.
        if (statusFilter.value === 'closed') {
            params.status = 'closed';
        }
        isLoading.value = true;
        loadError.value = false;
        try {
            const { json } = await moderationReportRequest.getModerationReports(params);
            if (thisRequest !== requestId) return;
            reports.value.push(...(json.results ?? []));
            hasNext.value = Boolean(json.hasNext);
            totalCount.value = json.totalCount ?? reports.value.length;
        } catch (error) {
            if (thisRequest === requestId) {
                loadError.value = true;
                console.error('Failed to load moderation reports', error);
            }
        } finally {
            if (thisRequest === requestId) isLoading.value = false;
        }
    }

    /** @param {object} report */
    async function deleteReport(report) {
        const { ok } = await modalStore.confirm({
            title: t('confirm.title'),
            description: t('dialog.moderation_reports.delete_confirm')
        });
        if (!ok) return;

        deletingReportId.value = report.id;
        try {
            await moderationReportRequest.deleteModerationReport({ moderationReportId: report.id });
            reports.value = reports.value.filter((item) => item.id !== report.id);
            if (totalCount.value !== null) totalCount.value = Math.max(0, totalCount.value - 1);
        } finally {
            deletingReportId.value = null;
        }
    }

    /**
     * @param {string} key
     */
    function categoryLabel(key) {
        return cachedConfig.value?.reportCategories?.[key]?.text ?? key;
    }

    /**
     * @param {string} key
     */
    function reasonLabel(key) {
        return cachedConfig.value?.reportReasons?.[key]?.text ?? key;
    }

    /**
     * @param {object} report
     */
    function showContent(report) {
        switch (report.type) {
            case 'user':
                showUserDialog(report.contentId);
                break;
            case 'world':
                showWorldDialog(report.contentId);
                break;
            case 'avatar':
                showAvatarDialog(report.contentId);
                break;
            case 'group':
                showGroupDialog(report.contentId);
                break;
        }
    }
</script>
