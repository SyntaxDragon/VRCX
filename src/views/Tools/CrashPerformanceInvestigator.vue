<template>
    <div class="x-container flex flex-col overflow-hidden">
        <div class="flex items-center gap-2 ml-2">
            <Button variant="ghost" size="sm" class="mr-3" @click="router.push({ name: 'tools' })">
                <ArrowLeft />
                {{ t('nav_tooltip.tools') }}
            </Button>
            <span class="header">{{ t('view.tools.crash_investigator.title') }}</span>
        </div>

        <div class="my-3 flex flex-wrap items-center gap-2">
            <Select v-model="selectedDays" @update:model-value="loadIncidents">
                <SelectTrigger size="sm" class="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="7">{{ t('view.tools.crash_investigator.days', { count: 7 }) }}</SelectItem>
                    <SelectItem value="30">{{ t('view.tools.crash_investigator.days', { count: 30 }) }}</SelectItem>
                    <SelectItem value="90">{{ t('view.tools.crash_investigator.days', { count: 90 }) }}</SelectItem>
                    <SelectItem value="365">{{ t('view.tools.crash_investigator.days', { count: 365 }) }}</SelectItem>
                </SelectContent>
            </Select>
            <Select v-model="confidenceFilter">
                <SelectTrigger size="sm" class="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">{{ t('view.tools.crash_investigator.all_confidence') }}</SelectItem>
                    <SelectItem value="high">{{ t('view.tools.crash_investigator.confidence.high') }}</SelectItem>
                    <SelectItem value="medium">{{ t('view.tools.crash_investigator.confidence.medium') }}</SelectItem>
                    <SelectItem value="low">{{ t('view.tools.crash_investigator.confidence.low') }}</SelectItem>
                </SelectContent>
            </Select>
            <Button variant="outline" size="sm" :disabled="isLoading" @click="loadIncidents">
                <RefreshCw :class="{ 'animate-spin': isLoading }" />
                {{ t('view.tools.crash_investigator.refresh') }}
            </Button>
            <span class="ml-auto text-xs text-muted-foreground">
                {{ t('view.tools.crash_investigator.local_only') }}
            </span>
        </div>

        <div class="mb-3 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-muted-foreground">
            <div class="flex gap-2">
                <Info class="size-4 shrink-0 text-amber-500" />
                <span>{{ t('view.tools.crash_investigator.disclaimer') }}</span>
            </div>
        </div>

        <div v-if="isLoading" class="flex flex-1 items-center justify-center"><Spinner class="size-6" /></div>
        <div
            v-else-if="error"
            class="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
            <TriangleAlert class="size-8 text-destructive" />
            <span>{{ t('view.tools.crash_investigator.load_error') }}</span>
            <Button variant="outline" size="sm" @click="loadIncidents">{{
                t('view.tools.crash_investigator.retry')
            }}</Button>
        </div>
        <div
            v-else-if="filteredIncidents.length === 0"
            class="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
            <ShieldCheck class="size-10 opacity-60" />
            <div class="font-medium">{{ t('view.tools.crash_investigator.empty_title') }}</div>
            <div class="max-w-md text-center text-xs">{{ t('view.tools.crash_investigator.empty_description') }}</div>
        </div>

        <div
            v-else
            class="grid min-h-0 flex-1 grid-cols-[minmax(280px,0.8fr)_minmax(360px,1.2fr)] gap-3 overflow-hidden">
            <div class="space-y-2 overflow-y-auto pr-1">
                <button
                    v-for="incident in filteredIncidents"
                    :key="incident.id"
                    type="button"
                    class="w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent"
                    :class="selectedIncident?.id === incident.id ? 'border-primary bg-accent' : ''"
                    @click="selectedIncident = incident">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-medium">{{ formatDate(incident.createdAt) }}</span>
                        <Badge :variant="confidenceVariant(incident.confidence)">
                            {{ t(`view.tools.crash_investigator.confidence.${incident.confidence}`) }}
                        </Badge>
                    </div>
                    <div class="mt-1 truncate text-xs text-muted-foreground">
                        {{ incident.worldName || t('view.tools.crash_investigator.unknown_world') }}
                    </div>
                    <div class="mt-2 flex gap-3 text-[11px] text-muted-foreground">
                        <span>{{
                            t('view.tools.crash_investigator.warning_count', { count: incident.counts.warnings })
                        }}</span>
                        <span>{{
                            t('view.tools.crash_investigator.resource_count', { count: incident.counts.resources })
                        }}</span>
                    </div>
                </button>
            </div>

            <Card v-if="selectedIncident" class="min-h-0 overflow-y-auto">
                <CardHeader>
                    <CardTitle class="flex items-center gap-2 text-base">
                        <Activity class="size-4" />
                        {{ t('view.tools.crash_investigator.incident_details') }}
                    </CardTitle>
                    <CardDescription>{{ formatDate(selectedIncident.createdAt) }}</CardDescription>
                </CardHeader>
                <CardContent class="space-y-5">
                    <div>
                        <div class="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {{ t('view.tools.crash_investigator.last_location') }}
                        </div>
                        <Button
                            v-if="selectedIncident.location"
                            variant="link"
                            class="h-auto p-0 text-left"
                            @click="openWorld(selectedIncident.location)">
                            {{ selectedIncident.worldName || selectedIncident.location }}
                        </Button>
                        <span v-else class="text-sm text-muted-foreground">{{
                            t('view.tools.crash_investigator.unknown_world')
                        }}</span>
                    </div>

                    <div>
                        <div class="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            {{ t('view.tools.crash_investigator.timeline') }}
                        </div>
                        <div
                            v-if="selectedIncident.evidence.length === 0"
                            class="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                            {{ t('view.tools.crash_investigator.no_evidence') }}
                        </div>
                        <div v-else class="space-y-2">
                            <div
                                v-for="(item, index) in selectedIncident.evidence"
                                :key="`${item.at}-${index}`"
                                class="flex gap-3 rounded-md border p-3">
                                <component
                                    :is="evidenceIcon(item.kind)"
                                    class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                <div class="min-w-0 flex-1">
                                    <div class="text-sm">{{ evidenceTitle(item) }}</div>
                                    <div
                                        v-if="evidenceDescription(item)"
                                        class="mt-0.5 break-words text-xs text-muted-foreground">
                                        {{ evidenceDescription(item) }}
                                    </div>
                                </div>
                                <time class="shrink-0 text-[11px] text-muted-foreground">{{
                                    formatTime(item.at)
                                }}</time>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    </div>
</template>

<script setup>
    import { computed, onMounted, ref, watch } from 'vue';
    import {
        Activity,
        ArrowLeft,
        Download,
        Info,
        LogIn,
        MapPin,
        RefreshCw,
        ShieldCheck,
        TriangleAlert
    } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';
    import { useRouter } from 'vue-router';

    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { Spinner } from '@/components/ui/spinner';
    import { showWorldDialog } from '@/coordinators/worldCoordinator';
    import { analyzeCrashIncidents } from '@/services/crashInvestigator';
    import { database } from '@/services/database';
    import { formatDateFilter } from '@/shared/utils';

    defineOptions({ name: 'CrashPerformanceInvestigator' });

    const { t } = useI18n();
    const router = useRouter();
    const selectedDays = ref('90');
    const confidenceFilter = ref('all');
    const incidents = ref([]);
    const selectedIncident = ref(null);
    const isLoading = ref(false);
    const error = ref(null);

    const filteredIncidents = computed(() =>
        confidenceFilter.value === 'all'
            ? incidents.value
            : incidents.value.filter((incident) => incident.confidence === confidenceFilter.value)
    );

    watch(filteredIncidents, (value) => {
        if (!value.some((incident) => incident.id === selectedIncident.value?.id))
            selectedIncident.value = value[0] || null;
    });

    async function loadIncidents() {
        isLoading.value = true;
        error.value = null;
        try {
            incidents.value = analyzeCrashIncidents(
                await database.getCrashInvestigatorRows(Number(selectedDays.value))
            );
            selectedIncident.value = incidents.value[0] || null;
        } catch (err) {
            console.error('Failed to load crash investigator data', err);
            error.value = err;
        } finally {
            isLoading.value = false;
        }
    }

    const formatDate = (value) => formatDateFilter(value, 'long');
    const formatTime = (value) => formatDateFilter(value, 'short');
    const confidenceVariant = (value) =>
        value === 'high' ? 'destructive' : value === 'medium' ? 'secondary' : 'outline';
    const evidenceIcon = (kind) =>
        ({ 'resource-burst': Download, 'world-change': MapPin, 'join-activity': LogIn })[kind] || TriangleAlert;
    const evidenceTitle = (item) => {
        if (item.kind === 'warning') return t(`view.tools.crash_investigator.evidence.warning_${item.category}`);
        if (item.kind === 'resource-burst')
            return t('view.tools.crash_investigator.evidence.resource_burst', {
                count: item.count,
                seconds: item.windowSeconds
            });
        if (item.kind === 'world-change') return t('view.tools.crash_investigator.evidence.world_change');
        return t('view.tools.crash_investigator.evidence.join_activity', { count: item.count });
    };
    const evidenceDescription = (item) => {
        if (item.kind === 'warning') return item.message;
        if (item.kind === 'world-change') return item.worldName || item.location;
        return '';
    };
    const openWorld = (location) => {
        const worldId = String(location).split(':')[0];
        if (worldId.startsWith('wrld_')) showWorldDialog(worldId);
    };

    onMounted(loadIncidents);
</script>
