<script setup>
import { ArrowsRightLeftIcon, QueueListIcon } from '@heroicons/vue/24/outline';
import { computed } from 'vue';
import { number, timeframeLabel } from './format';

const props = defineProps({ snapshot: { type: Object, required: true } });

const queues = computed(() => props.snapshot.horizon);
const endpoints = computed(() => props.snapshot.traffic?.endpoints);
const windowLabel = computed(() => timeframeLabel(props.snapshot.timeframe));
</script>

<template>
    <div class="activity grid gap-5 lg:grid-cols-2">
        <section class="services panel flex flex-col p-5 sm:p-6">
            <div class="panel-title">
                <ArrowsRightLeftIcon class="sky" />
                <h2>API services</h2>
                <span
                    v-if="endpoints"
                    class="ml-auto text-sm text-daf-text-secondary"
                    >{{ endpoints.length }} active</span
                >
            </div>
            <table
                v-if="endpoints?.length"
                class="endpoints mt-3 w-full text-right"
            >
                <thead>
                    <tr>
                        <th class="text-left">Service</th>
                        <th>Calls</th>
                        <th>Avg ms</th>
                        <th>4xx</th>
                        <th>5xx</th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="entry in endpoints"
                        :key="entry.label"
                        :class="{ 'bg-rose-400/10': entry.errors }"
                    >
                        <th class="text-left" scope="row">
                            {{ entry.label }}
                            <div
                                class="mt-1 h-1 overflow-hidden rounded-sm bg-daf-border"
                            >
                                <div
                                    :style="{
                                        width:
                                            (100 * entry.requests) /
                                                endpoints[0].requests +
                                            '%',
                                    }"
                                    class="h-full bg-[var(--sky)]"
                                ></div>
                            </div>
                        </th>
                        <td>{{ number(entry.requests) }}</td>
                        <td>{{ number(entry.average) }}</td>
                        <td
                            :class="
                                entry.clientErrors
                                    ? 'amber'
                                    : 'text-daf-text-secondary'
                            "
                        >
                            {{ number(entry.clientErrors) }}
                        </td>
                        <td
                            :class="
                                entry.errors
                                    ? 'rose'
                                    : 'text-daf-text-secondary'
                            "
                        >
                            {{ number(entry.errors) }}
                        </td>
                    </tr>
                </tbody>
            </table>
            <p v-else class="empty">
                {{
                    endpoints
                        ? 'No requests in this window'
                        : 'API logs unavailable'
                }}
            </p>
        </section>
        <section class="queues panel flex flex-col p-5 sm:p-6">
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
                            {{ windowLabel }}
                        </dt>
                        <dd :class="{ rose: queues.failed }">
                            {{ number(queues.failed) }}
                        </dd>
                    </div>
                </dl>
                <table class="queue-activity mt-2 w-full text-right">
                    <thead>
                        <tr>
                            <th class="text-left">Queue</th>
                            <th>Waiting</th>
                            <th>Added</th>
                            <th>Processed</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="(count, queue) in queues.queues"
                            :key="queue"
                        >
                            <th class="text-left" scope="row">{{ queue }}</th>
                            <td>{{ number(count) }}</td>
                            <td>
                                {{ number(queues.activity?.[queue]?.queued) }}
                            </td>
                            <td>
                                {{
                                    number(queues.activity?.[queue]?.processed)
                                }}
                            </td>
                        </tr>
                    </tbody>
                </table>
                <p class="mt-3 text-[13px] text-daf-text-secondary">
                    {{
                        queues.activity
                            ? 'Waiting now · Added and processed in ' +
                              windowLabel
                            : 'Pulse queue totals unavailable'
                    }}
                </p>
            </template>
            <p v-else class="empty">Queue readings unavailable</p>
        </section>
    </div>
</template>

<style scoped>
.queues,
.services {
    container-type: inline-size;
}
table {
    @apply text-sm;
}
.queue-activity th {
    @apply font-medium text-daf-text-secondary;
}
.queue-activity td {
    @apply font-mono;
}
.queue-activity th,
.queue-activity td {
    @apply py-2;
}
.queue-activity tbody tr {
    @apply border-t border-daf-border;
}
@container (width < 340px) {
    .queue-activity {
        font-size: 12px;
    }
}
.endpoints th,
.endpoints td {
    @apply border-b border-daf-border py-2 font-medium;
}
.endpoints td {
    @apply font-mono;
}
.endpoints td,
.endpoints th:not(:first-child) {
    @apply pl-2;
}
.endpoints thead {
    @apply text-daf-text-secondary;
}
.endpoints tr:last-child > * {
    border: 0;
}
.endpoints td.amber,
.endpoints td.rose {
    @apply font-bold;
}
dt {
    @apply text-[13px] text-daf-text-secondary;
}
dd {
    @apply mt-1 font-display text-[23px] font-semibold leading-tight;
}
@container (width < 360px) {
    .endpoints {
        font-size: 12px;
    }
    .endpoints td,
    .endpoints th:not(:first-child) {
        padding-left: 4px;
    }
}
@container dashboard (width > 0px) {
    .queue-activity {
        height: 100%;
        font-size: clamp(12px, 3.85cqw, 17px);
    }
    .queue-activity thead th {
        height: 30px;
    }
    .endpoints {
        font-size: clamp(12px, 3.85cqw, 17px);
        line-height: 1.2;
        margin-top: 8px;
        height: 100%;
    }
    .endpoints th,
    .endpoints td {
        padding-block: 3px;
    }
    .endpoints thead th {
        height: 30px;
    }
}
@container dashboard (width < 1450px) {
    .endpoints thead th {
        height: 20px;
    }
    .endpoints th,
    .endpoints td {
        padding-block: 2px;
    }
    .endpoints th > div {
        margin-top: 2px;
        height: 2px;
    }
}
</style>
