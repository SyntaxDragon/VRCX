<template>
    <div class="x-container x-container--auto-height flex min-h-0 flex-col">
        <div class="mb-4 flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" class="mr-2" @click="router.push({ name: 'tools' })">
                <ArrowLeft />
                {{ t('nav_tooltip.tools') }}
            </Button>
            <div class="min-w-0 flex-1">
                <h1 class="header">{{ t('view.tools.scrapbook.title') }}</h1>
                <p class="mt-1 text-sm text-muted-foreground">{{ t('view.tools.scrapbook.description') }}</p>
            </div>
            <Button variant="outline" size="sm" :disabled="loading" @click="loadInitial">
                <RefreshCw :class="{ 'animate-spin': loading }" />
                {{ t('common.refresh') }}
            </Button>
        </div>

        <div v-if="loading && sessions.length === 0" class="flex flex-1 items-center justify-center">
            <Spinner />
        </div>
        <div v-else-if="error" class="m-auto max-w-lg rounded-lg border border-destructive/40 p-5 text-center">
            <p class="text-sm text-destructive">{{ t('view.tools.scrapbook.load_error') }}</p>
            <Button class="mt-3" variant="outline" size="sm" @click="loadInitial">
                {{ t('view.tools.scrapbook.retry') }}
            </Button>
        </div>
        <DataTableEmpty v-else-if="sessions.length === 0" class="m-auto" type="nodata" />

        <div v-else class="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 pb-4">
            <Card v-for="session in sessions" :key="session.id" class="overflow-hidden">
                <CardHeader class="gap-3 border-b bg-muted/20">
                    <div class="flex flex-wrap items-start gap-2">
                        <div class="min-w-0 flex-1">
                            <Input
                                v-model="annotationFor(session).title"
                                class="max-w-xl font-semibold"
                                :placeholder="defaultTitle(session)"
                                :aria-label="t('view.tools.scrapbook.session_title')" />
                            <div class="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                                <span>{{ formatDateFilter(session.start, 'long') }}</span>
                                <Badge variant="outline"><Clock /> {{ timeToText(session.end - session.start) }}</Badge>
                                <Badge variant="outline"><MapPin /> {{ session.segments.length }}</Badge>
                                <Badge variant="outline"><Users /> {{ session.people.length }}</Badge>
                                <Badge v-if="session.media.length" variant="outline">
                                    <Play /> {{ session.media.length }}
                                </Badge>
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" @click="saveAnnotation(session)">
                                <Save /> {{ t('view.tools.scrapbook.save') }}
                            </Button>
                            <Button variant="outline" size="sm" @click="copySession(session)">
                                <Copy /> {{ t('view.tools.scrapbook.copy_markdown') }}
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent class="grid gap-5 pt-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.6fr)]">
                    <div class="min-w-0 space-y-5">
                        <section>
                            <h2 class="mb-2 text-sm font-semibold">{{ t('view.tools.scrapbook.world_timeline') }}</h2>
                            <ol class="space-y-2 border-l border-border pl-4">
                                <li v-for="segment in session.segments" :key="segment.id" class="relative min-w-0">
                                    <span class="absolute -left-[1.18rem] top-1.5 size-2 rounded-full bg-primary" />
                                    <Location
                                        :location="segment.location"
                                        :hint="segment.worldName"
                                        :grouphint="segment.groupName"
                                        enable-context-menu />
                                    <span class="mt-0.5 block text-xs text-muted-foreground">
                                        {{ formatDateFilter(segment.created_at, 'long') }} ·
                                        {{ timeToText(segment.duration) }}
                                    </span>
                                </li>
                            </ol>
                        </section>

                        <section v-if="session.people.length">
                            <h2 class="mb-2 text-sm font-semibold">{{ t('view.tools.scrapbook.people') }}</h2>
                            <div class="flex flex-wrap gap-1.5">
                                <Badge
                                    v-for="person in session.people"
                                    :key="person.userId"
                                    :variant="person.isFavorite ? 'default' : 'secondary'">
                                    {{ person.displayName }}
                                </Badge>
                            </div>
                        </section>

                        <section v-if="session.media.length">
                            <h2 class="mb-2 text-sm font-semibold">{{ t('view.tools.scrapbook.media') }}</h2>
                            <div class="space-y-1">
                                <button
                                    v-for="(item, index) in session.media"
                                    :key="`${item.created_at}-${index}`"
                                    type="button"
                                    class="block max-w-full truncate text-left text-sm text-primary hover:underline disabled:text-foreground"
                                    :disabled="!item.url"
                                    @click="item.url && openExternalLink(item.url)">
                                    {{ item.name }}
                                </button>
                            </div>
                        </section>

                        <section>
                            <div class="mb-2 flex items-center justify-between gap-2">
                                <h2 class="text-sm font-semibold">{{ t('view.tools.scrapbook.photos') }}</h2>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    :disabled="photoState(session).loading"
                                    @click="findPhotos(session)">
                                    <Images />
                                    {{
                                        photoState(session).loaded
                                            ? t('view.tools.scrapbook.refresh_photos')
                                            : t('view.tools.scrapbook.find_photos')
                                    }}
                                </Button>
                            </div>
                            <div
                                v-if="photoState(session).loading"
                                class="flex items-center gap-2 text-sm text-muted-foreground">
                                <Spinner /> {{ t('view.tools.scrapbook.scanning_photos') }}
                            </div>
                            <ScreenshotGrid
                                v-else-if="photoState(session).items.length"
                                class="max-h-72"
                                :items="photoState(session).items"
                                @select="openPhoto(session, $event)" />
                            <p v-else-if="photoState(session).loaded" class="text-sm text-muted-foreground">
                                {{ t('view.tools.scrapbook.no_photos') }}
                            </p>
                        </section>
                    </div>

                    <section class="min-w-0">
                        <label class="mb-2 block text-sm font-semibold">{{ t('view.tools.scrapbook.notes') }}</label>
                        <Textarea
                            v-model="annotationFor(session).notes"
                            class="min-h-40 resize-y"
                            :placeholder="t('view.tools.scrapbook.notes_placeholder')" />
                        <p class="mt-2 text-xs text-muted-foreground">{{ t('view.tools.scrapbook.local_only') }}</p>
                    </section>
                </CardContent>
            </Card>

            <div class="flex justify-center pt-2">
                <Button v-if="hasMore" variant="outline" :disabled="loading" @click="loadMore">
                    <Spinner v-if="loading" />
                    {{ t('common.load_more') }}
                </Button>
                <span v-else class="text-xs text-muted-foreground">{{ t('common.no_more') }}</span>
            </div>
        </div>
    </div>
</template>

<script setup>
    import { computed, onMounted, reactive, ref } from 'vue';
    import { useRouter } from 'vue-router';
    import { useI18n } from 'vue-i18n';
    import { toast } from 'vue-sonner';
    import { ArrowLeft, Clock, Copy, Images, MapPin, Play, RefreshCw, Save, Users } from 'lucide-vue-next';

    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { Card, CardContent, CardHeader } from '@/components/ui/card';
    import DataTableEmpty from '@/components/ui/data-table/DataTableEmpty.vue';
    import { Input } from '@/components/ui/input';
    import { Spinner } from '@/components/ui/spinner';
    import { Textarea } from '@/components/ui/textarea';
    import Location from '@/components/Location.vue';
    import { useGalleryStore } from '@/stores';
    import { database } from '@/services/database';
    import configRepository from '@/services/config';
    import { copyToClipboard, formatDateFilter, openExternalLink, timeToText } from '@/shared/utils';
    import { buildGameLogSessions } from '../GameLog/sessions/buildGameLogSessions';
    import ScreenshotGrid from './components/ScreenshotGrid.vue';
    import { buildScrapbookSessions, isPhotoInSession, sessionToMarkdown } from './sessionScrapbook';

    const PAGE_SIZE = 20;
    const ANNOTATIONS_KEY = 'VRCX_sessionScrapbookAnnotations';
    const router = useRouter();
    const { t } = useI18n();
    const { showFullscreenImageDialog } = useGalleryStore();

    const segments = ref([]);
    const cursor = ref(null);
    const loading = ref(false);
    const hasMore = ref(true);
    const error = ref(false);
    const annotations = reactive({});
    const photos = reactive({});
    const sessions = computed(() => buildScrapbookSessions(segments.value));

    function annotationFor(session) {
        if (!annotations[session.id]) annotations[session.id] = { title: '', notes: '' };
        return annotations[session.id];
    }

    function photoState(session) {
        if (!photos[session.id]) photos[session.id] = { loading: false, loaded: false, items: [] };
        return photos[session.id];
    }

    function defaultTitle(session) {
        const world = session.segments[0]?.worldName;
        return world
            ? `${formatDateFilter(session.start, 'short')} · ${world}`
            : formatDateFilter(session.start, 'long');
    }

    async function fetchBatch(reset = false) {
        if (loading.value) return;
        loading.value = true;
        error.value = false;
        try {
            if (reset) {
                cursor.value = null;
                segments.value = [];
                hasMore.value = true;
            }
            const locations = await database.getSessionsLocationSegments(cursor.value, PAGE_SIZE + 1);
            hasMore.value = locations.length > PAGE_SIZE;
            if (hasMore.value) locations.pop();
            if (!locations.length) {
                hasMore.value = false;
                return;
            }

            cursor.value = locations.at(-1).id;
            const epochs = locations.map((item) => Date.parse(item.created_at)).filter(Number.isFinite);
            const afterDate = new Date(Math.min(...epochs) - 1000).toISOString();
            const beforeDate = new Date(
                Math.max(...locations.map((item) => Date.parse(item.created_at) + (Number(item.time) || 0))) + 1000
            ).toISOString();
            const events = await database.getSessionsEventsForSegments(
                [...new Set(locations.map((item) => item.location).filter(Boolean))],
                afterDate,
                beforeDate
            );
            const batch = buildGameLogSessions(locations, events).segments;
            const byId = new Map([...segments.value, ...batch].map((item) => [item.id, item]));
            segments.value = [...byId.values()];
        } catch (cause) {
            console.error('Failed to load session scrapbook', cause);
            error.value = true;
        } finally {
            loading.value = false;
        }
    }

    async function loadInitial() {
        await fetchBatch(true);
    }

    async function loadMore() {
        await fetchBatch(false);
    }

    async function saveAnnotation(session) {
        annotationFor(session);
        await configRepository.setObject(ANNOTATIONS_KEY, { ...annotations });
        toast.success(t('view.tools.scrapbook.saved'));
    }

    function copySession(session) {
        copyToClipboard(sessionToMarkdown(session, annotationFor(session)), t('view.tools.scrapbook.markdown_copied'));
    }

    async function mapLimited(items, mapper, limit = 4) {
        const output = [];
        let index = 0;
        async function worker() {
            while (index < items.length) {
                const current = index++;
                const result = await mapper(items[current]);
                if (result) output.push(result);
            }
        }
        await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
        return output;
    }

    async function findPhotos(session) {
        const state = photoState(session);
        state.loading = true;
        try {
            const worldIds = [...new Set(session.segments.map((item) => item.worldId).filter(Boolean))];
            const resultSets = await Promise.all(
                worldIds.map((worldId) => AppApi.FindScreenshotsBySearch(worldId, 3).then(JSON.parse))
            );
            const paths = [...new Set(resultSets.flat())];
            const matches = await mapLimited(paths, async (filePath) => {
                try {
                    const metadata = JSON.parse(await AppApi.GetScreenshotMetadata(filePath));
                    let timestamp = metadata.timestamp;
                    if (!timestamp) {
                        const extra = JSON.parse(await AppApi.GetExtraScreenshotData(filePath, false));
                        timestamp = extra.creationDate;
                    }
                    if (!isPhotoInSession(timestamp, session)) return null;
                    return {
                        filePath,
                        caption: [metadata.world?.name, formatDateFilter(timestamp, 'short')]
                            .filter(Boolean)
                            .join(' · ')
                    };
                } catch {
                    return null;
                }
            });
            state.items = matches;
            state.loaded = true;
        } catch (cause) {
            console.error('Failed to find scrapbook photos', cause);
            toast.error(t('view.tools.scrapbook.photo_error'));
        } finally {
            state.loading = false;
        }
    }

    async function openPhoto(session, index) {
        const item = photoState(session).items[index];
        if (!item) return;
        const dataUrl = await AppApi.GetImageBase64(item.filePath);
        if (dataUrl) showFullscreenImageDialog(dataUrl);
    }

    onMounted(async () => {
        Object.assign(annotations, (await configRepository.getObject(ANNOTATIONS_KEY, {})) || {});
        await loadInitial();
    });
</script>
