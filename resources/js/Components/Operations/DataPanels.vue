<script setup>
import {
    CircleStackIcon,
    CpuChipIcon,
    ShieldCheckIcon,
} from '@heroicons/vue/24/outline';
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import { age, duration, number, time } from './format';

const props = defineProps({ snapshot: { type: Object, required: true } });
const capacities = [
    ['cpu', 'CPU', 'sky'],
    ['memory', 'Memory', 'purple'],
    ['data', 'OSM disk', 'mint'],
    ['graph', 'Graph disk', 'amber'],
];
const intervals = [
    ['source', 'Source lag'],
    ['current', 'Current lag'],
    ['history', 'History lag'],
    ['changesets', 'Changeset lag'],
    ['backup', 'Backup age'],
];
const oldest = computed(() =>
    Math.min(
        ...Object.values(props.snapshot.host || {}).map((metric) => metric.at),
    ),
);
function reading(id) {
    const value = props.snapshot.host?.[id];
    return value && props.snapshot.at - value.at < 600 ? value.value : null;
}
</script>

<template>
    <div class="data-panels grid gap-5">
        <section class="panel infrastructure p-5 sm:p-6">
            <div class="panel-title flex-wrap">
                <CpuChipIcon class="mint" />
                <h2>Infrastructure</h2>
                <span class="text-[13px] text-daf-text-secondary sm:ml-auto">
                    OSM &amp; routing · CloudWatch ·
                    {{
                        !snapshot.hostConfigured
                            ? 'Not configured'
                            : !Number.isFinite(oldest)
                              ? 'No recent readings'
                              : 'Oldest reading ' + time(oldest)
                    }}
                </span>
            </div>
            <div
                v-if="snapshot.hostConfigured"
                class="host-metrics mt-6 grid items-center gap-6"
            >
                <div class="grid grid-cols-2 gap-5">
                    <div
                        v-for="[id, label, tint] in capacities"
                        :key="id"
                        class="flex flex-col gap-2.5"
                    >
                        <div
                            class="flex items-center justify-between gap-2 text-[13px]"
                        >
                            <span class="text-daf-text-secondary">{{
                                label
                            }}</span>
                            <span class="font-mono text-xs">{{
                                reading(id) == null
                                    ? '—'
                                    : number(reading(id)) + '%'
                            }}</span>
                        </div>
                        <div class="meter h-2 rounded-sm bg-daf-border">
                            <div
                                :class="tint"
                                :style="{
                                    width:
                                        Math.min(100, reading(id) ?? 0) + '%',
                                }"
                                class="h-full bg-current"
                            ></div>
                        </div>
                    </div>
                </div>
                <dl
                    class="flex flex-wrap justify-between gap-4 border-t border-daf-border pt-4"
                >
                    <div v-for="[id, label] in intervals" :key="id">
                        <dt class="mb-1.5 text-[13px] text-daf-text-secondary">
                            {{ label }}
                        </dt>
                        <dd class="font-mono text-[13px]">
                            {{ duration(reading(id)) }}
                        </dd>
                    </div>
                </dl>
            </div>
            <p v-else class="mt-3 text-sm text-daf-text-secondary">
                Connect CloudWatch to see CPU, memory, disk usage, replication
                lag and backup age for OSM and GraphHopper.
            </p>
            <div
                class="app-host mt-5 flex flex-wrap items-center gap-x-7 gap-y-2 border-t border-daf-border pt-4 text-[13px]"
            >
                <span class="font-semibold">App host</span>
                <template v-if="snapshot.appHost">
                    <div
                        v-for="[id, label] in [
                            ['cpu', 'CPU'],
                            ['memory', 'Memory'],
                            ['disk', 'Disk'],
                        ]"
                        :key="id"
                        class="flex gap-2"
                    >
                        <span class="text-daf-text-secondary">{{ label }}</span>
                        <span class="font-mono text-xs">{{
                            snapshot.appHost[id] == null
                                ? '—'
                                : number(snapshot.appHost[id]) + '%'
                        }}</span>
                    </div>
                    <span class="text-daf-text-secondary sm:ml-auto"
                        >Pulse · {{ time(snapshot.appHost.at) }}</span
                    >
                </template>
                <span v-else class="text-daf-text-secondary"
                    >No recent Pulse reading</span
                >
            </div>
        </section>

        <div class="data-summary grid gap-5 lg:grid-cols-[1fr_2fr]">
            <section class="panel inventory p-5 sm:p-6">
                <div class="panel-title">
                    <CircleStackIcon class="sky" />
                    <h2>Camera inventory</h2>
                </div>
                <dl class="readings mt-3">
                    <div>
                        <dt>ALPR nodes</dt>
                        <dd>{{ number(snapshot.osm?.nodes) }}</dd>
                    </div>
                    <div>
                        <dt>Latest node sync</dt>
                        <dd>{{ age(snapshot.osm?.syncedAt, snapshot.at) }}</dd>
                    </div>
                    <div>
                        <dt>Marker file</dt>
                        <dd>
                            {{
                                snapshot.markerAt
                                    ? age(snapshot.markerAt, snapshot.at)
                                    : 'Missing'
                            }}
                        </dd>
                    </div>
                </dl>
            </section>
            <section class="panel moderation-jobs p-5 sm:p-6">
                <div class="panel-title">
                    <ShieldCheckIcon class="purple" />
                    <h2>Moderation jobs</h2>
                    <Link
                        :href="route('moderation.audit.index')"
                        class="mint ml-auto text-[13px] font-semibold hover:underline"
                        >Audit log ↗</Link
                    >
                </div>
                <div
                    v-if="snapshot.moderation?.length"
                    class="jobs mt-4 text-[13px]"
                >
                    <div class="job hidden text-daf-text-secondary">
                        <span>Process</span><span>State</span
                        ><span>Pending</span><span>Failed</span
                        ><span>Last success</span>
                    </div>
                    <div
                        v-for="job in snapshot.moderation"
                        :key="job.name"
                        class="job grid grid-cols-2 items-center gap-y-2 border-t border-daf-border py-2 font-mono text-xs"
                    >
                        <span class="capitalize">{{ job.name }}</span>
                        <span
                            :class="
                                job.state === 'failed'
                                    ? 'rose'
                                    : job.state === 'complete'
                                      ? 'mint'
                                      : 'sky'
                            "
                            >{{ job.state }}</span
                        >
                        <span
                            ><span class="job-label">Pending </span
                            >{{ number(job.pending_jobs) }}</span
                        >
                        <span
                            ><span class="job-label">Failed </span
                            >{{ number(job.failed_jobs) }}</span
                        >
                        <span class="col-span-2 text-daf-text-secondary"
                            ><span class="job-label">Last success </span
                            >{{
                                age(
                                    Date.parse(job.last_success_at) / 1000,
                                    snapshot.at,
                                )
                            }}</span
                        >
                    </div>
                </div>
                <p v-else class="empty">
                    {{
                        snapshot.moderation
                            ? 'No moderation jobs recorded'
                            : 'Moderation jobs unavailable'
                    }}
                </p>
            </section>
        </div>
    </div>
</template>
<style scoped>
.meter {
    mask-image: repeating-linear-gradient(90deg, black 0 4%, transparent 4% 5%);
}
.infrastructure,
.moderation-jobs {
    container-type: inline-size;
}
@container (max-width: 519px) {
    .host-metrics {
        @apply mt-3 gap-3;
    }
    .host-metrics > div {
        @apply gap-3;
    }
    .host-metrics > dl {
        @apply gap-2 pt-3;
    }
    .app-host {
        @apply mt-3 gap-x-4 pt-3;
    }
}
@container (min-width: 520px) {
    .host-metrics > div {
        @apply grid-cols-4;
    }
}
@container (min-width: 1100px) {
    .host-metrics {
        @apply grid-cols-[1.32fr_1fr];
    }
    .host-metrics > dl {
        @apply border-l border-t-0 pl-6 pt-0;
    }
}
@container (min-width: 440px) {
    .job-label {
        display: none;
    }
    .job > span {
        grid-column: auto;
    }
    .job {
        display: grid;
        grid-template-columns: 1.35fr 1.2fr 1fr 0.8fr 1.1fr;
        padding-block: 8px;
    }
}
</style>
