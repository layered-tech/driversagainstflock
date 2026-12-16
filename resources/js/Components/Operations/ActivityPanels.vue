<script setup>
import {
    ArrowRightIcon,
    ArrowsRightLeftIcon,
    BellAlertIcon,
    QueueListIcon,
} from '@heroicons/vue/24/outline';
import { computed, ref } from 'vue';
import { duration, number } from './format';

const props = defineProps({ snapshot: { type: Object, required: true } });
const all = ref(false);
const queues = computed(() => props.snapshot.horizon);
const endpoints = computed(() => props.snapshot.traffic?.endpoints);
const subscriptions = computed(() => props.snapshot.areaSubscriptions);
const frequencies = {
    instant: 'Instant',
    daily: 'Daily',
    weekly: 'Weekly',
    off: 'In-app only',
};
const deliveries = computed(() =>
    Object.values(props.snapshot.alerts || {}).reduce(
        (sum, count) => sum + count,
        0,
    ),
);
const statuses = [
    ['delivered', 'Delivered', 'mint'],
    ['sent', 'Awaiting receipt', 'sky'],
    ['pending', 'Pending', 'purple'],
    ['failed', 'Failed', 'rose'],
    ['cancelled', 'Cancelled', 'muted'],
];
const segments = computed(() => {
    let start = 0;
    return statuses.map(([id, label, color]) => {
        const count = props.snapshot.alerts?.[id] ?? 0;
        const share = deliveries.value ? (100 * count) / deliveries.value : 0;
        start += share;
        return { label, color, count, share, offset: share - start };
    });
});
</script>

<template>
    <div class="activity grid gap-5 lg:grid-cols-3">
        <section class="panel p-5 sm:p-6">
            <div class="panel-title">
                <QueueListIcon class="purple" />
                <h2>Job queues</h2>
                <span
                    :class="
                        queues.ok == null
                            ? 'text-daf-text-secondary'
                            : queues.ok
                              ? 'mint'
                              : 'amber'
                    "
                    class="ml-auto text-[13px] font-semibold"
                    >{{ queues.state }}</span
                >
            </div>
            <template v-if="queues.queues">
                <dl
                    class="mb-2 mt-5 grid grid-cols-3 border-b border-daf-border pb-4"
                >
                    <div>
                        <dt>Workers</dt>
                        <dd>{{ number(queues.workers) }}</dd>
                    </div>
                    <div>
                        <dt>Waiting</dt>
                        <dd>
                            {{
                                number(
                                    Object.values(queues.queues).reduce(
                                        (sum, count) => sum + count,
                                        0,
                                    ),
                                )
                            }}
                        </dd>
                    </div>
                    <div>
                        <dt>
                            Failed ·
                            {{ duration(queues.retention * 60).split(' ')[0] }}
                        </dt>
                        <dd :class="{ rose: queues.failed }">
                            {{ number(queues.failed) }}
                        </dd>
                    </div>
                </dl>
                <div
                    v-for="(count, queue) in queues.queues"
                    :key="queue"
                    class="queue-row flex items-center justify-between gap-2 pt-2.5"
                >
                    <span class="font-mono text-xs text-daf-text-secondary">{{
                        queue
                    }}</span>
                    <span class="text-[13px]">{{ number(count) }} waiting</span>
                </div>
            </template>
            <p v-else class="empty">Queue readings unavailable</p>
        </section>

        <section class="panel p-5 sm:p-6">
            <div class="panel-title">
                <ArrowsRightLeftIcon class="sky" />
                <h2>API services</h2>
                <span class="ml-auto text-[13px] text-daf-text-secondary"
                    >Last hour</span
                >
            </div>
            <div
                v-if="endpoints?.length"
                class="endpoints mt-5 flex flex-col gap-3.5"
            >
                <div
                    v-for="entry in endpoints.slice(0, all ? undefined : 5)"
                    :key="entry.label"
                    class="grid grid-cols-[minmax(100px,auto)_1fr_minmax(48px,auto)] items-center gap-3 text-[13px]"
                >
                    <span class="text-daf-text-secondary"
                        >{{ entry.label }}
                        <span v-if="all && entry.errors" class="rose"
                            >· {{ entry.errors }} 5xx</span
                        ></span
                    >
                    <div class="bar h-1.5 rounded-sm bg-daf-border">
                        <div
                            :style="{
                                width:
                                    (100 * entry.requests) /
                                        endpoints[0].requests +
                                    '%',
                            }"
                            class="h-full rounded-sm bg-[var(--sky)]"
                        ></div>
                    </div>
                    <span class="text-right font-mono text-xs">{{
                        number(entry.requests)
                    }}</span>
                </div>
                <button
                    v-if="
                        endpoints.length > 5 ||
                        endpoints.some((row) => row.errors)
                    "
                    :aria-expanded="all"
                    class="sky flex items-center gap-1 self-start text-[13px] font-semibold hover:underline"
                    @click="all = !all"
                >
                    {{
                        all
                            ? 'Show less'
                            : endpoints.length > 5
                              ? 'All ' + endpoints.length + ' services'
                              : 'Show 5xx errors'
                    }}
                    <ArrowRightIcon
                        :class="{ '-rotate-90': all }"
                        class="size-3.5"
                    />
                </button>
            </div>
            <p v-else class="empty">
                {{
                    endpoints
                        ? 'No API calls logged in the last hour'
                        : 'API logs unavailable'
                }}
            </p>
        </section>

        <section class="panel subscriptions p-5 sm:p-6">
            <div class="panel-title">
                <BellAlertIcon class="amber" />
                <h2>Area subscriptions</h2>
                <span
                    v-if="subscriptions"
                    class="ml-auto text-right text-[13px] font-semibold"
                    >{{ number(subscriptions.total) }} total</span
                >
            </div>
            <dl
                v-if="subscriptions"
                class="mt-5 flex flex-wrap justify-between gap-2"
            >
                <div v-for="(label, mode) in frequencies" :key="mode">
                    <dt>{{ label }}</dt>
                    <dd>{{ number(subscriptions.byMode[mode]) }}</dd>
                </div>
            </dl>
            <p v-else class="mt-4 text-sm text-daf-text-secondary">
                Subscription counts unavailable
            </p>
            <div class="mt-4 flex items-center border-t border-daf-border pt-4">
                <h3 class="text-sm font-semibold">Area alerts</h3>
                <span class="ml-auto text-[13px] text-daf-text-secondary"
                    >Last 24h</span
                >
            </div>
            <div
                v-if="snapshot.alerts"
                class="alerts mt-3 flex items-center gap-[7%]"
            >
                <div
                    class="relative grid aspect-square w-[39%] max-w-[150px] shrink-0 place-items-center"
                >
                    <svg
                        aria-hidden="true"
                        class="absolute size-full -rotate-90"
                        viewBox="0 0 100 100"
                    >
                        <circle
                            cx="50"
                            cy="50"
                            fill="none"
                            r="44"
                            stroke="var(--border)"
                            stroke-width="8"
                        />
                        <circle
                            v-for="segment in segments"
                            :key="segment.label"
                            :stroke="'var(--' + segment.color + ')'"
                            :stroke-dasharray="segment.share + ' 100'"
                            :stroke-dashoffset="segment.offset"
                            cx="50"
                            cy="50"
                            fill="none"
                            pathLength="100"
                            r="44"
                            stroke-width="8"
                        />
                    </svg>
                    <div class="text-center">
                        <strong
                            :class="
                                deliveries > 99999 ? 'text-base' : 'text-2xl'
                            "
                            class="font-display font-semibold tracking-tight"
                            >{{ number(deliveries) }}</strong
                        >
                        <div class="text-xs text-daf-text-secondary">
                            Created
                        </div>
                    </div>
                </div>
                <div class="flex flex-1 flex-col gap-3.5">
                    <div
                        v-for="segment in segments"
                        :key="segment.label"
                        class="flex items-center gap-2 text-[13px]"
                    >
                        <i
                            :style="{
                                background: 'var(--' + segment.color + ')',
                            }"
                            class="size-2 shrink-0 rounded-sm"
                        ></i>
                        <span class="text-daf-text-secondary">{{
                            segment.label
                        }}</span>
                        <span class="ml-auto font-mono text-xs">{{
                            number(segment.count)
                        }}</span>
                    </div>
                </div>
            </div>
            <p v-else class="empty">Alert delivery readings unavailable</p>
        </section>
    </div>
</template>

<style scoped>
dt {
    @apply text-[13px] text-daf-text-secondary;
}
dd {
    @apply mt-1 font-display text-[23px] font-semibold leading-tight;
}
</style>
