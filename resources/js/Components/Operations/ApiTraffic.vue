<script setup>
import { computed, ref } from 'vue';
import { number, time } from './format';

const props = defineProps({
    traffic: { type: Object, default: null },
    bucketMinutes: { type: Number, required: true },
});
const cursor = ref(null);
const points = computed(() => props.traffic?.buckets ?? []);
const range = computed(() => points.value.length);
const sum = (key) =>
    points.value.reduce((total, point) => total + point[key], 0);
const requests = computed(() => sum('requests'));
const scale = computed(() => {
    const peak = Math.max(1, ...points.value.map((point) => point.requests));
    const step = 10 ** Math.max(Math.floor(Math.log10(peak)) - 1, 0);
    return Math.ceil(peak / (step * 4)) * step * 4;
});
const x = (index) => (index / (range.value - 1)) * 100;
const y = (index) => 100 - (points.value[index].requests / scale.value) * 100;
const line = computed(() =>
    points.value
        .map((_, index) => (index ? 'L' : 'M') + x(index) + ' ' + y(index))
        .join(' '),
);
const stamp = (index) =>
    time(
        props.traffic.at - 60 * props.bucketMinutes * (range.value - 1 - index),
    ).slice(0, 5);
const point = computed(() => points.value[cursor.value]);
function track(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    cursor.value = Math.round(
        Math.min(Math.max((event.clientX - bounds.left) / bounds.width, 0), 1) *
            (range.value - 1),
    );
}
function move(delta) {
    cursor.value = Math.min(
        range.value - 1,
        Math.max(0, (cursor.value ?? range.value - 1) + delta),
    );
}
</script>

<template>
    <section
        aria-labelledby="traffic-heading"
        class="traffic panel flex flex-col p-5 sm:p-6"
    >
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="traffic-heading">API traffic</h2>
            <span class="text-sm text-daf-text-secondary"
                >Requests / {{ bucketMinutes }}m</span
            >
        </div>
        <div
            v-if="!traffic"
            class="grid min-h-48 flex-1 place-items-center text-sm text-daf-text-secondary"
        >
            API logs unavailable
        </div>
        <template v-else>
            <div class="request-count mb-6 mt-4 flex items-baseline gap-2">
                <strong
                    class="font-display text-[34px] font-semibold leading-tight tracking-tight"
                    >{{ number(requests) }}</strong
                >
                <span class="text-sm text-daf-text-secondary">requests</span>
                <span class="ml-auto text-sm text-daf-text-secondary"
                    >{{ number(requests / (range * bucketMinutes)) }} /
                    min</span
                >
            </div>
            <div
                :aria-valuemax="range - 1"
                :aria-valuenow="cursor ?? range - 1"
                :aria-valuetext="
                    stamp(cursor ?? range - 1) +
                    ', ' +
                    number(points[cursor ?? range - 1]?.requests) +
                    ' requests'
                "
                :role="requests ? 'slider' : undefined"
                :tabindex="requests ? 0 : undefined"
                :aria-label="'Requests per ' + bucketMinutes + ' min'"
                aria-valuemin="0"
                class="plot relative mb-11 ml-10 min-h-[126px] flex-1"
                @blur="cursor = null"
                @focus="cursor ??= range - 1"
                @pointerdown="track"
                @pointerleave="cursor = null"
                @pointermove="track"
                @keydown.left.prevent="move(-1)"
                @keydown.right.prevent="move(1)"
                @keydown.home.prevent="cursor = 0"
                @keydown.end.prevent="cursor = range - 1"
                @keydown.esc="cursor = null"
            >
                <div
                    v-for="row in 5"
                    :key="row"
                    :style="{ top: (row - 1) * 25 + '%' }"
                    class="absolute w-full border-t border-dashed border-daf-border"
                >
                    <span class="absolute right-full mr-2 -translate-y-1/2">{{
                        number((scale * (5 - row)) / 4)
                    }}</span>
                </div>
                <template v-if="requests">
                    <svg
                        aria-hidden="true"
                        class="absolute h-full w-full overflow-visible"
                        preserveAspectRatio="none"
                        viewBox="0 0 100 100"
                    >
                        <defs>
                            <linearGradient
                                id="volume"
                                x1="0"
                                x2="0"
                                y1="0"
                                y2="1"
                            >
                                <stop
                                    stop-color="var(--mint)"
                                    stop-opacity=".33"
                                />
                                <stop
                                    offset="1"
                                    stop-color="var(--mint)"
                                    stop-opacity=".01"
                                />
                            </linearGradient>
                        </defs>
                        <path
                            :d="line + ' L100 100 L0 100 Z'"
                            fill="url(#volume)"
                        />
                        <path
                            :d="line"
                            fill="none"
                            stroke="var(--mint)"
                            stroke-linejoin="round"
                            stroke-width="2"
                            vector-effect="non-scaling-stroke"
                        />
                    </svg>
                    <template v-for="(bucket, index) in points" :key="index">
                        <i
                            v-if="bucket.serverErrors"
                            :style="{
                                left: x(index) + '%',
                                top: y(index) + '%',
                            }"
                            class="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-[var(--rose)] ring-2 ring-[var(--panel)]"
                        ></i>
                    </template>
                    <div
                        :class="{ 'border-l border-white/40': point }"
                        :style="{ left: x(cursor ?? range - 1) + '%' }"
                        class="pointer-events-none absolute h-full"
                    >
                        <i
                            v-if="!points[cursor ?? range - 1].serverErrors"
                            :style="{ top: y(cursor ?? range - 1) + '%' }"
                            class="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--mint)] ring-4 ring-emerald-400/20"
                        ></i>
                        <div
                            v-if="point"
                            :class="cursor > range / 2 ? 'right-1' : 'left-1'"
                            class="absolute -top-9 z-10 whitespace-nowrap rounded-md border border-daf-border-strong bg-daf-surface-page px-2.5 py-2 text-daf-text-primary"
                        >
                            {{ stamp(cursor) }} ·
                            {{ number(point.requests) }} req
                            <div v-if="point.requests">
                                {{
                                    number(
                                        Math.round(
                                            point.duration / point.requests,
                                        ),
                                    )
                                }}
                                ms avg
                            </div>
                            <div v-if="point.serverErrors" class="rose">
                                {{ number(point.serverErrors) }} 5xx
                            </div>
                        </div>
                    </div>
                </template>
                <div
                    v-else
                    class="absolute inset-0 flex items-center justify-center"
                >
                    <span
                        class="bg-[var(--panel)] px-3 py-1 font-ui text-sm text-daf-text-secondary"
                        >No requests logged</span
                    >
                </div>
                <div
                    class="time-ticks absolute -bottom-6 flex w-full justify-between"
                >
                    <span v-for="tick in [0, 1, 2, 3]" :key="tick">{{
                        stamp(Math.round(((range - 1) * tick) / 3))
                    }}</span>
                </div>
            </div>
            <dl class="grid grid-cols-4 gap-2 border-t border-daf-border pt-4">
                <div>
                    <dt>Avg. ms</dt>
                    <dd>
                        {{
                            requests
                                ? number(Math.round(sum('duration') / requests))
                                : '—'
                        }}
                    </dd>
                </div>
                <div>
                    <dt>P95 ms</dt>
                    <dd>{{ number(traffic.p95) }}</dd>
                </div>
                <div>
                    <dt>4xx</dt>
                    <dd :class="{ amber: sum('clientErrors') }">
                        {{ number(sum('clientErrors')) }}
                    </dd>
                </div>
                <div>
                    <dt>
                        <i
                            v-if="sum('serverErrors')"
                            class="mr-1 inline-block size-2 rounded-sm bg-[var(--rose)]"
                        ></i
                        >5xx
                    </dt>
                    <dd :class="{ rose: sum('serverErrors') }">
                        {{ number(sum('serverErrors')) }}
                    </dd>
                </div>
            </dl>
        </template>
    </section>
</template>

<style scoped>
.plot {
    cursor: crosshair;
    font: 11px var(--font-mono);
    color: var(--muted);
}
dt {
    @apply mb-1 text-[13px] text-daf-text-secondary;
}
dd {
    @apply font-display text-[21px] font-semibold;
}
@container dashboard (width >= 1800px) {
    dt {
        font-size: 15px;
    }
    dd {
        font-size: 28px;
    }
    .plot {
        font-size: 13px;
    }
}
</style>
