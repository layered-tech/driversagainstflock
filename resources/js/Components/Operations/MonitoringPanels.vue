<script setup>
import {
    ChevronRightIcon,
    CubeIcon,
    ExclamationCircleIcon,
    SignalIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline';
import { computed, nextTick, ref } from 'vue';
import { age, duration, number, timeframeLabel } from './format';

const props = defineProps({
    alarms: { type: Object, default: null },
    builder: { type: Object, default: null },
    routing: { type: Object, default: null },
    at: { type: Number, required: true },
    busy: Boolean,
    timeframe: { type: Number, required: true },
    bucketMinutes: { type: Number, required: true },
});
defineEmits(['retry']);
const modal = ref(null);
const detail = ref('');
const titles = {
    alarms: 'CloudWatch alarms',
    graph: 'GraphHopper',
    ors: 'OpenRouteService',
};
const current = computed(() => props.alarms?.current);
const history = computed(() => props.alarms?.history);
const build = computed(() => props.builder?.build);
const graph = computed(() => props.builder?.deployed);
const progress = computed(() => build.value?.progress);
const windowLabel = computed(() => timeframeLabel(props.timeframe));
const count = computed(() => current.value?.active?.length);
const fallback = computed(() => props.routing?.failures ?? null);
const samples = computed(() =>
    props.routing ? props.routing.available + props.routing.unavailable : 0,
);
function percent(count, total) {
    const rate = (100 * count) / total;
    if (rate > 0 && rate < 0.1) return '<0.1%';
    if (rate > 99.9 && rate < 100) return '>99.9%';
    return number(rate) + '%';
}
const availability = computed(() =>
    samples.value
        ? percent(props.routing.available, samples.value)
        : 'No samples',
);
const corridor = computed(() => build.value?.corridor);
const tiles = computed(() => corridor.value?.tiles);
const buildStatus = computed(() => {
    if (!build.value?.state) return unavailable(build.value?.error);
    if (
        progress.value?.phase === 'failed' ||
        build.value.state === 'build_failed'
    )
        return 'Failed';
    if (build.value.stale) return 'Stale';
    if (activeBuild.value)
        return progress.value?.percent != null
            ? progress.value.percent + '%'
            : 'Starting';
    return build.value.state === 'unknown' ? 'Unknown' : 'Built';
});
const corridorStatus = computed(() => {
    if (!corridor.value) return activeBuild.value ? 'Waiting' : '—';
    if (corridor.value.error) return unavailable(corridor.value.error);
    if (corridor.value.phase.startsWith('failed-')) return 'Failed';
    if (tiles.value?.total)
        return 'Publishing ' + percent(tiles.value.verified, tiles.value.total);
    return {
        exporting: 'Exporting',
        'reviewing-source-geometry': 'Reviewing',
        'validating-publishing': 'Publishing',
        published: 'Published',
    }[corridor.value.phase];
});
const deployment = computed(() => {
    if (!build.value?.release) return 'Unavailable';
    if (build.value.state === 'deployed') {
        if (!graph.value?.release) return 'Unconfirmed';
        return graph.value.release === build.value.release
            ? 'Deployed'
            : 'Version mismatch';
    }
    return (
        {
            built: 'Waiting',
            deployment_pending: 'Pending',
            deploying: 'Deploying',
            deployment_failed: 'Failed',
            unknown: 'Unknown',
        }[build.value.state] ?? 'Not started'
    );
});
const releaseFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});
function releaseDate(release) {
    const timestamp = Date.UTC(
        +release.slice(0, 4),
        +release.slice(4, 6) - 1,
        +release.slice(6, 8),
    );
    return Number.isFinite(timestamp)
        ? releaseFormatter.format(timestamp)
        : '—';
}
const estimated = computed(() =>
    build.value?.estimate?.at > props.at ? build.value.estimate.at : null,
);
const activeBuild = computed(
    () =>
        ['starting', 'running', 'building'].includes(build.value?.state) &&
        !build.value.stale &&
        progress.value?.phase !== 'failed',
);
const issue = computed(() => ({
    alarms: props.alarms?.error || current.value?.error || history.value?.error,
    graph:
        props.builder?.error ||
        build.value?.error ||
        progress.value?.error ||
        graph.value?.error ||
        corridor.value?.error ||
        tiles.value?.error,
    ors: !props.routing,
}));
const dateFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});
const date = (timestamp) =>
    timestamp && Number.isFinite(timestamp * 1000)
        ? dateFormatter.format(timestamp * 1000)
        : '—';
const label = (value) =>
    value
        ?.replaceAll('-', ' ')
        .replaceAll('_', ' ')
        .replace(/\bosm\b/gi, 'OSM')
        .replace(/postgresql/gi, 'PostgreSQL');
const unavailable = (error) =>
    ({ denied: 'Access denied', missing: 'No record found' })[error] ??
    'Unavailable';
async function show(name) {
    detail.value = name;
    await nextTick();
    modal.value?.showModal();
}
</script>

<template>
    <div class="monitors grid gap-5 lg:grid-cols-3">
        <button
            aria-haspopup="dialog"
            class="panel monitor"
            @click="show('alarms')"
        >
            <span class="panel-title"
                ><ExclamationCircleIcon
                    :class="count ? 'rose' : 'amber'" /><span class="name">{{
                    titles.alarms
                }}</span
                ><ChevronRightIcon class="ml-auto"
            /></span>
            <span v-if="!alarms" class="loading">Loading alarms…</span>
            <template v-else-if="current?.total">
                <span :class="count ? 'rose' : 'mint'" class="result"
                    ><strong>{{ count }}</strong> active
                    {{ count === 1 ? 'incident' : 'incidents' }}
                    <span
                        v-if="current.insufficient.length"
                        class="amber ml-auto text-xs"
                        >{{ current.insufficient.length }} without data</span
                    >
                    <span v-else class="ml-auto text-xs text-daf-text-secondary"
                        >{{ current.total }} monitored</span
                    >
                </span>
                <template v-if="count">
                    <span
                        v-for="incident in current.active.slice(0, 2)"
                        :key="incident.name"
                        class="hint alarm-name"
                        >{{ label(incident.name) }}</span
                    >
                </template>
                <span v-else-if="history?.error" class="hint amber"
                    >History · {{ unavailable(history.error) }}</span
                >
                <template v-else-if="history?.items?.length">
                    <span class="hint">
                        {{ history.items.length
                        }}{{ history.truncated ? '+' : '' }}
                        {{ history.items.length === 1 ? 'change' : 'changes' }}
                        · {{ age(history.items[0].at, at) }}
                    </span>
                    <span class="hint alarm-name"
                        >{{ label(history.items[0].name) }} ·
                        {{ label(history.items[0].to) }}</span
                    >
                </template>
                <span v-else class="hint">{{
                    history?.truncated
                        ? 'History incomplete'
                        : 'No changes in ' + windowLabel
                }}</span>
            </template>
            <template v-else>
                <span class="result amber">{{
                    current?.total === 0
                        ? 'No matching alarms'
                        : unavailable(current?.error)
                }}</span>
                <span class="hint">{{
                    history?.items?.length
                        ? 'Last change ' + age(history.items[0].at, at)
                        : 'No alarm data'
                }}</span>
            </template>
        </button>
        <button
            aria-haspopup="dialog"
            class="panel monitor"
            @click="show('graph')"
        >
            <span class="panel-title"
                ><CubeIcon class="purple" /><span class="name">{{
                    titles.graph
                }}</span
                ><ChevronRightIcon class="ml-auto"
            /></span>
            <span v-if="!builder" class="loading">Loading graph…</span>
            <span v-else class="graph-summary">
                <span>Deployed</span>
                <span
                    :class="graph?.release ? 'mint' : 'amber'"
                    :title="graph?.release"
                >
                    <template v-if="graph?.release"
                        >{{ releaseDate(graph.release) }} ·
                        {{ duration(Math.max(0, at - graph.createdAt)) }}
                        <span class="age-unit"> old</span></template
                    >
                    <template v-else>{{ unavailable(graph?.error) }}</template>
                </span>
                <span>Latest build</span>
                <span
                    :class="
                        activeBuild
                            ? 'purple'
                            : buildStatus === 'Built'
                              ? ''
                              : 'amber'
                    "
                    :title="build?.release"
                >
                    <template v-if="build?.release"
                        >{{ releaseDate(build.release) }} · </template
                    >{{ buildStatus }}
                </span>
                <span>Corridor</span>
                <span
                    :class="
                        corridor?.error || corridorStatus === 'Failed'
                            ? 'amber'
                            : tiles?.total
                              ? 'purple'
                              : ''
                    "
                    >{{ corridorStatus }}</span
                >
                <span>Deployment</span>
                <span :class="deployment === 'Deployed' ? 'mint' : 'amber'">{{
                    deployment
                }}</span>
            </span>
        </button>
        <button
            aria-haspopup="dialog"
            class="panel monitor"
            @click="show('ors')"
        >
            <span class="panel-title"
                ><SignalIcon class="sky" /><span class="name">{{
                    titles.ors
                }}</span
                ><ChevronRightIcon class="ml-auto"
            /></span>
            <template v-if="routing">
                <span class="result">
                    <strong>{{ number(fallback) }}</strong>
                    {{ fallback === 1 ? 'fallback' : 'fallbacks' }}
                    <span
                        :class="
                            !samples
                                ? 'text-daf-text-secondary'
                                : routing.unavailable
                                  ? 'amber'
                                  : 'mint'
                        "
                        class="ml-auto text-[13px]"
                        >{{ availability
                        }}{{ samples ? ' available' : '' }}</span
                    >
                </span>
                <span class="hint">{{
                    routing.requests
                        ? percent(fallback, routing.requests) +
                          ' of ' +
                          number(routing.requests) +
                          ' routing requests'
                        : 'No GraphHopper requests'
                }}</span>
                <span
                    v-if="routing.unavailable || routing.rejections"
                    class="hint amber"
                    >{{ number(routing.unavailable) }} ORS failed ·
                    {{ number(routing.rejections) }} GH 4xx</span
                >
            </template>
            <template v-else
                ><span class="result amber">Metrics unavailable</span
                ><span class="hint">Check Laravel Pulse</span></template
            >
        </button>
        <dialog
            v-if="detail"
            ref="modal"
            aria-labelledby="monitor-heading"
            class="panel w-[min(92vw,540px)] p-5 text-daf-text-primary backdrop:bg-black/70 sm:p-6"
            @click.self="modal.close()"
            @close="detail = ''"
        >
            <div class="flex items-center justify-between gap-2">
                <h2 id="monitor-heading">{{ titles[detail] }}</h2>
                <button
                    aria-label="Close details"
                    class="control"
                    @click="modal.close()"
                >
                    <XMarkIcon class="size-5" />
                </button>
            </div>
            <div v-if="detail === 'alarms'" class="detail">
                <h3>Active incidents</h3>
                <p v-if="!current?.total">
                    {{
                        current?.total === 0
                            ? 'No DAF infrastructure alarms found.'
                            : unavailable(current?.error) +
                              ' · CloudWatch alarm states'
                    }}
                </p>
                <p v-else-if="!count" class="mint">
                    No active incidents across {{ current.total }} alarms
                </p>
                <div
                    v-for="alarm in current?.active"
                    :key="alarm.name"
                    class="event"
                >
                    <span class="rose">{{ label(alarm.name) }}</span
                    ><time>{{ date(alarm.at) }}</time>
                </div>
                <template v-if="current?.insufficient?.length">
                    <h3>Insufficient data</h3>
                    <div
                        v-for="alarm in current.insufficient"
                        :key="alarm.name"
                        class="event"
                    >
                        <span class="amber">{{ label(alarm.name) }}</span
                        ><time>{{ date(alarm.at) }}</time>
                    </div>
                </template>
                <h3>Alarm history · {{ windowLabel }}</h3>
                <p v-if="!history?.items">
                    {{ unavailable(history?.error) }} · CloudWatch alarm history
                </p>
                <p v-else-if="!history.items.length && !history.truncated">
                    No state changes in this window.
                </p>
                <div
                    v-for="(event, index) in history?.items"
                    :key="index"
                    class="event"
                >
                    <div>
                        <div class="capitalize text-daf-text-primary">
                            {{ label(event.name) }}
                        </div>
                        <span class="text-xs"
                            >{{ label(event.from) }} →
                            <span
                                :class="
                                    event.to === 'ALARM'
                                        ? 'rose'
                                        : event.to === 'OK'
                                          ? 'mint'
                                          : 'amber'
                                "
                                >{{ label(event.to) }}</span
                            ></span
                        >
                    </div>
                    <time>{{ date(event.at) }}</time>
                </div>
                <p v-if="history?.truncated" class="mt-2">
                    Showing the latest matching events from a limited history
                    scan.
                </p>
            </div>
            <div v-if="detail === 'graph'" class="detail">
                <h3>Deployed graph</h3>
                <dl v-if="graph?.release" class="readings">
                    <div>
                        <dt>Version</dt>
                        <dd>{{ graph.release }}</dd>
                    </div>
                    <div>
                        <dt>Graph age</dt>
                        <dd>
                            {{ duration(Math.max(0, at - graph.createdAt)) }}
                        </dd>
                    </div>
                    <div>
                        <dt>Deployment recorded</dt>
                        <dd>{{ date(graph.deployedAt) }}</dd>
                    </div>
                </dl>
                <p v-else>
                    {{ unavailable(graph?.error) }} · Parameter Store release
                </p>
                <h3>Latest build</h3>
                <template v-if="build?.release">
                    <dl class="readings">
                        <div>
                            <dt>Version</dt>
                            <dd>{{ build.release }}</dd>
                        </div>
                        <div>
                            <dt>Graph build</dt>
                            <dd>{{ buildStatus }}</dd>
                        </div>
                        <div>
                            <dt>Started</dt>
                            <dd>{{ date(build.startedAt) }}</dd>
                        </div>
                        <div v-if="progress?.phase">
                            <dt>Stage</dt>
                            <dd class="capitalize">
                                {{ label(progress.phase) }} ·
                                {{ progress.percent }}%
                            </dd>
                        </div>
                        <div v-if="progress?.at">
                            <dt>Last progress</dt>
                            <dd>{{ date(progress.at) }}</dd>
                        </div>
                        <div v-if="progress?.elapsed != null">
                            <dt>Build time</dt>
                            <dd>{{ duration(progress.elapsed) }}</dd>
                        </div>
                        <div v-if="build.finishedAt && build.state === 'built'">
                            <dt>Build finished</dt>
                            <dd>{{ date(build.finishedAt) }}</dd>
                        </div>
                        <div v-if="activeBuild">
                            <dt>Estimated build finish</dt>
                            <dd>
                                {{
                                    estimated
                                        ? '≈ ' + date(estimated)
                                        : 'Pending'
                                }}
                            </dd>
                        </div>
                    </dl>
                    <progress
                        v-if="activeBuild && progress?.percent != null"
                        :value="progress.percent"
                        aria-label="Graph build"
                        class="mt-2 h-1.5 w-full accent-[var(--purple)]"
                        max="100"
                    ></progress>
                    <p v-if="estimated" class="mt-4">
                        Based on
                        {{
                            build.estimate.basis === 'previous'
                                ? 'the deployed graph’s build time'
                                : 'elapsed time and stage progress'
                        }}. Deployment time is excluded.
                    </p>
                    <p v-if="build.stale" class="amber mt-4">
                        The builder has not reported progress for over three
                        minutes.
                    </p>
                    <p v-if="progress?.error" class="amber mt-4">
                        {{ unavailable(progress.error) }} · S3 progress report
                    </p>
                    <h3>Road corridor publishing</h3>
                    <dl class="readings">
                        <div>
                            <dt>Status</dt>
                            <dd>{{ corridorStatus }}</dd>
                        </div>
                        <div v-if="corridor?.phase?.startsWith('failed-')">
                            <dt>Failed during</dt>
                            <dd>{{ label(corridor.phase.slice(7)) }}</dd>
                        </div>
                        <div v-if="tiles?.total">
                            <dt>Tiles verified</dt>
                            <dd>
                                {{ number(tiles.verified) }} /
                                {{ number(tiles.total) }}
                            </dd>
                        </div>
                        <div v-if="tiles?.error">
                            <dt>Tile counts</dt>
                            <dd class="amber">
                                {{ unavailable(tiles.error) }}
                            </dd>
                        </div>
                        <div v-if="corridor?.at">
                            <dt>Last report</dt>
                            <dd>{{ date(tiles?.at ?? corridor.at) }}</dd>
                        </div>
                    </dl>
                    <progress
                        v-if="tiles?.total"
                        :max="tiles.total"
                        :value="tiles.verified"
                        aria-label="Road corridor tiles verified"
                        class="mt-2 h-1.5 w-full accent-[var(--purple)]"
                    ></progress>
                    <h3>Latest build deployment</h3>
                    <dl class="readings">
                        <div>
                            <dt>Status</dt>
                            <dd>{{ deployment }}</dd>
                        </div>
                        <div
                            v-if="
                                build.finishedAt &&
                                [
                                    'deployed',
                                    'deployment_failed',
                                    'deployment_pending',
                                ].includes(build.state)
                            "
                        >
                            <dt>Workflow updated</dt>
                            <dd>{{ date(build.finishedAt) }}</dd>
                        </div>
                    </dl>
                    <p
                        v-if="
                            build.state === 'built' &&
                            corridor?.phase &&
                            corridor.phase !== 'published' &&
                            !corridor.phase.startsWith('failed-')
                        "
                        class="mt-3"
                    >
                        Deployment waits for the road corridor step to finish.
                    </p>
                </template>
                <p v-else>{{ unavailable(build?.error) }} · S3 build status</p>
            </div>
            <div v-if="detail === 'ors'" class="detail">
                <template v-if="routing">
                    <h3>Observed availability · {{ windowLabel }}</h3>
                    <div class="flex items-baseline gap-3">
                        <strong class="text-2xl text-daf-text-primary">{{
                            availability
                        }}</strong
                        >{{ number(samples) }} HTTP attempts
                    </div>
                    <div aria-hidden="true" class="mt-4 flex h-7 gap-0.5">
                        <i
                            v-for="(percent, i) in routing.buckets"
                            :key="i"
                            :style="{
                                background:
                                    percent == null
                                        ? 'var(--border-strong)'
                                        : percent === 100
                                          ? 'var(--mint)'
                                          : percent === 0
                                            ? 'var(--rose)'
                                            : 'var(--amber)',
                            }"
                            class="flex-1 rounded-sm"
                        ></i>
                    </div>
                    <div class="mb-3 mt-1 flex justify-between text-xs">
                        <span>{{ windowLabel }} ago</span><span>Now</span>
                    </div>
                    <p>
                        {{ number(routing.available) }} successful,
                        {{ number(routing.unavailable) }} failed. Each bar
                        represents {{ bucketMinutes }} min. Gray means no
                        samples, amber means mixed results.
                    </p>
                    <h3>GraphHopper fallbacks · {{ windowLabel }}</h3>
                    <dl class="readings">
                        <div>
                            <dt>Fallback rate</dt>
                            <dd>
                                {{
                                    routing.requests
                                        ? percent(fallback, routing.requests)
                                        : '—'
                                }}
                            </dd>
                        </div>
                        <div>
                            <dt>Routing requests</dt>
                            <dd>{{ number(routing.requests) }}</dd>
                        </div>
                        <div>
                            <dt>Fallbacks to OpenRouteService</dt>
                            <dd>{{ number(routing.failures) }}</dd>
                        </div>
                        <div>
                            <dt>GraphHopper 4xx errors (no fallback)</dt>
                            <dd>{{ number(routing.rejections) }}</dd>
                        </div>
                    </dl>
                    <p class="mt-4">
                        Each directions request counts once. Availability uses
                        actual OpenRouteService directions calls, including
                        retries. GraphHopper 4xx errors count toward total
                        requests.
                    </p>
                </template>
                <p v-else class="mt-5">
                    Laravel Pulse readings are unavailable.
                </p>
            </div>
            <div
                v-if="detail === 'alarms' && issue.alarms === 'denied'"
                class="mt-4 text-sm text-daf-text-secondary"
            >
                Check
                <code v-if="current?.error === 'denied'"
                    >cloudwatch:DescribeAlarms</code
                ><span
                    v-if="
                        current?.error === 'denied' &&
                        history?.error === 'denied'
                    "
                >
                    and </span
                ><code v-if="history?.error === 'denied'"
                    >cloudwatch:DescribeAlarmHistory</code
                >
                on Laravel’s AWS identity.
            </div>
            <div
                v-if="detail === 'graph' && issue.graph === 'denied'"
                class="mt-4 text-sm text-daf-text-secondary"
            >
                <p
                    v-if="
                        build?.error === 'denied' ||
                        progress?.error === 'denied' ||
                        corridor?.error === 'denied' ||
                        tiles?.error === 'denied'
                    "
                >
                    Build and corridor reports require
                    <code>s3:GetObject</code>.
                </p>
                <p v-if="graph?.error === 'denied'">
                    The deployed version requires <code>ssm:GetParameter</code>.
                </p>
            </div>
            <button
                v-if="issue[detail]"
                :disabled="busy"
                class="control mt-5 px-4 text-sm"
                @click="$emit('retry')"
            >
                Refresh readings
            </button>
        </dialog>
    </div>
</template>

<style scoped>
code {
    @apply break-all text-xs;
}
.monitor {
    @apply flex min-w-0 flex-col gap-1.5 px-5 py-4 text-left transition-colors hover:border-daf-border-strong hover:bg-daf-surface-card;
}
.panel-title {
    width: 100%;
}
.panel-title svg:last-child {
    @apply size-4 text-daf-text-tertiary;
}
.name {
    @apply font-display text-[16px] font-semibold tracking-tight;
}
.graph-summary {
    @apply grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 text-[13px] tabular-nums leading-4;
}
.graph-summary > :nth-child(odd) {
    @apply text-daf-text-secondary;
}
.graph-summary > :nth-child(even) {
    @apply truncate text-right font-medium;
}
@container dashboard (width < 1450px) {
    .age-unit {
        display: none;
    }
    .graph-summary {
        @apply gap-y-0 text-xs leading-[14px];
    }
}
.result {
    @apply mt-1 flex min-h-7 w-full items-center gap-2 text-sm font-semibold;
}
.result strong {
    @apply font-display text-[23px] font-semibold leading-tight;
}
.hint {
    @apply max-w-full text-[13px] text-daf-text-secondary first-letter:uppercase;
}
.alarm-name {
    @apply truncate;
}
@container dashboard (width < 1450px) {
    .alarm-name + .alarm-name,
    .hint + .alarm-name {
        display: none;
    }
}
.loading {
    @apply mt-2 text-sm text-daf-text-secondary motion-safe:animate-pulse;
}
.detail {
    @apply text-sm text-daf-text-secondary;
}
.detail h3 {
    @apply mb-2 mt-5 font-display text-[15px] font-semibold text-daf-text-primary;
}
.detail dd {
    @apply break-all text-right text-daf-text-primary;
}
.event {
    @apply flex items-center justify-between gap-2 border-b border-daf-border py-2.5;
}
.event time {
    @apply shrink-0 font-mono text-[11px];
}
.event > :first-child {
    @apply break-words first-letter:uppercase;
}
</style>
