<script setup>
import DafInternalHeader from '@/Components/Daf/DafInternalHeader.vue';
import ActivityPanels from '@/Components/Operations/ActivityPanels.vue';
import ApiTraffic from '@/Components/Operations/ApiTraffic.vue';
import DataPanels from '@/Components/Operations/DataPanels.vue';
import MonitoringPanels from '@/Components/Operations/MonitoringPanels.vue';
import ServiceMap from '@/Components/Operations/ServiceMap.vue';
import { displayScale } from '@/Components/Operations/display';
import { time } from '@/Components/Operations/format';
import {
    ArrowPathIcon,
    ArrowsPointingInIcon,
    ArrowsPointingOutIcon,
    ArrowUpRightIcon,
    ExclamationTriangleIcon,
    PauseIcon,
    PlayIcon,
} from '@heroicons/vue/24/outline';
import { Head } from '@inertiajs/vue3';
import { computed, inject, onMounted, onUnmounted, ref } from 'vue';

const props = defineProps({
    environment: { type: String, required: true },
    tools: { type: Object, required: true },
});
const route = inject('route');
const links = computed(() =>
    Object.entries(props.tools).filter(([, url]) => url),
);
const snapshot = ref(null);
const busy = ref(false);
const paused = ref(false);
const intervals = [5, 10, 30, 60];
const intervalKey = 'daf-operations-refresh-seconds';
const refreshSeconds = ref(10);
const error = ref('');
const expired = ref(false);
const fullscreen = ref(false);
const expandable = ref(false);
const scale = ref(null);
const live = computed(
    () => snapshot.value !== null && !paused.value && !error.value,
);
let timer;
const alarms = ref(null);
const builder = ref(null);
const pending = new Map();

async function read(name, target) {
    if (pending.has(name) || expired.value) return;
    const request = new AbortController();
    pending.set(name, request);
    const timeout = setTimeout(() => request.abort(), 12000);
    try {
        const response = await fetch(route('operations.' + name), {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal: request.signal,
        });
        if ([401, 403].includes(response.status) || response.redirected) {
            expired.value = true;
            snapshot.value = alarms.value = builder.value = null;
            error.value = 'Your session no longer has access to Operations.';
            return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!data?.at) throw new Error();
        if (expired.value) return;
        target.value = data;
        if (name === 'snapshot') error.value = '';
    } catch {
        if (expired.value) return;
        if (name === 'snapshot') {
            error.value = snapshot.value
                ? 'Refresh failed. Showing the last readings.'
                : 'Could not load the stack.';
        } else {
            target.value = { error: 'unavailable' };
        }
    } finally {
        clearTimeout(timeout);
        pending.delete(name);
    }
}

async function refresh() {
    if (busy.value || expired.value) return;
    busy.value = true;
    await Promise.all([
        read('alarms', alarms),
        read('builder', builder),
        read('snapshot', snapshot),
    ]);
    busy.value = false;
}

function scheduleUpdates(immediate = false) {
    clearInterval(timer);
    if (paused.value || document.hidden || expired.value) return;
    timer = setInterval(refresh, refreshSeconds.value * 1000);
    if (immediate) refresh();
}
function changeInterval() {
    scheduleUpdates();
    try {
        window.localStorage.setItem(intervalKey, String(refreshSeconds.value));
    } catch {
        // Keep the selection for this page when storage is unavailable.
    }
}
function onVisibilityChange() {
    scheduleUpdates(true);
}
function toggle() {
    paused.value = !paused.value;
    scheduleUpdates(true);
}
function onFullscreen() {
    fullscreen.value = Boolean(document.fullscreenElement);
    scale.value = displayScale(
        window,
        fullscreen.value ||
            window.matchMedia('(display-mode: fullscreen)').matches,
    );
}
async function expand() {
    try {
        if (fullscreen.value) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch {
        expandable.value = false;
    }
}
onMounted(() => {
    try {
        const saved = Number(window.localStorage.getItem(intervalKey));
        if (intervals.includes(saved)) refreshSeconds.value = saved;
    } catch {
        // Use the default when storage is unavailable.
    }
    expandable.value = document.fullscreenEnabled;
    onFullscreen();
    window.addEventListener('resize', onFullscreen);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('visibilitychange', onVisibilityChange);
    scheduleUpdates(true);
});
onUnmounted(() => {
    for (const request of pending.values()) request.abort();
    clearInterval(timer);
    window.removeEventListener('resize', onFullscreen);
    document.removeEventListener('fullscreenchange', onFullscreen);
    document.removeEventListener('visibilitychange', onVisibilityChange);
});
</script>

<template>
    <div
        :class="{ wall: scale }"
        class="operations min-h-screen bg-daf-surface-page font-ui text-daf-text-primary antialiased"
        data-theme="dark"
    >
        <Head title="Operations" />
        <DafInternalHeader navigation />
        <main
            :style="{ zoom: scale }"
            class="shell flex w-full flex-col gap-5 px-4 pb-10 sm:px-6 2xl:px-12"
        >
            <div
                class="toolbar flex flex-wrap items-center justify-between gap-4 pb-1 pt-6 sm:pt-8"
            >
                <div class="flex items-center gap-3.5">
                    <h1
                        class="font-display text-[28px] font-semibold tracking-tight sm:text-[32px]"
                    >
                        Stack overview
                    </h1>
                    <span class="tag uppercase">{{ environment }}</span>
                </div>
                <div v-if="!expired" class="flex flex-wrap items-center gap-2">
                    <span
                        v-if="snapshot"
                        class="mr-1 text-[13px] text-daf-text-secondary max-[379px]:w-full"
                        ><span class="min-[380px]:max-[450px]:hidden"
                            >Updated
                        </span>
                        <time class="font-mono text-xs">{{
                            time(snapshot.at)
                        }}</time></span
                    >
                    <button
                        :aria-label="
                            paused ? 'Resume updates' : 'Pause updates'
                        "
                        :class="{ live: live }"
                        :title="paused ? 'Resume updates' : 'Pause updates'"
                        class="control gap-2 px-3 text-[13px] font-semibold"
                        @click="toggle"
                    >
                        <i v-if="live" class="light"></i
                        >{{
                            paused
                                ? 'Paused'
                                : error
                                  ? 'Retrying'
                                  : snapshot
                                    ? 'Live'
                                    : 'Connecting'
                        }}
                        <component
                            :is="paused ? PlayIcon : PauseIcon"
                            class="size-3.5 stroke-[2.4]"
                        />
                    </button>
                    <select
                        v-model.number="refreshSeconds"
                        aria-label="Refresh interval"
                        class="control cursor-pointer py-0 pl-2.5 pr-8 text-[13px] font-semibold focus:ring-emerald-400"
                        title="Refresh interval"
                        @change="changeInterval"
                    >
                        <option
                            v-for="seconds in intervals"
                            :key="seconds"
                            :value="seconds"
                        >
                            {{ seconds === 60 ? '1 min' : `${seconds}s` }}
                        </option>
                    </select>
                    <button
                        :disabled="busy"
                        aria-label="Refresh now"
                        class="control"
                        title="Refresh now"
                        @click="refresh"
                    >
                        <ArrowPathIcon
                            :class="{ 'motion-safe:animate-spin': busy }"
                            class="size-[17px]"
                        />
                    </button>
                    <button
                        v-if="expandable && (!scale || fullscreen)"
                        :aria-label="
                            fullscreen ? 'Exit full screen' : 'Full screen'
                        "
                        :title="fullscreen ? 'Exit full screen' : 'Full screen'"
                        class="control"
                        @click="expand"
                    >
                        <component
                            :is="
                                fullscreen
                                    ? ArrowsPointingInIcon
                                    : ArrowsPointingOutIcon
                            "
                            class="size-[17px]"
                        />
                    </button>
                </div>
            </div>
            <div
                v-if="error"
                class="amber flex items-center gap-3 rounded-dafSm border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-sm"
                role="alert"
            >
                <ExclamationTriangleIcon class="size-5 shrink-0" />{{ error }}
                <a
                    v-if="expired"
                    :href="route('operations.index')"
                    class="ml-auto font-semibold underline"
                    >Sign in</a
                >
                <button
                    v-else
                    :disabled="busy"
                    class="ml-auto shrink-0 font-semibold underline"
                    @click="refresh"
                >
                    Retry now
                </button>
            </div>
            <div
                v-if="snapshot"
                class="panel-grid grid min-w-0 grid-cols-1 gap-5"
            >
                <MonitoringPanels
                    :alarms="alarms"
                    :at="snapshot.at"
                    :builder="builder"
                    :busy="busy"
                    :routing="snapshot.openRouteService"
                    @retry="refresh"
                />
                <div class="hero-grid">
                    <ServiceMap :live="live" :snapshot="snapshot" />
                    <ApiTraffic :traffic="snapshot.traffic" />
                </div>
                <ActivityPanels :snapshot="snapshot" />
                <DataPanels :snapshot="snapshot" />
            </div>
            <div
                v-else-if="busy"
                class="hero-grid motion-safe:animate-pulse"
                role="status"
            >
                <span class="sr-only">Checking services</span>
                <div class="panel h-96"></div>
                <div class="panel h-96"></div>
            </div>
            <div
                v-if="links.length"
                class="flex gap-6 text-sm text-daf-text-secondary md:hidden"
            >
                <a
                    v-for="[label, url] in links"
                    :key="label"
                    :href="url"
                    class="flex items-center gap-1"
                    rel="noopener"
                    target="_blank"
                    >{{ label }} <ArrowUpRightIcon class="size-3.5"
                /></a>
            </div>
        </main>
    </div>
</template>

<style>
.operations {
    --panel: #12171e;
    --mint: #53e5a5;
    --amber: #ffc16a;
    --sky: #74b7ff;
    --rose: #ff848f;
    --purple: #b39bff;
    --muted: #96a5b7;
    --border: #28313c;
    --text-secondary: #acb9c8;
    font-variant-numeric: tabular-nums;
}
.operations .hero-grid {
    @apply grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(345px,1fr)];
}
.operations .panel {
    @apply min-w-0 rounded-dafMd border border-daf-border;
    background-color: var(--panel);
}
.operations .panel-title {
    @apply flex items-center gap-2.5;
}
.operations .panel-title > svg {
    @apply size-5;
}
.operations .empty {
    @apply grid min-h-32 place-items-center text-center text-sm text-daf-text-secondary;
}
.operations h2 {
    @apply font-display text-[17px] font-semibold tracking-[-.02em];
}
.operations .tag {
    @apply rounded-md border border-daf-border-strong bg-daf-surface-alt px-2 py-1 font-mono text-[11px] font-medium tracking-wide text-daf-text-secondary;
}
.operations .control {
    @apply inline-flex h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-daf-border-strong text-daf-text-secondary transition-colors hover:bg-daf-surface-alt hover:text-white disabled:opacity-60;
    background-color: var(--panel);
}
.operations .control:hover {
    background-color: var(--surface-card-alt);
}
:fullscreen .operations header,
.operations.wall header {
    display: none;
}
:fullscreen .operations .shell {
    padding: 16px;
    gap: 12px;
}
:fullscreen .operations .toolbar {
    padding: 0;
}
:fullscreen .operations .panel-grid,
:fullscreen .operations .hero-grid {
    gap: 12px;
}
.operations .live {
    color: var(--mint);
    background: #10251e;
    border-color: #214e3c;
    --status: var(--mint);
}
.operations .mint,
.operations [data-status='Healthy'] {
    --status: var(--mint);
}
.operations .amber,
.operations [data-status='Attention'] {
    --status: var(--amber);
}
.operations [data-status='Unknown'] {
    --status: var(--muted);
}
.operations .mint {
    color: var(--mint);
}
.operations .amber {
    color: var(--amber);
}
.operations .rose {
    color: var(--rose);
}
.operations .purple {
    color: var(--purple);
}
.operations .sky {
    color: var(--sky);
}
.operations .light {
    @apply inline-block size-[7px] shrink-0 rounded-full;
    background: var(--status);
    box-shadow: 0 0 8px color-mix(in srgb, var(--status) 36%, transparent);
}
.operations [data-status='Unknown'] .light {
    border: 1.5px solid var(--status);
    background: transparent;
}
.operations .icon-box {
    @apply inline-flex size-9 shrink-0 items-center justify-center rounded-dafSm;
    background: color-mix(in srgb, currentColor 10%, transparent);
}
.operations .readings > div {
    @apply flex items-center justify-between gap-4 border-b border-daf-border py-3 text-sm last:border-b-0 last:pb-0;
}
.operations .readings dt {
    @apply text-daf-text-secondary;
}
.operations .readings dd {
    @apply font-mono text-[13px] font-medium;
}
@media (min-width: 1280px) {
    .operations .shell {
        @apply gap-4 pb-4;
    }
    .operations .toolbar {
        @apply pt-4;
    }
    .operations .panel-grid {
        @apply grid-cols-4 gap-4;
    }
    .operations .monitors {
        @apply gap-4;
    }
    .operations .panel-grid .hero-grid,
    .operations .activity,
    .operations .data-panels,
    .operations .data-summary {
        display: contents;
    }
    .operations .service-map {
        grid-column: span 2;
    }
    .operations section.panel:not(.service-map) {
        @apply p-4;
    }
}
@media (1280px <= width < 1800px) {
    .operations .monitors {
        grid-column: span 3;
    }
    .operations .diagram {
        min-height: 250px;
    }
    .operations:not(.wall) .request-count {
        @apply mb-4 mt-2;
    }
    .operations:not(.wall) .plot {
        @apply mb-8 min-h-24;
    }
    .operations:not(.wall) .inventory {
        grid-column: 4;
        grid-row: 1;
    }
    .operations:not(.wall) .inventory .readings {
        @apply flex justify-between gap-2;
    }
    .operations:not(.wall) .inventory .readings > div {
        @apply flex-col items-start gap-1 border-0 py-0 text-xs;
    }
}
@media (min-width: 1800px) {
    .operations .panel-grid {
        @apply grid-cols-5;
    }
    .operations .monitors {
        @apply grid-cols-1;
    }
}
@media (min-width: 2160px) {
    .operations .panel-grid {
        grid-template-columns: repeat(6, minmax(0, 475px));
        justify-content: center;
    }
    .operations .infrastructure,
    .operations .moderation-jobs {
        grid-column: span 2;
    }
}

/* Keep the overview on one screen. Only panels with extra records scroll. */
.operations.wall {
    --surface-page: #070a0e;
    --panel: #19222e;
    --surface-card: #222f40;
    --surface-card-alt: #2d3e51;
    --border: #344659;
    --border-strong: #495f75;
    --text-secondary: #c4d2e1;
    --text-tertiary: #a9bcd0;
    --muted: #a9bcd0;
    --sky: #83c1fa;
    --purple: #bca6ff;
    --rose: #ff939a;
    height: 100dvh;
    min-height: 0;
}
.operations.wall .panel {
    border-color: var(--border-strong);
}
.operations.wall .shell {
    container: dashboard / size;
    height: 100%;
    padding: 16px;
    gap: 14px;
}
.operations.wall .toolbar {
    padding: 0;
}
.operations.wall .toolbar h1 {
    font-size: 26px;
}
.operations.wall .panel-grid {
    flex: 1;
    min-height: 0;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
    gap: 14px;
}
.operations.wall .panel-grid .hero-grid,
.operations.wall .activity,
.operations.wall .data-panels,
.operations.wall .data-summary {
    display: contents;
}
.operations.wall .monitors,
.operations.wall section.panel {
    grid-column: span 2;
    min-height: 0;
}
.operations.wall .monitors {
    grid-template-columns: 1fr;
    grid-template-rows: repeat(3, minmax(0, 1fr));
    gap: 14px;
}
.operations.wall .monitor {
    justify-content: center;
    padding: 10px 16px;
    min-height: 0;
}
.operations.wall section.service-map,
.operations.wall section.moderation-jobs {
    grid-column: span 4;
}
.operations.wall section.subscriptions,
.operations.wall section.infrastructure {
    grid-column: span 3;
}
.operations.wall section.panel:not(.service-map) {
    display: flex;
    flex-direction: column;
    padding: 18px;
    overflow: auto;
}
.operations.wall .panel-title {
    flex-shrink: 0;
}
.operations.wall h2,
.operations.wall .monitor .name {
    font-size: 19px;
}
.operations.wall .monitor .result {
    font-size: 16px;
}
.operations.wall .panel .hint,
.operations.wall .activity dt,
.operations.wall .alerts > div:last-child > div {
    font-size: 14px;
}
/* Keep the wired map even when zoom narrows it below the mobile breakpoint. */
.operations.wall .service-map {
    container-name: none;
}
.operations.wall .service {
    min-height: 84px;
    background: #0e151e;
    border-color: var(--border-strong);
}
.operations.wall .service:hover {
    border-color: var(--status);
}
.operations.wall .service .subtitle {
    font-size: 12px;
}
.operations.wall .diagram {
    min-height: 0;
    margin-block: 10px 16px;
}
.operations.wall .activity dd {
    font-size: 30px;
}
.operations.wall .queue-row {
    flex: 1;
    max-height: 96px;
    padding: 0;
    min-height: 42px;
}
.operations.wall .queue-row + .queue-row {
    border-top: 1px solid var(--border);
}
.operations.wall .queue-row span {
    font-size: 15px;
}
.operations.wall .endpoints {
    min-height: min-content;
    flex: 1;
    justify-content: space-evenly;
}
.operations.wall .endpoints > div {
    grid-template-columns: 1fr auto;
    gap: 9px;
    font-size: 16px;
}
.operations.wall .endpoints .bar {
    grid-column: 1 / -1;
    grid-row: 2;
    height: 8px;
}
.operations.wall .endpoints .bar + span {
    font-size: 15px;
}
.operations.wall .alerts {
    flex: 1;
}
.operations.wall .inventory .readings {
    display: grid;
    flex: 1;
    grid-auto-rows: 1fr;
    gap: 0;
}
.operations.wall .inventory .readings > div {
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 6px;
    padding: 0;
    font-size: 15px;
}
.operations.wall .inventory dd {
    @apply font-display text-2xl font-semibold;
}
.operations.wall .host-metrics {
    flex: 1;
    margin-block: 12px;
}
.operations.wall .host-metrics > dl {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
}
.operations.wall .host-metrics dd {
    font-size: 16px;
}
.operations.wall .infrastructure .app-host {
    margin: 0;
}
.operations.wall .jobs {
    display: grid;
    flex: 1;
    grid-auto-rows: minmax(min-content, 1fr);
}
.operations.wall .job {
    align-items: center;
    overflow-wrap: anywhere;
    padding-block: 4px;
    font-size: 14px;
}
@container dashboard (width < 1800px) {
    .operations.wall .panel-grid,
    .operations.wall .monitors {
        gap: 10px;
    }
    .operations.wall section.panel:not(.service-map),
    .operations.wall .monitor {
        padding: 12px;
    }
    .operations.wall .monitor .panel-title {
        gap: 5px;
    }
    .operations.wall .monitor .name {
        white-space: nowrap;
        font-size: 16px;
    }
    .operations.wall .monitor {
        gap: 2px;
    }
    .operations.wall h2 {
        font-size: 17px;
    }
    .operations.wall .monitor .result {
        font-size: 14px;
    }
    .operations.wall .service {
        min-height: 62px;
        padding: 6px;
        gap: 4px;
    }
    .operations.wall .core {
        width: 76px;
    }
    .operations.wall .service .icon-box {
        display: none;
    }
    .operations.wall .traffic .plot {
        min-height: 80px;
        margin-bottom: 30px;
    }
    .operations.wall .request-count {
        margin-block: 4px 12px;
    }
    .operations.wall .job {
        font-size: 12px;
    }
}
@container dashboard (width < 1450px) {
    .operations.wall section.panel:not(.service-map) {
        padding: 8px;
    }
    .operations.wall .monitor {
        padding: 5px 8px;
    }
    .operations.wall .monitor .panel-title svg,
    .operations.wall .time-ticks span:not(:first-child, :last-child) {
        display: none;
    }
    .operations.wall .monitor .result {
        gap: 4px;
        font-size: 13px;
        margin: 0;
    }
    .operations.wall .monitor .hint {
        line-height: 1.2;
        font-size: 12px;
    }
    .operations.wall .traffic .plot {
        min-height: 40px;
    }
    .operations.wall .infrastructure .panel-title span {
        font-size: 12px;
    }
    .operations.wall .host-metrics > div > div {
        gap: 4px;
    }
    .operations.wall .host-metrics > dl {
        padding-top: 5px;
    }
    .operations.wall .host-metrics dt,
    .operations.wall .host-metrics dd {
        line-height: 1.15;
        margin-bottom: 0;
    }
    .operations.wall .infrastructure .app-host {
        gap: 2px 10px;
        line-height: 1.15;
    }
    .operations.wall .infrastructure .panel-title {
        row-gap: 2px;
    }
    .operations.wall .queue-row span {
        font-size: 13px;
    }
    .operations.wall .activity dl,
    .operations.wall .endpoints,
    .operations.wall .jobs {
        margin-top: 6px;
    }
    .operations.wall .endpoints {
        gap: 5px;
    }
    .operations.wall .endpoints > div {
        gap: 3px;
    }
    .operations.wall .host-metrics,
    .operations.wall .host-metrics > div,
    .operations.wall .host-metrics > dl {
        gap: 5px;
        margin-block: 3px;
    }
    .operations.wall .subscriptions dl,
    .operations.wall .subscriptions dl + div,
    .operations.wall .alerts,
    .operations.wall .traffic dl,
    .operations.wall .app-host {
        padding-top: 4px;
        margin-top: 4px;
    }
    .operations.wall .alerts > div:last-child {
        gap: 6px;
    }
    .operations.wall .job-label {
        display: none;
    }
    .operations.wall .job > span {
        grid-column: auto;
    }
    .operations.wall .job {
        display: grid;
        grid-template-columns: 1.35fr 1.2fr 1fr 0.8fr 1.1fr;
        padding-block: 2px;
    }
}
</style>
