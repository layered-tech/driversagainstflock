<script setup>
import {
    BoltIcon,
    CircleStackIcon,
    ClockIcon,
    GlobeAmericasIcon,
    MapIcon,
    QueueListIcon,
    Square3Stack3DIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline';
import { computed, nextTick, ref } from 'vue';
import { pulseSeconds } from './display';
import { age, number, time, timeframeLabel } from './format';

const props = defineProps({
    snapshot: { type: Object, required: true },
    live: Boolean,
});
const dialog = ref(null);
const selectedId = ref(null);
const selected = computed(() =>
    nodes.value.find((node) => node.id === selectedId.value),
);
const units = {
    database: 'queries',
    redis: 'commands',
    horizon: 'jobs',
    routing: 'calls',
    osm: 'queries',
    scheduler: 'tasks',
};
function activity(id) {
    const count = props.snapshot.serviceActivity?.[id];
    const rate = count == null ? null : count / props.snapshot.timeframe;
    return {
        count,
        period: pulseSeconds(rate),
        label:
            rate == null
                ? '—/min'
                : (rate > 0 && rate < 0.1 ? '<0.1' : number(rate)) + '/min',
    };
}
const nodes = computed(() => {
    const { database, redis, horizon, scheduler, routing, osm, at } =
        props.snapshot;
    return [
        [
            'database',
            'PostgreSQL',
            CircleStackIcon,
            'sky',
            database,
            'Query',
            'Times a read-only query against the primary application database. A successful query confirms the app can reach PostgreSQL.',
        ],
        [
            'redis',
            'Redis',
            BoltIcon,
            'rose',
            redis,
            'Ping',
            'Checks whether the default Redis connection responds to PING. Horizon reports on the queue workers separately.',
        ],
        [
            'horizon',
            'Horizon',
            QueueListIcon,
            'purple',
            horizon,
            horizon?.state,
            'Horizon reports active supervisors and queue processes. Inactive means no master is reporting. Paused supervisors stop taking new jobs.',
        ],
        [
            'routing',
            'GraphHopper',
            MapIcon,
            'mint',
            routing,
            routing?.ok ? 'Profile' : routing?.state,
            'Checks the configured profile on the private routing service. No route is calculated.',
        ],
        [
            'osm',
            'OSM PostGIS',
            GlobeAmericasIcon,
            'sky',
            osm,
            osm?.nodes != null ? number(osm.nodes) + ' nodes' : null,
            'Reads the published ALPR inventory and the latest node sync time once a minute. An empty inventory needs attention. Replication lag is tracked separately in CloudWatch.',
        ],
        [
            'scheduler',
            'Scheduler',
            ClockIcon,
            'amber',
            scheduler,
            scheduler?.beat ? age(scheduler.beat, at) : 'No heartbeat',
            'The Laravel scheduler writes a heartbeat every minute. A gap over two minutes needs attention. A missing heartbeat may mean the scheduler has not run yet.',
        ],
    ].map(([id, name, icon, tint, probe, subtitle, description], index) => ({
        id,
        name,
        icon,
        tint,
        probe,
        description,
        subtitle:
            probe?.state === 'Check failed' || !probe
                ? 'Check failed'
                : subtitle,
        status:
            probe?.ok == null ? 'Unknown' : probe.ok ? 'Healthy' : 'Attention',
        activity: activity(id),
        path: [
            'M0 50 H44 Q60 50 60 66 V110 Q60 126 76 126 H150',
            'M0 150 H150',
            'M0 250 H44 Q60 250 60 234 V190 Q60 174 76 174 H150',
        ][index % 3],
    }));
});
const counts = computed(() =>
    ['Healthy', 'Attention', 'Unknown'].map((label) => ({
        label,
        count: nodes.value.filter((node) => node.status === label).length,
    })),
);

async function inspect(id) {
    selectedId.value = id;
    await nextTick();
    dialog.value?.showModal();
}
</script>

<template>
    <section
        aria-labelledby="map-heading"
        class="panel service-map flex flex-col"
    >
        <div
            class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6"
        >
            <h2 id="map-heading">Service map</h2>
            <div class="flex gap-3 text-[13px] sm:gap-4">
                <span
                    v-for="item in counts"
                    :key="item.label"
                    :data-status="item.label"
                    class="flex items-center gap-1.5 text-daf-text-secondary"
                >
                    <i class="light"></i>{{ item.count }}
                    {{
                        item.label === 'Attention'
                            ? item.count === 1
                                ? 'warning'
                                : 'warnings'
                            : item.label.toLowerCase()
                    }}
                </span>
            </div>
        </div>
        <div :class="{ moving: live }" class="diagram">
            <svg
                aria-hidden="true"
                class="links"
                preserveAspectRatio="none"
                viewBox="0 0 300 300"
            >
                <g
                    v-for="(node, i) in nodes"
                    :key="node.id"
                    :data-status="node.status"
                    :transform="i >= 3 ? 'translate(300 0) scale(-1 1)' : ''"
                >
                    <path :d="node.path" class="wire" />
                    <path
                        v-if="node.activity.period"
                        :d="node.path"
                        :style="{
                            animationDuration: node.activity.period + 's',
                        }"
                        class="flow"
                    />
                </g>
            </svg>
            <div class="core">
                <Square3Stack3DIcon class="size-8" />
                <span
                    class="font-display text-sm font-semibold text-daf-text-primary"
                    >DAF</span
                >
            </div>
            <button
                v-for="node in nodes"
                :key="node.id"
                :data-status="node.status"
                :title="'Inspect ' + node.name"
                aria-haspopup="dialog"
                class="service"
                @click="inspect(node.id)"
            >
                <span :class="node.tint" class="icon-box"
                    ><component :is="node.icon" class="size-[21px]"
                /></span>
                <span
                    class="service-info flex min-w-0 flex-col gap-1 text-left"
                >
                    <span class="font-display text-[14px] font-semibold">{{
                        node.name
                    }}</span>
                    <span class="rate font-mono text-sm font-semibold"
                        ><span class="sr-only">{{ units[node.id] }} </span
                        >{{ node.activity.label }}</span
                    >
                    <span class="subtitle"
                        >{{ node.subtitle
                        }}<template
                            v-if="
                                node.probe?.ok &&
                                ['database', 'redis', 'routing'].includes(
                                    node.id,
                                )
                            "
                        >
                            · {{ node.probe.ms || '&lt;1' }}&nbsp;ms</template
                        ></span
                    >
                </span>
                <i class="light ml-auto"></i
                ><span class="sr-only">{{ node.status }}</span>
            </button>
        </div>
        <dialog
            ref="dialog"
            aria-labelledby="detail-name"
            class="panel w-[min(92vw,420px)] p-6 text-daf-text-primary backdrop:bg-black/70"
            @click.self="dialog.close()"
        >
            <div
                v-if="selected"
                :data-status="selected.status"
                class="flex flex-col gap-5"
            >
                <div class="flex items-center gap-3">
                    <span :class="selected.tint" class="icon-box"
                        ><component :is="selected.icon" class="size-5"
                    /></span>
                    <h2 id="detail-name">{{ selected.name }}</h2>
                    <button
                        aria-label="Close details"
                        class="control ml-auto"
                        @click="dialog.close()"
                    >
                        <XMarkIcon class="size-5" />
                    </button>
                </div>
                <div
                    class="flex items-center gap-2 text-sm font-semibold"
                    style="color: var(--status)"
                >
                    <i class="light"></i>{{ selected.status }} ·
                    {{ selected.probe?.state || selected.subtitle }}
                </div>
                <p class="text-sm leading-relaxed text-daf-text-secondary">
                    {{ selected.description }}
                </p>
                <dl v-if="selected.probe" class="readings">
                    <div>
                        <dt>
                            Activity · {{ timeframeLabel(snapshot.timeframe) }}
                        </dt>
                        <dd>
                            {{ number(selected.activity.count) }}
                            {{ units[selected.id] }}
                        </dd>
                    </div>
                    <div>
                        <dt>Last check</dt>
                        <dd>{{ time(selected.probe.at) }}</dd>
                    </div>
                    <div>
                        <dt>Check duration</dt>
                        <dd>{{ selected.probe.ms || '&lt;1' }} ms</dd>
                    </div>
                    <div v-if="selected.id === 'osm'">
                        <dt>Latest node sync</dt>
                        <dd>{{ age(selected.probe.syncedAt, snapshot.at) }}</dd>
                    </div>
                    <div v-if="selected.id === 'horizon'">
                        <dt>Worker processes</dt>
                        <dd>{{ number(selected.probe.workers) }}</dd>
                    </div>
                </dl>
            </div>
        </dialog>
    </section>
</template>

<style scoped>
.service-map {
    container: service-map / inline-size;
    background:
        radial-gradient(ellipse at 50% 55%, #13312a70, transparent 56%),
        var(--panel);
}
.diagram {
    isolation: isolate;
    position: relative;
    flex: 1;
    display: grid;
    grid-template-columns: 28% 1fr 28%;
    grid-template-rows: repeat(3, 1fr);
    grid-auto-flow: column;
    align-items: center;
    margin: 16px 4% 20px;
    min-height: 304px;
}
.diagram::before {
    content: '';
    position: absolute;
    inset: -10px -4%;
    z-index: -2;
    background-image: radial-gradient(#819bab3d 0.75px, transparent 1px);
    background-size: 15px 15px;
    mask-image: linear-gradient(transparent, black 10%, black 90%, transparent);
}
.links {
    position: absolute;
    z-index: -1;
    width: 44%;
    left: 28%;
    height: 100%;
    overflow: visible;
}
.links path {
    fill: none;
    stroke: var(--status);
    vector-effect: non-scaling-stroke;
}
.wire {
    opacity: 0.42;
    stroke-width: 1.4;
}
[data-status='Unknown'] .wire {
    stroke-dasharray: 4 5;
}
.flow {
    visibility: hidden;
}
@media (prefers-reduced-motion: no-preference) {
    .moving .flow {
        visibility: visible;
        stroke-width: 3;
        stroke-linecap: round;
        stroke-dasharray: 12 388;
        filter: drop-shadow(0 0 4px var(--status));
        animation: flow linear infinite;
    }
}
@keyframes flow {
    from {
        stroke-dashoffset: 14;
    }
    to {
        stroke-dashoffset: -386;
    }
}
.core {
    grid-area: 1 / 2 / 4 / 3;
    place-self: center;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 5px;
    position: relative;
    width: 106px;
    aspect-ratio: 1;
    background: radial-gradient(ellipse at top, #19513f, #102821 85%);
    border: 1px solid #42d697ae;
    color: var(--mint);
    box-shadow:
        inset 0 0 24px #45eb9321,
        0 0 36px #1ecc7822;
    border-radius: 50%;
}
.core::before,
.core::after {
    content: '';
    border: 1px solid #48dda641;
    border-radius: 50%;
    position: absolute;
    inset: -9px;
}
.core::after {
    inset: -21px;
    border-style: dashed;
}
.service {
    display: flex;
    align-items: center;
    gap: 11px;
    min-height: 68px;
    padding: 10px 14px;
    border: 1px solid #33404b;
    border-radius: 12px;
    background: linear-gradient(115deg, #1b232d, #171e26);
    box-shadow: 0 3px 8px #0002;
    transition:
        border-color 0.17s,
        background-color 0.17s;
}
.service:hover {
    border-color: var(--status);
}
.subtitle {
    font: 11px/1.35 var(--font-mono);
    color: var(--text-secondary);
}
.service[data-status='Attention'] .subtitle {
    color: var(--amber);
}
@container (max-width: 745px) {
    .diagram {
        grid-template-columns: 31% 1fr 31%;
    }
    .links {
        width: 38%;
        left: 31%;
    }
    .service {
        padding: 9px;
        gap: 8px;
    }
    .service .icon-box {
        width: 30px;
        height: 30px;
    }
    .subtitle {
        font-size: 10.5px;
    }
}
@container (min-width:586px) and (max-width:660px) {
    .service .icon-box {
        width: 27px;
        height: 27px;
    }
    .service {
        gap: 6px;
        padding: 8px;
    }
    .service .font-display {
        font-size: 13px;
    }
    .core {
        width: 90px;
    }
}
@container (390px <= width < 586px) {
    .core {
        width: 76px;
    }
    .service {
        padding: 6px;
        gap: 4px;
    }
    .service .icon-box {
        display: none;
    }
    .service .rate,
    .service .font-display {
        font-size: 13px;
    }
}
@container service-map (width < 390px) {
    .diagram {
        grid-template-columns: 1fr 1fr;
        grid-template-rows: auto;
        grid-auto-flow: row;
        gap: 9px;
        margin: 22px 16px 16px;
    }
    .core {
        grid-area: 1 / 1 / 2 / 3;
        width: 82px;
        margin: 5px 0 16px;
        gap: 0;
    }
    .core::after {
        inset: -14px;
    }
    .links {
        display: none;
    }
    .service {
        position: relative;
        align-items: start;
        flex-direction: column;
        height: 100%;
        padding: 12px;
    }
    .service .light {
        position: absolute;
        top: 20px;
        right: 15px;
    }
    .subtitle {
        font-size: 11px;
    }
}
</style>
