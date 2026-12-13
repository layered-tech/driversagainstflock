<script setup>
import DafButton from '@/Components/Daf/DafButton.vue';
import AreaDialog from '@/Components/Moderation/AreaDialog.vue';
import ModerationMap from '@/Components/Moderation/ModerationMap.vue';
import ModerationLayout from '@/Layouts/ModerationLayout.vue';
import ModerationPageHeader from '@/Components/Moderation/ModerationPageHeader.vue';
import { flagMapNodes } from '@/moderationFlags';
import DafIcon from '@/Components/Daf/DafIcon.vue';
import { computed } from 'vue';
import { Head, Link } from '@inertiajs/vue3';
import {
    changesetNodes,
    locationLabel,
    moderationDetailNodes,
} from '@/moderation';
import {
    Combobox,
    ComboboxInput,
    ComboboxOption,
    ComboboxOptions,
} from '@headlessui/vue';

const props = defineProps({
    listing: { type: Object, required: true },
    columns: { type: Array, required: true },
});
const {
    view,
    title,
    isChangesets,
    isNodes,
    groups,
    filtersActive,
    state,
    loading,
    areaSearch,
    matchingAreas,
    selectedAreas,
    operatorSearch,
    operatorSuggestions,
    selectOperator,
    selectedSources,
    changeSource,
    hiddenColumns,
    columnOptions,
    columnVisible,
    toggleColumn,
    selectArea,
    expanded,
    details,
    detailErrors,
    detailLoading,
    selectedNodes,
    areaDialog,
    apply,
    debounce,
    toggle,
    clear,
    sort,
    rowKey,
    loadDetails,
    expand,
    page,
    ruleOptions,
    records,
    counts,
    source,
} = props.listing;
const fixedColumnWidths = {
    node: 96,
    severity: 78,
    direction: 72,
    detected: 72,
    actions: 196,
    expand: 36,
};
const flexibleColumnWeights = { rules: 1.4, operator: 1, editor: 1.1 };
function flaggedColumnWidth(key) {
    if (fixedColumnWidths[key]) return `${fixedColumnWidths[key]}px`;
    const fixedWidth = props.columns.reduce(
        (sum, [, , column]) => sum + (fixedColumnWidths[column] || 0),
        0,
    );
    const totalWeight = props.columns.reduce(
        (sum, [, , column]) => sum + (flexibleColumnWeights[column] || 0),
        0,
    );
    const fraction = flexibleColumnWeights[key] / totalWeight;
    return `calc(${fraction * 100}% - ${fraction * fixedWidth}px)`;
}
const flaggedMinWidth = computed(() =>
    props.columns.reduce(
        (width, [, , key]) =>
            width +
            ({
                node: 96,
                rules: 170,
                severity: 78,
                direction: 72,
                operator: 110,
                editor: 120,
                detected: 80,
                actions: 186,
                expand: 36,
            }[key] || 0),
        24,
    ),
);
</script>
<template>
    <ModerationLayout :counts="counts" :view="view" navigation>
        <Head :title="`${title} · DAF Moderation`"
            ><meta content="noindex, nofollow" name="robots"
        /></Head>
        <div class="moderation-page">
            <ModerationPageHeader :listing="listing" />
            <p
                v-if="page.props.errors?.flag"
                class="px-6 py-3 text-sm text-[var(--alert-600)]"
                role="alert"
            >
                {{ page.props.errors.flag }}
            </p>

            <form
                v-if="!['audit', 'profile'].includes(view)"
                class="sticky top-[var(--internal-header-height)] z-20 flex flex-col gap-2.5 border-b border-daf-border bg-[color-mix(in_oklab,var(--surface-page)_95%,transparent)] px-4 pb-3.5 pt-3 backdrop-blur-xl sm:px-6"
                @submit.prevent="apply()"
            >
                <div
                    v-if="view !== 'areas' && !$slots.filters"
                    class="flex flex-wrap items-center gap-x-[18px] gap-y-2.5"
                >
                    <div
                        v-for="group in groups"
                        :key="group.key"
                        class="flex flex-wrap items-center gap-[5px]"
                    >
                        <span class="mod-label mr-1">{{ group.label }}</span
                        ><button
                            v-for="option in group.options"
                            :key="option"
                            :aria-pressed="
                                (state[group.key] || []).includes(option)
                            "
                            :class="[
                                'mod-chip',
                                (state[group.key] || []).includes(option) &&
                                    'mod-chip-active',
                            ]"
                            type="button"
                            @click="toggle(group.key, option)"
                        >
                            {{
                                {
                                    added: 'Adds',
                                    modified: 'Updates',
                                    deleted: 'Deletes',
                                }[option] || option
                            }}
                        </button>
                    </div>
                    <template v-if="['nodes', 'flagged'].includes(view)">
                        <details class="relative order-last">
                            <summary class="mod-chip cursor-pointer list-none">
                                {{
                                    state.area_scope === 'my'
                                        ? 'My Areas'
                                        : 'All Areas'
                                }}
                                <DafIcon
                                    :size="12"
                                    class="ml-1"
                                    name="chevron-down"
                                />
                            </summary>
                            <div
                                class="absolute left-0 top-8 z-30 flex w-[160px] flex-col rounded-dafMd border border-daf-border bg-daf-surface-card p-1 shadow-dafFloat"
                            >
                                <button
                                    v-for="[scope, label] in [
                                        ['', 'All Areas'],
                                        ['my', 'My Areas'],
                                    ]"
                                    :key="scope"
                                    :aria-pressed="
                                        (state.area_scope || '') === scope
                                    "
                                    class="rounded-dafXs px-3 py-2 text-left text-xs hover:bg-[var(--brand-soft)]"
                                    type="button"
                                    @click="
                                        apply({
                                            area_scope: scope,
                                            area: '',
                                            locations: [],
                                        });
                                        $event.currentTarget.closest(
                                            'details',
                                        ).open = false;
                                    "
                                >
                                    {{ label }}
                                </button>
                            </div>
                        </details>
                    </template>
                    <template v-if="view === 'flagged'">
                        <div class="flex flex-wrap items-center gap-[5px]">
                            <span class="mod-label mr-1">Source</span>
                            <button
                                v-for="[source, label] in [
                                    ['rule', 'Rule checks'],
                                    ['alpr_presence', 'User reports'],
                                ]"
                                :key="source"
                                :aria-pressed="selectedSources.includes(source)"
                                :class="[
                                    'mod-chip',
                                    selectedSources.includes(source) &&
                                        'mod-chip-active',
                                ]"
                                type="button"
                                @click="changeSource(source)"
                            >
                                {{ label }}
                            </button>
                        </div>
                        <template v-if="state.flag_source === 'alpr_presence'">
                            <label
                                class="flex items-center gap-[5px] text-xs font-semibold text-daf-text-secondary"
                                >Review state
                                <select
                                    :value="state.report_state || 'open'"
                                    aria-label="Report review state"
                                    class="mod-input !h-7 !w-auto !px-3 !text-xs"
                                    @change="
                                        apply({
                                            report_state: $event.target.value,
                                        })
                                    "
                                >
                                    <option value="open">Open</option>
                                    <option value="dismissed">Dismissed</option>
                                    <option value="all">All</option>
                                </select>
                            </label>
                            <label
                                class="flex items-center gap-[5px] text-xs font-semibold text-daf-text-secondary"
                                >Report received
                                <select
                                    :value="state.report_window || ''"
                                    aria-label="Report received window"
                                    class="mod-input !h-7 !w-auto !px-3 !text-xs"
                                    @change="
                                        apply({
                                            report_window: $event.target.value,
                                        })
                                    "
                                >
                                    <option value="">Any report time</option>
                                    <option value="24h">Last 24 h</option>
                                    <option value="7d">Last 7 d</option>
                                    <option value="30d">Last 30 d</option>
                                </select>
                            </label>
                        </template>
                    </template>
                    <template v-if="view === 'flagged'">
                        <div class="flex flex-wrap items-center gap-[5px]">
                            <span class="mod-label mr-1">Rule</span>
                            <button
                                v-for="rule in ruleOptions"
                                :key="rule.id"
                                :aria-pressed="
                                    (state.rules || [])
                                        .map(Number)
                                        .includes(rule.id)
                                "
                                :class="[
                                    'mod-chip',
                                    (state.rules || [])
                                        .map(Number)
                                        .includes(rule.id) && 'mod-chip-active',
                                ]"
                                type="button"
                                @click="
                                    state.rules = (state.rules || []).map(
                                        Number,
                                    );
                                    toggle('rules', rule.id);
                                "
                            >
                                {{ rule.name }}
                            </button>
                            <span
                                v-if="!ruleOptions.length"
                                class="text-xs text-daf-text-tertiary"
                                >No active rules</span
                            >
                        </div>
                        <div class="flex flex-wrap items-center gap-[5px]">
                            <span class="mod-label mr-1">Severity</span>
                            <button
                                v-for="severity in ['High', 'Medium', 'Low']"
                                :key="severity"
                                :aria-pressed="
                                    (state.severities || []).includes(severity)
                                "
                                :class="[
                                    'mod-chip',
                                    (state.severities || []).includes(
                                        severity,
                                    ) && 'mod-chip-active',
                                ]"
                                type="button"
                                @click="toggle('severities', severity)"
                            >
                                {{ severity }}
                            </button>
                        </div>
                    </template>
                    <div v-if="isNodes" class="flex items-center gap-[5px]">
                        <span class="mod-label mr-1">Direction</span
                        ><input
                            v-model="state.direction_from"
                            aria-label="Direction from"
                            class="mod-input !h-7 !w-[58px] !px-2 text-center !text-xs"
                            max="359"
                            min="0"
                            placeholder="0°"
                            type="number"
                            @input="debounce"
                        /><span class="text-daf-text-tertiary">–</span
                        ><input
                            v-model="state.direction_to"
                            aria-label="Direction to"
                            class="mod-input !h-7 !w-[58px] !px-2 text-center !text-xs"
                            max="359"
                            min="0"
                            placeholder="359°"
                            type="number"
                            @input="debounce"
                        /><button
                            :aria-pressed="!!state.missing_direction"
                            :class="[
                                'mod-chip',
                                state.missing_direction && 'mod-chip-active',
                            ]"
                            type="button"
                            @click="
                                state.missing_direction =
                                    state.missing_direction ? false : 1;
                                apply();
                            "
                        >
                            Missing
                        </button>
                    </div>
                    <div class="flex flex-wrap items-center gap-[5px]">
                        <span class="mod-label mr-1">{{
                            view === 'editors' ? 'Active in' : 'Location'
                        }}</span>
                        <button
                            v-for="area in selectedAreas"
                            :key="area.id"
                            :aria-label="`Remove location ${area.name}`"
                            class="mod-chip mod-chip-active gap-1.5"
                            type="button"
                            @click="selectArea(area.id)"
                        >
                            {{ area.name }}
                            <span aria-hidden="true">×</span>
                        </button>
                        <Combobox
                            :model-value="null"
                            @update:model-value="selectArea"
                        >
                            <div class="relative">
                                <ComboboxInput
                                    :display-value="() => areaSearch"
                                    aria-label="Watched area"
                                    :class="
                                        isNodes ? '!w-[150px]' : '!w-[170px]'
                                    "
                                    class="mod-input !h-7 !px-3 !text-xs"
                                    placeholder="Search locations…"
                                    @change="areaSearch = $event.target.value"
                                />
                                <ComboboxOptions
                                    class="absolute left-0 top-8 z-30 max-h-[260px] min-w-[200px] overflow-auto rounded-dafMd border border-daf-border bg-daf-surface-card p-1 shadow-dafFloat"
                                >
                                    <ComboboxOption
                                        v-for="area in matchingAreas.filter(
                                            (area) =>
                                                !selectedAreas.includes(area),
                                        )"
                                        :key="area.id"
                                        v-slot="{ active }"
                                        :value="area.id"
                                        as="template"
                                    >
                                        <li
                                            :class="[
                                                'cursor-pointer rounded-dafXs px-2.5 py-[7px] text-[13px]',
                                                active &&
                                                    'bg-[var(--brand-soft)] text-daf-text-brand',
                                            ]"
                                        >
                                            {{ area.name }}
                                        </li>
                                    </ComboboxOption>
                                    <li
                                        v-if="!matchingAreas.length"
                                        class="px-2.5 py-[7px] text-xs text-daf-text-tertiary"
                                    >
                                        No matching locations
                                    </li>
                                </ComboboxOptions>
                            </div>
                        </Combobox>
                    </div>
                    <div
                        v-if="isNodes"
                        class="flex flex-wrap items-center gap-[5px]"
                    >
                        <span class="mod-label mr-1">Operator</span>
                        <button
                            v-for="operator in state.operators || []"
                            :key="operator"
                            :aria-label="`Remove operator ${operator}`"
                            class="mod-chip mod-chip-active gap-1.5"
                            type="button"
                            @click="selectOperator(operator)"
                        >
                            {{ operator }}<span aria-hidden="true">×</span>
                        </button>
                        <Combobox
                            :model-value="null"
                            @update:model-value="selectOperator"
                        >
                            <div class="relative">
                                <ComboboxInput
                                    :display-value="
                                        () =>
                                            operatorSearch ||
                                            state.operator ||
                                            ''
                                    "
                                    aria-label="Operator"
                                    class="mod-input !h-7 !w-[170px] !px-3 !text-xs"
                                    placeholder="Search operators…"
                                    @change="
                                        operatorSearch = $event.target.value
                                    "
                                />
                                <ComboboxOptions
                                    class="absolute left-0 top-8 z-30 max-h-[260px] min-w-[200px] overflow-auto rounded-dafMd border border-daf-border bg-daf-surface-card p-1 shadow-dafFloat"
                                >
                                    <ComboboxOption
                                        v-for="operator in operatorSuggestions"
                                        :key="operator"
                                        v-slot="{ active }"
                                        :value="operator"
                                        as="template"
                                        ><li
                                            :class="[
                                                'cursor-pointer rounded-dafXs px-2.5 py-[7px] text-[13px]',
                                                active &&
                                                    'bg-[var(--brand-soft)] text-daf-text-brand',
                                            ]"
                                        >
                                            {{ operator }}
                                        </li></ComboboxOption
                                    >
                                    <ComboboxOption
                                        v-if="
                                            operatorSearch.trim() &&
                                            !operatorSuggestions.includes(
                                                operatorSearch.trim(),
                                            )
                                        "
                                        :value="operatorSearch.trim()"
                                        class="cursor-pointer rounded-dafXs px-2.5 py-[7px] text-[13px]"
                                        >Use “{{
                                            operatorSearch.trim()
                                        }}”</ComboboxOption
                                    >
                                </ComboboxOptions>
                            </div>
                        </Combobox>
                    </div>
                </div>
                <div v-if="view === 'areas'" class="flex gap-2">
                    <button
                        :aria-pressed="state.area_scope !== 'my' && !state.area"
                        :class="[
                            'mod-chip',
                            state.area_scope !== 'my' &&
                                !state.area &&
                                'mod-chip-active',
                        ]"
                        type="button"
                        @click="apply({ area_scope: '', area: '' })"
                    >
                        All Areas
                    </button>
                    <button
                        :aria-pressed="state.area_scope === 'my'"
                        :class="[
                            'mod-chip',
                            state.area_scope === 'my' && 'mod-chip-active',
                        ]"
                        type="button"
                        @click="apply({ area_scope: 'my', area: '' })"
                    >
                        My Areas
                    </button>
                </div>

                <div class="flex flex-wrap items-center gap-2.5">
                    <slot v-if="$slots.filters" name="filters" />
                    <input
                        v-else-if="view === 'areas'"
                        v-model="state.search"
                        aria-label="Filter areas"
                        class="mod-input max-w-sm"
                        placeholder="Filter areas…"
                        @input="debounce"
                    />
                    <template v-else>
                        <div
                            v-if="view !== 'editors'"
                            class="relative min-w-[170px] flex-[0_1_220px]"
                        >
                            <span
                                class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] text-daf-text-tertiary"
                                >#</span
                            >
                            <input
                                v-model="state.changeset"
                                :placeholder="'Changeset ID'"
                                aria-label="Changeset ID"
                                class="mod-input !pl-[38px] font-mono"
                                inputmode="numeric"
                                @input="debounce"
                            />
                        </div>
                        <div
                            :class="
                                view === 'editors'
                                    ? 'flex-[0_1_240px]'
                                    : 'flex-[0_1_220px]'
                            "
                            class="relative min-w-[170px]"
                        >
                            <span
                                class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] text-daf-text-tertiary"
                                >@</span
                            >
                            <input
                                v-model="state.user"
                                :placeholder="
                                    isNodes
                                        ? 'Changed by — user or UID'
                                        : 'User or UID'
                                "
                                aria-label="User or UID"
                                class="mod-input !pl-[38px] font-mono"
                                @input="debounce"
                            />
                        </div>
                        <select
                            v-model="state.window"
                            aria-label="Node edit time window"
                            :class="
                                view === 'editors' ? '!w-[170px]' : '!w-[150px]'
                            "
                            class="mod-input"
                            @change="apply()"
                        >
                            <option value="">
                                {{
                                    view === 'editors'
                                        ? 'Any activity'
                                        : 'Any time'
                                }}
                            </option>
                            <option value="24h">Last 24 h</option>
                            <option value="7d">Last 7 d</option>
                            <option value="30d">Last 30 d</option>
                        </select>
                    </template>
                    <button
                        v-if="filtersActive"
                        class="mod-button !h-10"
                        type="button"
                        @click="clear"
                    >
                        Clear</button
                    ><span
                        aria-live="polite"
                        class="ml-auto font-mono text-xs text-daf-text-tertiary"
                        >{{
                            loading
                                ? 'Loading…'
                                : source.summary_progress?.failed
                                  ? `${source.summary_progress.failed} summary job${source.summary_progress.failed === 1 ? '' : 's'} failed`
                                  : source.state === 'refreshing' &&
                                      source.summary_progress?.total
                                    ? `Refreshing ${source.summary_progress.completed}/${source.summary_progress.total} summaries…`
                                    : source.state === 'refreshing'
                                      ? 'Refreshing summaries…'
                                      : source.state === 'unavailable' &&
                                          !['areas', 'audit'].includes(view)
                                        ? 'Data unavailable'
                                        : `${records.data.length} ${view === 'flagged' ? 'flagged nodes' : view} on this page`
                        }}</span
                    >
                    <details v-if="view === 'flagged'" class="relative">
                        <summary
                            aria-label="Choose columns"
                            class="mod-button !h-10 cursor-pointer list-none gap-2 bg-daf-surface-card"
                        >
                            <DafIcon :size="15" name="columns-3" />Columns
                            <span
                                class="font-mono text-[11px] text-daf-text-tertiary"
                                >{{ 8 - hiddenColumns.length }}/8</span
                            ><DafIcon :size="14" name="chevron-down" />
                        </summary>
                        <div
                            class="absolute right-0 top-[46px] z-30 w-[244px] rounded-dafMd border border-daf-border bg-daf-surface-card p-1.5 shadow-dafFloat"
                        >
                            <div class="mod-label px-2.5 pb-1 pt-1.5">
                                Show columns
                            </div>
                            <label
                                v-for="[key, label] in columnOptions"
                                :key="key"
                                class="flex cursor-pointer items-center gap-2.5 rounded-dafXs px-2.5 py-[7px] text-[13px] font-semibold hover:bg-[var(--brand-soft)]"
                                ><input
                                    :checked="columnVisible(key)"
                                    type="checkbox"
                                    @change="toggleColumn(key)"
                                />{{ label }}</label
                            >
                            <div
                                class="mt-1 flex items-center justify-between border-t border-daf-border px-2.5 pb-1 pt-2 text-[11px] text-daf-text-tertiary"
                            >
                                <span>Node and actions always show</span
                                ><button
                                    v-if="hiddenColumns.length"
                                    class="mod-link"
                                    type="button"
                                    @click="hiddenColumns = []"
                                >
                                    Show all
                                </button>
                            </div>
                        </div>
                    </details>
                </div>
                <p
                    v-for="(error, key) in page.props.errors"
                    :key="key"
                    class="text-sm text-[var(--alert-600)]"
                    role="alert"
                >
                    {{ error }}
                </p>
            </form>
            <section :aria-busy="loading" class="px-4 pb-6 pt-4 sm:px-6">
                <div class="mod-card overflow-x-auto">
                    <table
                        :class="[
                            `mod-table-${view}`,
                            view === 'flagged' && 'table-fixed',
                        ]"
                        :style="
                            view === 'flagged'
                                ? { minWidth: `${flaggedMinWidth}px` }
                                : undefined
                        "
                        class="mod-table w-full border-collapse text-left text-daf-body-sm"
                    >
                        <caption class="sr-only">
                            {{
                                title
                            }}
                            moderation records
                        </caption>
                        <colgroup v-if="view === 'flagged'">
                            <col
                                v-for="[, , key] in columns"
                                :key="key"
                                :style="{ width: flaggedColumnWidth(key) }"
                            />
                        </colgroup>
                        <thead>
                            <tr
                                class="border-b border-daf-border bg-daf-surface-page"
                            >
                                <th
                                    v-for="([key, label], index) in columns"
                                    :key="index"
                                    :aria-sort="
                                        key && state.sort === key
                                            ? state.order === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    "
                                    class="px-3 py-3"
                                >
                                    <div
                                        v-if="key === 'changes'"
                                        class="flex gap-2"
                                    >
                                        <button
                                            v-for="[kind, sign] in [
                                                ['added', '+'],
                                                ['modified', '~'],
                                                ['deleted', '−'],
                                            ]"
                                            :key="kind"
                                            :aria-label="`Sort by ${kind}`"
                                            class="w-[38px] font-mono text-xs text-daf-text-tertiary"
                                            type="button"
                                            @click="sort(kind)"
                                        >
                                            {{ sign }}
                                            {{
                                                state.sort === kind
                                                    ? state.order === 'asc'
                                                        ? '↑'
                                                        : '↓'
                                                    : ''
                                            }}
                                        </button>
                                    </div>
                                    <button
                                        v-else-if="key"
                                        class="mod-label whitespace-nowrap"
                                        @click="sort(key)"
                                    >
                                        {{ label }}
                                        {{
                                            state.sort === key
                                                ? state.order === 'asc'
                                                    ? '↑'
                                                    : '↓'
                                                : ''
                                        }}</button
                                    ><span v-else class="mod-label">{{
                                        label
                                    }}</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <template
                                v-for="row in records.data"
                                :key="rowKey(row)"
                            >
                                <tr
                                    :aria-expanded="
                                        isChangesets ||
                                        isNodes ||
                                        view === 'areas'
                                            ? expanded === rowKey(row)
                                            : undefined
                                    "
                                    :tabindex="
                                        isChangesets ||
                                        isNodes ||
                                        view === 'areas'
                                            ? 0
                                            : undefined
                                    "
                                    class="border-b border-daf-border hover:bg-[color-mix(in_oklab,var(--brand)_4%,var(--surface-card))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]"
                                    @click="
                                        (isChangesets ||
                                            isNodes ||
                                            view === 'areas') &&
                                        !$event.target.closest(
                                            'a, button, input, select, textarea, summary, label, [role=button]',
                                        ) &&
                                        expand(row)
                                    "
                                    @keydown.enter.self.prevent="
                                        (isChangesets ||
                                            isNodes ||
                                            view === 'areas') &&
                                        expand(row)
                                    "
                                    @keydown.space.self.prevent="
                                        (isChangesets ||
                                            isNodes ||
                                            view === 'areas') &&
                                        expand(row)
                                    "
                                >
                                    <slot :row="row" name="row" />
                                </tr>
                                <tr
                                    v-if="expanded === rowKey(row)"
                                    class="border-b border-daf-border bg-daf-surface-page"
                                >
                                    <td :colspan="columns.length" class="!p-5">
                                        <div
                                            v-if="detailLoading[rowKey(row)]"
                                            class="flex animate-pulse flex-col gap-3 py-6"
                                            role="status"
                                        >
                                            <span
                                                class="h-3 w-2/3 rounded bg-daf-surface-alt"
                                            /><span
                                                class="h-3 w-1/2 rounded bg-daf-surface-alt"
                                            /><span class="sr-only"
                                                >Loading details…</span
                                            >
                                        </div>
                                        <div
                                            v-else-if="
                                                detailErrors[rowKey(row)]
                                            "
                                            class="py-4 text-sm text-[var(--alert-600)]"
                                            role="alert"
                                        >
                                            {{ detailErrors[rowKey(row)] }}
                                            <button
                                                class="mod-link"
                                                @click="loadDetails(row)"
                                            >
                                                Try again
                                            </button>
                                        </div>
                                        <div
                                            v-else
                                            class="grid gap-[22px] min-[1181px]:grid-cols-[minmax(0,1fr)_minmax(320px,0.7fr)]"
                                        >
                                            <div
                                                class="flex min-w-0 flex-col gap-4"
                                            >
                                                <div
                                                    v-if="$slots['detail-top']"
                                                >
                                                    <slot
                                                        :row="row"
                                                        name="detail-top"
                                                    />
                                                </div>
                                                <div>
                                                    <slot
                                                        :row="row"
                                                        name="detail"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <ModerationMap
                                                    :bounds="row.bounds"
                                                    :geometry="row.geometry"
                                                    :nodes="
                                                        isNodes
                                                            ? flagMapNodes(
                                                                  row,
                                                                  row.flags,
                                                              )
                                                            : moderationDetailNodes(
                                                                  view,
                                                                  details[
                                                                      rowKey(
                                                                          row,
                                                                      )
                                                                  ],
                                                              )
                                                    "
                                                    @node="
                                                        selectedNodes[
                                                            rowKey(row)
                                                        ] = $event
                                                    "
                                                />
                                                <p
                                                    class="mt-2 text-xs text-daf-text-tertiary"
                                                >
                                                    {{
                                                        isNodes
                                                            ? `${locationLabel(row)}${row.visible ? '' : ' · Last known location before deletion'}`
                                                            : view === 'areas'
                                                              ? row.name
                                                              : changesetNodes(
                                                                      details[
                                                                          rowKey(
                                                                              row,
                                                                          )
                                                                      ],
                                                                  ).some(
                                                                      (node) =>
                                                                          node.location_is_historical,
                                                                  )
                                                                ? 'Deleted nodes are shown at their last known location'
                                                                : 'Changeset extent reported by OpenStreetMap'
                                                    }}
                                                </p>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            </template>
                            <tr v-if="!records.data.length">
                                <td
                                    :colspan="columns.length"
                                    class="!px-6 !py-[72px] text-center"
                                >
                                    <h2
                                        class="font-display text-daf-h3 font-semibold"
                                    >
                                        {{
                                            source.state === 'refreshing'
                                                ? 'Waiting for summaries'
                                                : source.state ===
                                                        'unavailable' &&
                                                    ![
                                                        'areas',
                                                        'audit',
                                                    ].includes(view)
                                                  ? 'Waiting for OpenStreetMap data'
                                                  : view === 'areas'
                                                    ? 'No areas yet'
                                                    : view === 'audit'
                                                      ? 'No moderation activity yet'
                                                      : `No ${view === 'profile' ? 'changesets' : view === 'flagged' ? 'flagged nodes' : view === 'nodes' ? 'ALPR nodes' : view} match`
                                        }}
                                    </h2>
                                    <p
                                        class="mb-5 mt-2 text-daf-body text-daf-text-secondary"
                                    >
                                        {{
                                            source.state === 'refreshing'
                                                ? 'Summary calculation is in progress. Try again shortly.'
                                                : source.state ===
                                                        'unavailable' &&
                                                    ![
                                                        'areas',
                                                        'audit',
                                                    ].includes(view)
                                                  ? 'The review tools are ready. Records will appear when the source is available.'
                                                  : view === 'areas'
                                                    ? 'Create a boundary to start watching a location.'
                                                    : view === 'audit'
                                                      ? 'Review decisions and area changes will appear here.'
                                                      : 'Loosen the filters, or enjoy the quiet.'
                                        }}
                                    </p>
                                    <button
                                        v-if="filtersActive"
                                        class="mod-button"
                                        @click="clear"
                                    >
                                        Clear filters</button
                                    ><DafButton
                                        v-else-if="view === 'areas'"
                                        @click="areaDialog = true"
                                        >Create area</DafButton
                                    >
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <nav
                    v-if="records.prev_page_url || records.next_page_url"
                    aria-label="Pagination"
                    class="mt-4 flex flex-wrap items-center gap-2"
                >
                    <span
                        class="mr-auto font-mono text-xs text-daf-text-tertiary"
                        >Showing {{ records.from }}–{{ records.to }}</span
                    ><Link
                        v-if="records.prev_page_url"
                        :href="records.prev_page_url"
                        class="mod-button"
                        preserve-scroll
                        >← Previous</Link
                    ><span class="font-mono text-xs text-daf-text-tertiary"
                        >Page {{ records.current_page }}</span
                    ><Link
                        v-if="records.next_page_url"
                        :href="records.next_page_url"
                        class="mod-button"
                        preserve-scroll
                        >Next →</Link
                    >
                </nav>
            </section>
            <AreaDialog :show="areaDialog" @close="areaDialog = false" />
        </div>
    </ModerationLayout>
</template>
