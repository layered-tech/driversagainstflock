<script setup>
import {
    CpuChipIcon,
    ExclamationTriangleIcon,
} from '@heroicons/vue/24/outline';
import { computed } from 'vue';
import { duration, number, time, timeframeLabel } from './format';

const props = defineProps({ snapshot: { type: Object, required: true } });

const resources = [
    ['cpu', 'CPU', 'sky'],
    ['memory', 'Memory', 'purple'],
];
// Match the shared host limits in infrastructure/aws/osm/monitoring.tf.
const freshness = [
    ['source', 'Source lag', 600],
    ['current', 'Current lag', 600],
    ['history', 'History lag', 3600],
    ['changesets', 'Changeset lag', 3600],
    ['backup', 'Backup age', 108000],
];
function latest(id) {
    const metric = props.snapshot.host?.[id];
    return metric && props.snapshot.at - metric.at < 600 ? metric.value : null;
}
function percent(value) {
    return value == null ? '—' : number(value) + '%';
}
function capacity(used, total) {
    return total
        ? number(used / 1024) + ' / ' + number(total / 1024) + ' GiB'
        : '';
}
function peak(values) {
    const samples = values?.filter(Number.isFinite);
    return samples?.length ? Math.max(...samples) : null;
}
const servers = computed(() => {
    const { appHost: app, host, hostConfigured, at } = props.snapshot;
    const oldest = Math.min(
        ...Object.values(host ?? {}).map((metric) => metric.at),
    );
    return [
        {
            name: 'App host',
            status: app ? 'Pulse · ' + time(app.at) : 'No recent Pulse data',
            missing: !app,
            cpu: app?.cpu,
            memory: app?.memory,
            capacity: app?.memoryTotal
                ? number(app.memoryTotal / 1024) + ' GiB'
                : '',
            series: app?.series,
            disks: [
                ['Disk', app?.disk, capacity(app?.diskUsed, app?.diskTotal)],
            ],
        },
        {
            name: 'OSM & routing',
            status: !hostConfigured
                ? 'CloudWatch not configured'
                : !Number.isFinite(oldest)
                  ? 'No CloudWatch data'
                  : at - oldest >= 600
                    ? 'Stale · ' + time(oldest)
                    : 'CloudWatch · ' + time(oldest),
            missing: !Number.isFinite(oldest) || at - oldest >= 600,
            cpu: latest('cpu'),
            memory: latest('memory'),
            limits: { cpu: 85, memory: 90 },
            series: { cpu: host?.cpu?.series, memory: host?.memory?.series },
            disks: [
                ['OSM disk', latest('data'), null, 70],
                ['Graph disk', latest('graph')],
            ],
        },
    ];
});
</script>

<template>
    <section class="panel infrastructure flex flex-col p-5 sm:p-6">
        <div class="panel-title flex-wrap">
            <CpuChipIcon class="mint" />
            <h2>Infrastructure</h2>
            <span class="text-sm text-daf-text-secondary sm:ml-auto"
                >{{ timeframeLabel(snapshot.timeframe) }} ·
                {{ snapshot.bucketMinutes }}m averages</span
            >
        </div>
        <div class="hosts my-4 grid flex-1 gap-5">
            <div
                v-for="server in servers"
                :key="server.name"
                class="host flex min-w-0 flex-col justify-between gap-3"
            >
                <div
                    class="flex flex-wrap items-center justify-between gap-x-2"
                >
                    <h3 class="font-display text-base font-semibold">
                        {{ server.name }}
                    </h3>
                    <span
                        :class="{ amber: server.missing }"
                        class="text-[13px] text-daf-text-secondary"
                        >{{ server.status }}</span
                    >
                </div>
                <div
                    v-for="[key, label, color] in resources"
                    :key="key"
                    class="resource grid grid-cols-[auto_1fr_auto] items-center gap-4"
                >
                    <div class="min-w-20">
                        <span class="text-sm text-daf-text-secondary"
                            >{{ label
                            }}<span
                                v-if="key === 'memory' && server.capacity"
                                class="capacity"
                            >
                                · {{ server.capacity }}</span
                            ></span
                        >
                        <strong
                            :class="{
                                amber: server[key] > server.limits?.[key],
                            }"
                            class="value"
                        >
                            {{ percent(server[key]) }}
                            <ExclamationTriangleIcon
                                v-if="server[key] > server.limits?.[key]"
                                aria-label="Above threshold"
                                class="inline size-4"
                            />
                        </strong>
                    </div>
                    <div
                        v-if="peak(server.series?.[key]) != null"
                        :class="color"
                        aria-hidden="true"
                        class="spark flex h-12 items-end gap-px border-b border-daf-border-strong"
                    >
                        <i
                            v-for="(value, i) in server.series[key]"
                            :key="i"
                            :class="{
                                'min-h-px bg-current': value != null,
                                amber: value > server.limits?.[key],
                            }"
                            :style="{ height: Math.min(100, value ?? 0) + '%' }"
                            class="flex-1 rounded-t-sm"
                        ></i>
                    </div>
                    <span
                        v-else
                        class="text-center text-sm text-daf-text-secondary"
                        >No history</span
                    >
                    <div class="text-right text-sm text-daf-text-secondary">
                        Peak avg
                        <strong
                            class="block font-mono text-base font-medium text-daf-text-primary"
                            >{{ percent(peak(server.series?.[key])) }}</strong
                        >
                    </div>
                </div>
                <div class="disks flex gap-5">
                    <div
                        v-for="[label, value, size, limit] in server.disks"
                        :key="label"
                        class="flex-1"
                    >
                        <div
                            class="flex flex-wrap items-baseline justify-between gap-x-1"
                        >
                            <span class="text-sm text-daf-text-secondary">{{
                                label
                            }}</span>
                            <span
                                v-if="size"
                                class="text-[13px] text-daf-text-secondary"
                                >{{ size }}</span
                            >
                            <strong
                                :class="{ amber: value > limit }"
                                class="text-lg font-semibold"
                            >
                                {{ percent(value) }}
                                <ExclamationTriangleIcon
                                    v-if="value > limit"
                                    aria-label="Above threshold"
                                    class="inline size-4"
                                />
                            </strong>
                        </div>
                        <div
                            class="mt-1 h-2 overflow-hidden rounded-sm bg-daf-border"
                        >
                            <div
                                :class="value > limit ? 'amber' : 'mint'"
                                :style="{
                                    width: Math.min(100, value ?? 0) + '%',
                                }"
                                class="h-full bg-current"
                            ></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <dl
            class="freshness grid grid-cols-2 gap-2 border-t border-daf-border pt-3"
        >
            <div v-for="[key, label, limit] in freshness" :key="key">
                <dt class="text-sm text-daf-text-secondary">{{ label }}</dt>
                <dd
                    :class="{ amber: latest(key) > limit }"
                    class="font-display text-xl font-semibold"
                >
                    {{ duration(latest(key))
                    }}<span v-if="latest(key) > limit" class="text-sm">
                        late</span
                    >
                </dd>
            </div>
        </dl>
    </section>
</template>

<style scoped>
.infrastructure {
    container-type: inline-size;
}
.value {
    @apply block font-display text-2xl font-semibold leading-tight;
}
.host + .host {
    @apply border-t border-daf-border pt-4;
}
@container (width >= 570px) {
    .hosts {
        @apply grid-cols-2;
    }
    .host + .host {
        @apply border-l border-t-0 pl-5 pt-0;
    }
    .freshness {
        @apply grid-cols-5;
    }
}
@container (width < 860px) {
    .capacity {
        display: none;
    }
}
@container (width < 800px) {
    .hosts {
        gap: 12px;
        margin-block: 10px;
    }
    .host,
    .resource,
    .disks {
        gap: 6px;
    }
    .resource > div:first-child {
        min-width: 64px;
    }
    .spark {
        height: 35px;
    }
    .value {
        font-size: 20px;
    }
    .host h3,
    .disks strong {
        font-size: 15px;
    }
    .host span,
    .freshness dt {
        font-size: 12px;
    }
    .freshness dd {
        font-size: 17px;
    }
}
@container dashboard (width >= 1800px) {
    .host h3,
    .disks strong {
        font-size: 19px;
    }
    .host span,
    .freshness dt {
        font-size: 15px;
    }
    .value {
        font-size: 30px;
    }
    .spark {
        height: 64px;
    }
    .freshness dd {
        font-size: 24px;
    }
}
</style>
