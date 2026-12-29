<template>
    <div class="x-container flex min-h-0 flex-col overflow-hidden">
        <div class="mb-3 flex shrink-0 items-center gap-2 ml-2">
            <Button variant="ghost" size="sm" class="mr-3" @click="goBack">
                <ArrowLeft />
                {{ t('nav_tooltip.tools') }}
            </Button>
            <span class="header">{{ t('view.tools.database.header') }}</span>
            <Badge variant="secondary" class="ml-1">{{ t('view.tools.database.read_only') }}</Badge>
        </div>

        <div class="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)] gap-3">
            <aside class="flex min-h-0 flex-col rounded-xl border bg-card/40 p-2">
                <div class="mb-2 flex items-center gap-1.5">
                    <Input v-model="schemaSearch" class="h-8" :placeholder="t('view.tools.database.search_schema')" />
                    <Button size="icon-sm" variant="ghost" :disabled="schemaLoading" @click="loadSchema">
                        <Spinner v-if="schemaLoading" class="size-4" />
                        <RefreshCw v-else class="size-4" />
                    </Button>
                </div>

                <div class="min-h-0 flex-1 overflow-y-auto pr-1">
                    <button
                        v-for="entry in filteredSchema"
                        :key="`${entry.type}:${entry.name}`"
                        type="button"
                        class="mb-0.5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent"
                        :class="{ 'bg-accent text-accent-foreground': selectedEntry?.name === entry.name }"
                        @click="selectEntry(entry)">
                        <TableProperties v-if="entry.type === 'table'" class="size-3.5 shrink-0" />
                        <Eye v-else class="size-3.5 shrink-0" />
                        <span class="min-w-0 flex-1 truncate">{{ entry.name }}</span>
                        <span class="text-[10px] uppercase text-muted-foreground">{{ entry.type }}</span>
                    </button>
                </div>

                <div v-if="selectedColumns.length" class="mt-2 shrink-0 border-t pt-2">
                    <div class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {{ t('view.tools.database.columns') }}
                    </div>
                    <div class="max-h-36 overflow-y-auto text-xs">
                        <div
                            v-for="column in selectedColumns"
                            :key="column.name"
                            class="flex items-center justify-between gap-2 py-0.5">
                            <span class="min-w-0 truncate" :title="column.name">{{ column.name }}</span>
                            <span class="shrink-0 text-[10px] text-muted-foreground">{{ column.type || 'ANY' }}</span>
                        </div>
                    </div>
                </div>
            </aside>

            <main class="flex min-h-0 min-w-0 flex-col gap-3">
                <section class="shrink-0 rounded-xl border bg-card/40 p-3">
                    <div class="mb-2 flex items-center justify-between gap-3">
                        <span class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {{ t('view.tools.database.query') }}
                        </span>
                        <span class="text-[10px] text-muted-foreground">
                            {{ t('view.tools.database.query_shortcut') }}
                        </span>
                    </div>
                    <Textarea
                        v-model="sql"
                        class="min-h-28 resize-y font-mono text-xs"
                        spellcheck="false"
                        :placeholder="t('view.tools.database.query_placeholder')"
                        @keydown.ctrl.enter.prevent="executeQuery"
                        @keydown.meta.enter.prevent="executeQuery" />
                    <div class="mt-2 flex items-center justify-between gap-3">
                        <span class="text-xs text-muted-foreground">{{ t('view.tools.database.safety_hint') }}</span>
                        <div class="flex items-center gap-2">
                            <label class="text-xs text-muted-foreground" for="database-query-limit">
                                {{ t('view.tools.database.row_limit') }}
                            </label>
                            <Input
                                id="database-query-limit"
                                v-model="rowLimit"
                                type="number"
                                min="1"
                                max="5000"
                                class="h-8 w-24" />
                            <Button size="sm" :disabled="queryLoading || !sql.trim()" @click="executeQuery">
                                <Spinner v-if="queryLoading" class="size-4" />
                                <Play v-else class="size-4" />
                                {{ t('view.tools.database.run') }}
                            </Button>
                        </div>
                    </div>
                </section>

                <Alert v-if="queryError" variant="destructive" class="shrink-0">
                    <TriangleAlert />
                    <AlertTitle>{{ t('view.tools.database.query_failed') }}</AlertTitle>
                    <AlertDescription class="break-all">{{ queryError }}</AlertDescription>
                </Alert>

                <section class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card/40">
                    <div class="flex shrink-0 items-center justify-between gap-3 border-b px-3 py-2">
                        <div class="flex items-center gap-2 text-xs text-muted-foreground">
                            <span class="font-medium text-foreground">{{ t('view.tools.database.results') }}</span>
                            <span v-if="queryResult">{{
                                t('view.tools.database.row_count', { count: queryResult.rows.length })
                            }}</span>
                            <Badge v-if="queryResult?.truncated" variant="outline">
                                {{ t('view.tools.database.truncated', { count: queryResult.maxRows }) }}
                            </Badge>
                            <span v-if="queryDuration !== null">{{ queryDuration }} ms</span>
                        </div>
                        <Button size="sm" variant="outline" :disabled="!queryResult?.rows.length" @click="exportCsv">
                            <Download class="size-4" />
                            {{ t('view.tools.database.export_csv') }}
                        </Button>
                    </div>

                    <div
                        v-if="queryResult?.columns.length && queryResult.rows.length"
                        class="min-h-0 flex-1 overflow-auto">
                        <Table class="w-max min-w-full">
                            <TableHeader class="sticky top-0 z-10 bg-background">
                                <TableRow>
                                    <TableHead class="w-12 bg-background text-right">#</TableHead>
                                    <TableHead
                                        v-for="(column, columnIndex) in queryResult.columns"
                                        :key="`${column}:${columnIndex}`"
                                        class="min-w-32 bg-background">
                                        {{ column || `column_${Number(columnIndex) + 1}` }}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <TableRow v-for="(row, rowIndex) in queryResult.rows" :key="rowIndex">
                                    <TableCell class="text-right text-muted-foreground">{{
                                        Number(rowIndex) + 1
                                    }}</TableCell>
                                    <TableCell
                                        v-for="(_column, columnIndex) in queryResult.columns"
                                        :key="columnIndex"
                                        class="max-w-120 align-top font-mono text-xs whitespace-pre-wrap break-all">
                                        <span v-if="row[columnIndex] === null" class="italic text-muted-foreground"
                                            >NULL</span
                                        >
                                        <span v-else>{{ formatCell(row[columnIndex]) }}</span>
                                    </TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </div>
                    <div v-else class="grid min-h-0 flex-1 place-items-center text-sm text-muted-foreground">
                        {{ queryResult ? t('view.tools.database.no_rows') : t('view.tools.database.select_or_query') }}
                    </div>
                </section>
            </main>
        </div>
    </div>
</template>

<script setup>
    import { computed, onMounted, ref } from 'vue';
    import { useI18n } from 'vue-i18n';
    import { useRouter } from 'vue-router';
    import { ArrowLeft, Download, Eye, Play, RefreshCw, TableProperties, TriangleAlert } from 'lucide-vue-next';

    import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Spinner } from '@/components/ui/spinner';
    import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
    import { Textarea } from '@/components/ui/textarea';
    import { formatCsvField } from '@/shared/utils/csv';
    import { quoteSqlIdentifier, quoteSqlString, runReadOnlyQuery } from '@/services/databaseExplorer';

    const { t } = useI18n();
    const router = useRouter();

    const schema = ref([]);
    const schemaSearch = ref('');
    const schemaLoading = ref(false);
    const selectedEntry = ref(null);
    const selectedColumns = ref([]);
    const sql = ref('');
    const rowLimit = ref(500);
    const queryLoading = ref(false);
    const queryError = ref('');
    const queryResult = ref(null);
    const queryDuration = ref(null);

    const filteredSchema = computed(() => {
        const search = schemaSearch.value.trim().toLocaleLowerCase();
        if (!search) return schema.value;
        return schema.value.filter((entry) => entry.name.toLocaleLowerCase().includes(search));
    });

    onMounted(loadSchema);

    function goBack() {
        router.push({ name: 'tools' });
    }

    async function loadSchema() {
        schemaLoading.value = true;
        try {
            const result = await runReadOnlyQuery(
                "SELECT name, type, sql FROM sqlite_schema WHERE type IN ('table', 'view') ORDER BY type, name",
                5000
            );
            schema.value = result.rows.map((row) => ({ name: String(row[0]), type: String(row[1]), sql: row[2] }));
        } catch (err) {
            queryError.value = getErrorMessage(err);
        } finally {
            schemaLoading.value = false;
        }
    }

    async function selectEntry(entry) {
        selectedEntry.value = entry;
        sql.value = `SELECT *\nFROM ${quoteSqlIdentifier(entry.name)}\nLIMIT ${normalizedRowLimit()}`;
        await Promise.all([loadColumns(entry.name), executeQuery()]);
    }

    async function loadColumns(tableName) {
        try {
            const result = await runReadOnlyQuery(
                `SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(${quoteSqlString(tableName)}) ORDER BY cid`,
                5000
            );
            if (selectedEntry.value?.name !== tableName) return;
            selectedColumns.value = result.rows.map((row) => ({
                name: String(row[0]),
                type: String(row[1] ?? ''),
                notNull: Boolean(row[2]),
                defaultValue: row[3],
                primaryKey: Boolean(row[4])
            }));
        } catch (err) {
            selectedColumns.value = [];
            queryError.value = getErrorMessage(err);
        }
    }

    async function executeQuery() {
        if (queryLoading.value || !sql.value.trim()) return;

        queryLoading.value = true;
        queryError.value = '';
        const startedAt = performance.now();
        try {
            queryResult.value = await runReadOnlyQuery(sql.value, normalizedRowLimit());
        } catch (err) {
            queryResult.value = null;
            queryError.value = getErrorMessage(err);
        } finally {
            queryDuration.value = Math.round(performance.now() - startedAt);
            queryLoading.value = false;
        }
    }

    function normalizedRowLimit() {
        return Math.min(5000, Math.max(1, Math.trunc(Number(rowLimit.value)) || 500));
    }

    function formatCell(value) {
        if (typeof value === 'object') {
            try {
                return JSON.stringify(value);
            } catch {
                return String(value);
            }
        }
        return String(value);
    }

    function exportCsv() {
        if (!queryResult.value?.rows.length) return;

        const lines = [queryResult.value.columns.map(formatCsvField).join(',')];
        for (const row of queryResult.value.rows) {
            lines.push(row.map((value) => formatCsvField(formatCell(value))).join(','));
        }

        const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `vrcx-query-${new Date().toISOString().replaceAll(':', '-')}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    }

    function getErrorMessage(err) {
        return err instanceof Error ? err.message : String(err);
    }
</script>
