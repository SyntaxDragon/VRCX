<template>
    <div class="flex h-full min-h-0 flex-col rounded-xl bg-(--profile-card)">
        <div class="flex shrink-0 items-center gap-2 border-b p-3">
            <div class="min-w-0 flex-1">
                <h3 class="text-sm font-semibold">{{ t('dialog.world.photos.header') }}</h3>
                <p class="text-xs text-muted-foreground">
                    {{ t('dialog.world.photos.count', { count: items.length }) }}
                </p>
            </div>
            <Button
                variant="outline"
                size="sm"
                :disabled="loading || !worldId"
                :aria-label="t('dialog.world.photos.refresh')"
                @click="loadPhotos(true)">
                <RefreshCw :class="{ 'animate-spin': loading }" />
                {{ t('dialog.world.photos.refresh') }}
            </Button>
        </div>

        <div
            v-if="loading && !loaded"
            class="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            {{ t('dialog.world.photos.scanning') }}
        </div>
        <div v-else-if="error" class="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p class="text-sm text-destructive">{{ t('dialog.world.photos.load_error') }}</p>
            <Button variant="outline" size="sm" @click="loadPhotos(true)">
                {{ t('dialog.world.photos.retry') }}
            </Button>
        </div>
        <div v-else-if="loaded && items.length === 0" class="flex flex-1 items-center justify-center p-6">
            <div class="text-center text-sm text-muted-foreground">
                <Images class="mx-auto mb-2 size-8 opacity-60" />
                <p>{{ t('dialog.world.photos.empty') }}</p>
                <p class="mt-1 text-xs">{{ t('dialog.world.photos.empty_hint') }}</p>
            </div>
        </div>
        <ScreenshotGrid v-else class="min-h-0 flex-1 p-2" :items="items" @select="openPhoto" />
    </div>
</template>

<script setup>
    import { ref, watch } from 'vue';
    import { Images, RefreshCw } from 'lucide-vue-next';
    import { useI18n } from 'vue-i18n';

    import { Button } from '@/components/ui/button';
    import { Spinner } from '@/components/ui/spinner';
    import ScreenshotGrid from '@/views/Tools/components/ScreenshotGrid.vue';
    import { useGalleryStore } from '@/stores';
    import { formatDateFilter } from '@/shared/utils';
    import { buildWorldPhotoItems } from './worldPhotos';

    const props = defineProps({
        worldId: { type: String, required: true },
        worldName: { type: String, default: '' }
    });

    const { t } = useI18n();
    const { showFullscreenImageDialog } = useGalleryStore();
    const items = ref([]);
    const loading = ref(false);
    const loaded = ref(false);
    const error = ref(false);
    let requestId = 0;

    async function loadPhotos(force = false) {
        if (!props.worldId || loading.value || (loaded.value && !force)) return;
        const activeRequest = ++requestId;
        loading.value = true;
        error.value = false;
        try {
            const paths = JSON.parse(await AppApi.FindScreenshotsBySearch(props.worldId, 3));
            const photos = await buildWorldPhotoItems(paths, {
                getMetadata: (filePath) => AppApi.GetScreenshotMetadata(filePath),
                getExtraData: (filePath) => AppApi.GetExtraScreenshotData(filePath, false)
            });
            if (activeRequest !== requestId) return;
            items.value = photos.map((photo) => ({
                ...photo,
                caption: photo.timestamp
                    ? formatDateFilter(photo.timestamp, 'short')
                    : photo.worldName || props.worldName
            }));
            loaded.value = true;
        } catch (cause) {
            if (activeRequest !== requestId) return;
            console.error('Failed to load local world photos', cause);
            error.value = true;
        } finally {
            if (activeRequest === requestId) loading.value = false;
        }
    }

    async function openPhoto(index) {
        const photo = items.value[index];
        if (!photo) return;
        const dataUrl = await AppApi.GetImageBase64(photo.filePath);
        if (dataUrl) showFullscreenImageDialog(dataUrl);
    }

    watch(
        () => props.worldId,
        () => {
            requestId++;
            items.value = [];
            loaded.value = false;
            loading.value = false;
            error.value = false;
        }
    );

    defineExpose({ loadPhotos });
</script>
