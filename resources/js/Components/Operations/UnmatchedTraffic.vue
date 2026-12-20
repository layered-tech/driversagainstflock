<script setup>
import {
    ExclamationTriangleIcon,
    ShieldCheckIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline';
import { computed, nextTick, ref } from 'vue';
import { age, number, time, timeframeLabel } from './format';

const props = defineProps({
    traffic: { type: Object, default: null },
    timeframe: { type: Number, required: true },
    bucketMinutes: { type: Number, required: true },
});
const dialog = ref(null);
const showing = ref(false);
async function open() {
    showing.value = true;
    await nextTick();
    dialog.value?.showModal();
}
const stale = computed(
    () =>
        !props.traffic?.importedAt ||
        props.traffic.at - props.traffic.importedAt > 150,
);
const issue = computed(
    () => stale.value || props.traffic?.invalid || props.traffic?.spike,
);
const peak = computed(() => Math.max(1, ...(props.traffic?.buckets ?? [])));
const lists = { paths: 'Paths', sources: 'Sources', agents: 'User agents' };
function stamp(index) {
    return time(
        props.traffic.at -
            60 * props.bucketMinutes * (props.traffic.buckets.length - index),
    ).slice(0, 5);
}
</script>

<template>
    <div>
        <button
            :class="{ amber: issue }"
            aria-haspopup="dialog"
            class="control gap-2 px-3 text-[13px] font-semibold"
            type="button"
            @click="open"
        >
            <component
                :is="issue ? ExclamationTriangleIcon : ShieldCheckIcon"
                class="size-4"
            />
            {{ traffic?.spike ? '404 spike' : 'Unmatched' }}
            <span class="font-mono">{{ number(traffic?.total) }}</span>
        </button>
        <dialog
            v-if="showing"
            ref="dialog"
            aria-labelledby="unmatched-heading"
            class="panel w-[min(92vw,680px)] p-5 text-daf-text-primary backdrop:bg-black/70 sm:p-6"
            @close="showing = false"
        >
            <div class="flex items-center justify-between gap-3">
                <h2 id="unmatched-heading">
                    Unmatched requests · {{ timeframeLabel(timeframe) }}
                </h2>
                <button
                    aria-label="Close unmatched requests"
                    class="control"
                    @click="dialog.close()"
                >
                    <XMarkIcon class="size-5" />
                </button>
            </div>
            <p v-if="!traffic" class="empty">Request logs unavailable</p>
            <div v-else class="mt-4 flex flex-col gap-5">
                <div
                    v-if="issue"
                    class="amber rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-sm"
                    role="alert"
                >
                    <p v-if="stale">
                        Log import
                        {{
                            traffic.importedAt
                                ? 'is delayed'
                                : 'has not run yet'
                        }}. Counts may be incomplete.
                    </p>
                    <p v-if="traffic.invalid">
                        {{ number(traffic.invalid) }} invalid log entries in the
                        last import.
                    </p>
                    <p v-if="traffic.spike">
                        {{ number(traffic.recent) }} requests in five minutes,
                        over three times the previous hour’s average rate.
                    </p>
                </div>
                <dl class="grid grid-cols-3 gap-2">
                    <div
                        v-for="(label, key) in {
                            total: 'All unmatched',
                            probes: 'Known probes',
                            other: 'Other 404s',
                        }"
                        :key="key"
                    >
                        <dt
                            class="text-xs text-daf-text-secondary max-sm:min-h-8"
                        >
                            {{ label }}
                        </dt>
                        <dd
                            class="font-display text-xl font-semibold sm:text-2xl"
                        >
                            {{ number(traffic[key]) }}
                        </dd>
                    </div>
                </dl>
                <div v-if="traffic.total">
                    <div
                        class="flex items-end gap-2 text-xs text-daf-text-secondary"
                    >
                        <span>Requests / {{ bucketMinutes }}m</span>
                        <span class="ml-auto">Peak {{ number(peak) }}</span>
                    </div>
                    <div
                        :aria-label="
                            'Unmatched requests by interval, peak ' +
                            number(peak)
                        "
                        class="mt-3 flex h-24 items-end gap-0.5 border-b border-daf-border"
                        role="img"
                    >
                        <span
                            v-for="(count, i) in traffic.buckets"
                            :key="i"
                            :style="{
                                height: count
                                    ? Math.max(2, (100 * count) / peak) + '%'
                                    : 0,
                            }"
                            :title="
                                stamp(i) +
                                ' – ' +
                                stamp(i + 1) +
                                ' · ' +
                                number(count)
                            "
                            class="flex-1 rounded-t-sm bg-[var(--sky)]"
                        />
                    </div>
                    <div
                        class="mt-1 flex justify-between font-mono text-xs text-daf-text-secondary"
                    >
                        <span>{{ stamp(0) }}</span
                        ><span>{{ stamp(traffic.buckets.length) }}</span>
                    </div>
                </div>
                <div v-if="traffic.total" class="grid gap-5 sm:grid-cols-3">
                    <div
                        v-for="(label, key) in lists"
                        :key="key"
                        class="min-w-0"
                    >
                        <h3 class="mb-2 text-sm font-semibold">{{ label }}</h3>
                        <dl class="flex flex-col gap-2 font-mono text-xs">
                            <div
                                v-for="row in traffic[key]"
                                :key="row.label"
                                class="flex justify-between gap-2"
                            >
                                <dt
                                    :title="row.label"
                                    class="truncate text-daf-text-secondary"
                                >
                                    {{ row.label }}
                                </dt>
                                <dd>{{ number(row.count) }}</dd>
                            </div>
                        </dl>
                    </div>
                </div>
                <p v-else-if="!stale" class="text-sm text-daf-text-secondary">
                    No unmatched requests during this timeframe.
                </p>
                <p
                    class="border-t border-daf-border pt-3 text-xs leading-5 text-daf-text-secondary"
                >
                    Last import {{ age(traffic.importedAt, traffic.at) }}. Only
                    unmatched Laravel 404s are counted. Source IDs rotate daily.
                </p>
            </div>
        </dialog>
    </div>
</template>
