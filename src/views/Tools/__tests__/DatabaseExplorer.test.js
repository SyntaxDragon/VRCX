import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    runReadOnlyQuery: vi.fn()
}));

vi.mock('vue-router', () => ({
    useRouter: () => ({ push: mocks.push })
}));

vi.mock('vue-i18n', () => ({
    useI18n: () => ({ t: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key) })
}));

vi.mock('../../../services/databaseExplorer', async (importOriginal) => ({
    ...(await importOriginal()),
    runReadOnlyQuery: mocks.runReadOnlyQuery
}));

import DatabaseExplorer from '../DatabaseExplorer.vue';

describe('DatabaseExplorer', () => {
    beforeEach(() => {
        mocks.push.mockReset();
        mocks.runReadOnlyQuery.mockReset();
        mocks.runReadOnlyQuery.mockImplementation(async (sql) => {
            if (sql.includes('sqlite_schema')) {
                return {
                    columns: ['name', 'type', 'sql'],
                    rows: [['test_table', 'table', 'CREATE TABLE test_table (id INTEGER)']],
                    truncated: false,
                    maxRows: 5000
                };
            }
            if (sql.includes('pragma_table_info')) {
                return {
                    columns: ['name', 'type', 'notnull', 'dflt_value', 'pk'],
                    rows: [['id', 'INTEGER', 1, null, 1]],
                    truncated: false,
                    maxRows: 5000
                };
            }
            return {
                columns: ['id'],
                rows: [[42]],
                truncated: false,
                maxRows: 500
            };
        });
    });

    test('loads the schema and displays rows when a table is selected', async () => {
        const wrapper = mount(DatabaseExplorer);
        await flushPromises();

        const tableButton = wrapper.findAll('button').find((button) => button.text().includes('test_table'));
        expect(tableButton).toBeTruthy();
        await tableButton.trigger('click');
        await flushPromises();

        expect(mocks.runReadOnlyQuery).toHaveBeenCalledWith(expect.stringContaining('FROM "test_table"'), 500);
        expect(wrapper.text()).toContain('42');
        expect(wrapper.text()).toContain('INTEGER');
    });
});
