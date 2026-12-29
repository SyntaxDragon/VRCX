<template>
    <div id="chart" class="x-container">
        <div ref="containerRef" class="pt-4">
            <BackToTop :target="containerRef" :right="30" :bottom="30" :teleport="false" />

            <div class="options-container mt-0 flex flex-col gap-3">
                <div class="flex items-center gap-2">
                    <span class="shrink-0">{{ t('view.charts.two_person_relationship.header') }}</span>
                    <HoverCard>
                        <HoverCardTrigger as-child>
                            <Info class="size-4 text-muted-foreground" />
                        </HoverCardTrigger>
                        <HoverCardContent side="bottom" align="start" class="w-96">
                            <p class="text-xs">{{ t('view.charts.two_person_relationship.description') }}</p>
                        </HoverCardContent>
                    </HoverCard>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <VirtualCombobox
                        class="min-w-60 flex-1"
                        :model-value="firstUserId"
                        :groups="firstFriendGroups"
                        :placeholder="t('view.charts.two_person_relationship.select_first')"
                        :search-placeholder="t('view.charts.two_person_relationship.search')"
                        :close-on-select="true"
                        :deselect-on-reselect="true"
                        @update:modelValue="setFirstUser">
                        <template #item="{ item, selected }">
                            <FriendPickerItem :item="item" :selected="selected" />
                        </template>
                    </VirtualCombobox>

                    <TooltipWrapper :content="t('view.charts.two_person_relationship.swap')" side="top">
                        <Button
                            class="rounded-full"
                            size="icon"
                            variant="ghost"
                            :disabled="!firstUserId && !secondUserId"
                            @click="swapUsers">
                            <ArrowLeftRight />
                        </Button>
                    </TooltipWrapper>

                    <VirtualCombobox
                        class="min-w-60 flex-1"
                        :model-value="secondUserId"
                        :groups="secondFriendGroups"
                        :placeholder="t('view.charts.two_person_relationship.select_second')"
                        :search-placeholder="t('view.charts.two_person_relationship.search')"
                        :close-on-select="true"
                        :deselect-on-reselect="true"
                        @update:modelValue="setSecondUser">
                        <template #item="{ item, selected }">
                            <FriendPickerItem :item="item" :selected="selected" />
                        </template>
                    </VirtualCombobox>

                    <TooltipWrapper :content="t('view.charts.two_person_relationship.refresh')" side="top">
                        <Button
                            class="rounded-full"
                            size="icon"
                            variant="ghost"
                            :disabled="!canLoad || isLoading"
                            @click="loadHistory">
                            <RefreshCcw :class="{ 'animate-spin': isLoading }" />
                        </Button>
                    </TooltipWrapper>
                </div>
            </div>

            <div v-if="isLoading" class="mt-24 flex justify-center">
                <RefreshCcw class="size-6 animate-spin text-muted-foreground" />
            </div>

            <div
                v-else-if="!canLoad"
                class="mt-24 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <Users class="size-12 opacity-20" />
                <p>{{ t('view.charts.two_person_relationship.select_two') }}</p>
            </div>

            <div v-else-if="sharedSessions.length === 0" class="mt-24 flex justify-center">
                <DataTableEmpty type="nodata" />
            </div>

            <template v-else>
                <div class="mx-auto mt-4 flex max-w-4xl flex-wrap gap-3">
                    <div class="flex items-center gap-2 rounded-lg border px-3 py-2">
                        <Clock class="size-4 text-muted-foreground" />
                        <span class="font-medium">{{ timeToText(totalSharedTime, true) }}</span>
                        <span class="text-xs text-muted-foreground">
                            {{ t('view.charts.two_person_relationship.total_time') }}
                        </span>
                    </div>
                    <div class="flex items-center gap-2 rounded-lg border px-3 py-2">
                        <Hash class="size-4 text-muted-foreground" />
                        <span class="font-medium">{{ sharedSessions.length }}</span>
                        <span class="text-xs text-muted-foreground">
                            {{ t('view.charts.two_person_relationship.sessions') }}
                        </span>
                    </div>
                </div>

                <div class="mx-auto mt-3 flex max-w-4xl flex-col gap-2 pb-8">
                    <button
                        v-for="session in sharedSessions"
                        :key="`${session.location}:${session.start}`"
                        type="button"
                        class="flex w-full items-center gap-4 rounded-lg border p-3 text-left transition-colors hover:bg-accent"
                        @click="showWorldDialog(session.location)">
                        <span class="w-40 shrink-0 text-xs tabular-nums text-muted-foreground">
                            {{ formatDate(session.start) }}
                        </span>
                        <Location class="min-w-0 flex-1" :location="session.location" />
                        <span class="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                            <Clock class="size-3" />
                            {{ timeToText(session.duration, true) }}
                        </span>
                    </button>
                </div>
            </template>
        </div>
    </div>
</template>

<script setup>
    defineOptions({ name: 'ChartsTwoPersonRelationship' });

    import { computed, defineComponent, h, ref } from 'vue';
    import { ArrowLeftRight, Check, Clock, Hash, Info, RefreshCcw, Users } from 'lucide-vue-next';
    import { storeToRefs } from 'pinia';
    import { toast } from 'vue-sonner';
    import { useI18n } from 'vue-i18n';
    import dayjs from 'dayjs';

    import BackToTop from '@/components/BackToTop.vue';
    import Location from '@/components/Location.vue';
    import { Button } from '@/components/ui/button';
    import { DataTableEmpty } from '@/components/ui/data-table';
    import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
    import TooltipWrapper from '@/components/ui/tooltip/TooltipWrapper.vue';
    import { VirtualCombobox } from '@/components/ui/virtual-combobox';
    import { showWorldDialog } from '@/coordinators/worldCoordinator';
    import { database } from '@/services/database';
    import { timeToText } from '@/shared/utils';
    import { useAppearanceSettingsStore, useFriendStore, useUserStore } from '@/stores';

    const { t } = useI18n();
    const containerRef = ref(null);
    const firstUserId = ref(null);
    const secondUserId = ref(null);
    const sharedSessions = ref([]);
    const isLoading = ref(false);

    const friendStore = useFriendStore();
    const userStore = useUserStore();
    const { friends } = storeToRefs(friendStore);
    const { dtHour12 } = storeToRefs(useAppearanceSettingsStore());

    const FriendPickerItem = defineComponent({
        props: {
            item: { type: Object, required: true },
            selected: { type: Boolean, default: false }
        },
        setup(props) {
            return () =>
                h('div', { class: 'flex w-full items-center p-1.5 text-[13px]' }, [
                    h('span', { class: 'min-w-0 flex-1 truncate' }, props.item.label),
                    h(Check, { class: ['ml-auto size-4', props.selected ? 'opacity-100' : 'opacity-0'] })
                ]);
        }
    });

    const friendItems = computed(() => {
        const items = [];
        for (const [userId, friend] of friends.value.entries()) {
            const cached = userStore.cachedUsers.get(userId);
            const displayName = cached?.displayName || friend.name || userId;
            items.push({ value: userId, label: displayName, search: displayName });
        }
        return items.sort((a, b) => a.label.localeCompare(b.label));
    });

    const pickerGroups = (excludedUserId) => [
        {
            key: 'friends',
            label: t('side_panel.friends'),
            items: friendItems.value.filter((item) => item.value !== excludedUserId)
        }
    ];
    const firstFriendGroups = computed(() => pickerGroups(secondUserId.value));
    const secondFriendGroups = computed(() => pickerGroups(firstUserId.value));
    const canLoad = computed(() => Boolean(firstUserId.value && secondUserId.value));
    const totalSharedTime = computed(() =>
        sharedSessions.value.reduce((total, session) => total + session.duration, 0)
    );

    function formatDate(timestamp) {
        return dayjs(timestamp).format(dtHour12.value ? 'YYYY-MM-DD hh:mm A' : 'YYYY-MM-DD HH:mm');
    }

    function clearHistory() {
        sharedSessions.value = [];
    }

    function setFirstUser(userId) {
        firstUserId.value = userId || null;
        clearHistory();
        if (canLoad.value) loadHistory();
    }

    function setSecondUser(userId) {
        secondUserId.value = userId || null;
        clearHistory();
        if (canLoad.value) loadHistory();
    }

    function swapUsers() {
        [firstUserId.value, secondUserId.value] = [secondUserId.value, firstUserId.value];
        if (canLoad.value) loadHistory();
    }

    async function loadHistory() {
        if (!canLoad.value || isLoading.value) return;
        isLoading.value = true;
        try {
            sharedSessions.value = await database.getSharedInstanceHistory(firstUserId.value, secondUserId.value);
        } catch (error) {
            console.error('Failed to load shared instance history', error);
            sharedSessions.value = [];
            toast.error(t('view.charts.two_person_relationship.load_error'));
        } finally {
            isLoading.value = false;
        }
    }
</script>
