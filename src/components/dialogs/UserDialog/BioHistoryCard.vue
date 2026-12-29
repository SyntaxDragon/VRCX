<template>
    <div class="rounded-xl bg-(--profile-card) p-3">
        <div class="flex items-center justify-between mb-2 pb-2 border-b border-muted-foreground/20">
            <span class="text-[10px] font-bold uppercase tracking-wide" :style="{ color: theme.subtextColor }">
                {{ t('dialog.user.info.bio_history') }}
            </span>
            <Spinner v-if="loading" class="size-3" />
            <span v-else-if="history.length" class="text-[10px] text-muted-foreground">{{ history.length }}</span>
        </div>

        <p v-if="!loading && history.length === 0" class="text-xs text-muted-foreground">
            {{ t('dialog.user.info.no_cached_bios') }}
        </p>

        <template v-else-if="history.length">
            <label class="mb-1.5 block text-xs text-muted-foreground">
                {{ t('dialog.user.info.select_bio') }}
            </label>
            <Select v-model="selectedId">
                <SelectTrigger class="w-full" size="sm">
                    <SelectValue :placeholder="t('dialog.user.info.select_bio')" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem v-for="entry in history" :key="entry.id" :value="entry.id">
                        {{ bioDateLabel(entry) }}
                    </SelectItem>
                </SelectContent>
            </Select>

            <div v-if="selectedBio" class="mt-3">
                <div class="mb-2 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                    <span>{{ t('dialog.user.info.compared_with_current_bio') }}</span>
                    <span class="flex items-center gap-2">
                        <span class="flex items-center gap-1">
                            <span class="size-2 rounded-sm bg-red-500/40"></span>
                            {{ t('dialog.user.info.removed') }}
                        </span>
                        <span class="flex items-center gap-1">
                            <span class="size-2 rounded-sm bg-green-500/40"></span>
                            {{ t('dialog.user.info.added') }}
                        </span>
                    </span>
                </div>
                <div
                    class="bio-diff max-h-52 overflow-y-auto rounded-md border border-muted-foreground/20 p-2 text-xs whitespace-pre-wrap"
                    v-html="comparisonHtml"></div>
            </div>
        </template>
    </div>
</template>

<script setup>
    import { computed, ref, watch } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { Spinner } from '@/components/ui/spinner';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

    import { database } from '../../../services/database';
    import { formatDateFilter, replaceBioSymbols } from '../../../shared/utils';
    import { formatDifference } from '../../../shared/utils/difference';

    const props = defineProps({
        userId: { type: String, required: true },
        currentBio: { type: String, default: '' },
        theme: { type: Object, required: true }
    });

    const { t } = useI18n();
    const history = ref([]);
    const loading = ref(false);
    const selectedId = ref('');
    let loadId = 0;

    const currentBio = computed(() => replaceBioSymbols(props.currentBio));
    const selectedBio = computed(() => history.value.find((entry) => entry.id === selectedId.value));
    const comparisonHtml = computed(() => formatDifference(selectedBio.value?.bio, currentBio.value));

    watch(
        () => [props.userId, props.currentBio],
        () => loadHistory(),
        { immediate: true }
    );

    async function loadHistory() {
        const requestId = ++loadId;
        history.value = [];
        selectedId.value = '';
        if (!props.userId) return;

        loading.value = true;
        try {
            const rows = await database.getBioHistory(props.userId);
            if (requestId !== loadId) return;

            const current = currentBio.value;
            history.value = rows
                .map((entry) => ({ ...entry, bio: replaceBioSymbols(entry.bio) }))
                .filter((entry) => entry.bio !== current);
            selectedId.value = history.value[0]?.id ?? '';
        } catch (err) {
            if (requestId === loadId) {
                console.error('Failed to load cached bio history:', err);
            }
        } finally {
            if (requestId === loadId) loading.value = false;
        }
    }

    function bioDateLabel(entry) {
        const date = formatDateFilter(entry.createdAt, 'long');
        return entry.previous
            ? t('dialog.user.info.bio_before_date', { date })
            : t('dialog.user.info.bio_on_date', { date });
    }
</script>

<style scoped>
    .bio-diff :deep(.x-text-removed) {
        text-decoration: line-through;
        color: #ff5555;
        background-color: rgba(255, 0, 0, 0.2);
        padding: 2px;
        border-radius: 4px;
    }

    .bio-diff :deep(.x-text-added) {
        color: rgb(35, 188, 35);
        background-color: rgba(76, 255, 80, 0.2);
        padding: 2px;
        border-radius: 4px;
    }
</style>
