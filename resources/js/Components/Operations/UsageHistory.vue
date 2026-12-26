<script setup>
import { computed, ref } from 'vue';
import { number, usageInterval, usageTicks } from './format';

const props = defineProps({
    label: { type: String, required: true },
    at: { type: Number, required: true },
    minutes: { type: Number, required: true },
    values: { type: Array, default: null },
    limit: { type: Number, default: undefined },
    color: { type: String, required: true },
});

const peak = computed(() => {
    let highest = null;
    for (const value of props.values ?? []) {
        if (Number.isFinite(value) && (highest == null || value > highest))
            highest = value;
    }
    return highest;
});

const cursor = ref(null);
const last = computed(() => (props.values?.length ?? 0) - 1);
const ticks = computed(() =>
    usageTicks(props.at, props.minutes, last.value + 1),
);
const selected = computed(() =>
    Math.min(cursor.value ?? last.value, last.value),
);
const reading = computed(() => {
    const value = props.values?.[selected.value];
    const interval = usageInterval(
        props.at,
        props.minutes,
        last.value - selected.value,
    );
    return (
        interval + ' · ' + (value == null ? 'No data' : number(value) + '% avg')
    );
});

function track(event) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(
        ((event.clientX - left) / (width + 1)) * (last.value + 1),
    );
    cursor.value = Math.max(0, Math.min(index, last.value));
}
</script>

<template>
    <div class="contents">
        <div
            v-if="peak != null"
            :class="color"
            :aria-label="label"
            :aria-valuemax="last"
            :aria-valuenow="selected"
            :aria-valuetext="reading"
            aria-valuemin="0"
            class="spark relative mb-5 flex h-[var(--spark-height,3rem)] cursor-crosshair items-end gap-px border-b border-daf-border-strong"
            role="slider"
            tabindex="0"
            @blur="cursor = null"
            @focus="cursor ??= last"
            @pointerdown="track"
            @pointerleave="$event.pointerType !== 'touch' && (cursor = null)"
            @pointermove="track"
            @keydown.left.prevent="cursor = Math.max(0, selected - 1)"
            @keydown.right.prevent="cursor = Math.min(last, selected + 1)"
            @keydown.home.prevent="cursor = 0"
            @keydown.end.prevent="cursor = last"
        >
            <i
                v-for="(value, i) in values"
                :key="i"
                :class="{
                    'min-h-px bg-current': value != null,
                    amber: value > limit,
                    'ring-1 ring-current': cursor != null && selected === i,
                }"
                :style="{ height: Math.min(100, value ?? 0) + '%' }"
                class="flex-1 rounded-t-sm"
            ></i>
            <div
                aria-hidden="true"
                class="time-ticks pointer-events-none absolute inset-x-0 top-full mt-1 flex justify-between"
            >
                <time v-for="(tick, index) in ticks" :key="index">{{
                    tick
                }}</time>
            </div>
            <output
                v-if="cursor != null"
                class="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border border-daf-border bg-[var(--panel)] px-2 py-0.5 font-mono text-xs text-daf-text-primary"
                >{{ reading }}</output
            >
        </div>
        <span v-else class="text-center text-sm text-daf-text-secondary"
            >No history</span
        >
        <div class="text-right text-sm text-daf-text-secondary">
            Peak avg
            <strong
                class="block font-mono text-base font-medium text-daf-text-primary"
                >{{ peak == null ? '—' : number(peak) + '%' }}</strong
            >
        </div>
    </div>
</template>

<style scoped>
.spark {
    container-type: inline-size;
}
.time-ticks {
    font: 11px var(--font-mono);
    color: var(--muted);
}
@container (width < 170px) {
    .time-ticks time:not(:first-child, :last-child) {
        display: none;
    }
}
</style>
