<script setup>
import {
    ArrowPathIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    DevicePhoneMobileIcon,
    MagnifyingGlassIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline';
import {
    computed,
    inject,
    nextTick,
    onUnmounted,
    ref,
    shallowRef,
    watch,
} from 'vue';
import { number, time } from './format';

const props = defineProps({ updatedAt: { type: Number, default: null } });
const emit = defineEmits(['expired']);
const route = inject('route');
const dialog = ref(null);
const showing = ref(false);
const report = shallowRef(null);
const busy = ref(false);
const error = ref('');
const date = ref('');
const app = ref('');
const search = ref('');
const user = ref('');
const service = ref('');
const page = ref(1);
const today = ref(new Date().toISOString().slice(0, 10));
const earliest = ref('');
const apps = { driversagainstflock: 'DAF', navigator: 'Navigator' };
const selected = computed(() =>
    report.value?.services.find((item) => item.key === service.value),
);
let controller;

async function load(keepResults = false) {
    controller?.abort();
    const current = new AbortController();
    controller = current;
    busy.value = true;
    if (!keepResults) report.value = null;
    error.value = '';
    try {
        const url = route('operations.mobile-usage', {
            date: date.value || undefined,
            app: app.value || undefined,
            service: service.value || undefined,
            user_id: user.value || undefined,
            page: page.value,
        });
        const response = await fetch(url, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal: current.signal,
        });
        if (current.signal.aborted) return;
        if ([401, 403].includes(response.status) || response.redirected) {
            emit('expired');
            return;
        }
        if (response.status === 422) {
            error.value =
                'Choose a day in the last 90 days and a valid mobile user ID.';
            return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (current.signal.aborted) return;
        today.value = data.today;
        earliest.value = data.earliest;
        page.value = data.page;
        report.value = data;
    } catch {
        if (!current.signal.aborted)
            error.value = 'Could not load daily usage.';
    } finally {
        if (!current.signal.aborted) busy.value = false;
    }
}

async function open() {
    showing.value = true;
    load();
    await nextTick();
    dialog.value?.showModal();
}
function close() {
    showing.value = false;
    controller?.abort();
    report.value = null;
    error.value = '';
    date.value = app.value = service.value = user.value = search.value = '';
    page.value = 1;
}
function filter(key = '') {
    service.value = key;
    page.value = 1;
    load();
}
function findUser(id) {
    user.value = search.value = String(id).trim();
    filter();
}
function selectDate(day) {
    date.value = day === today.value ? '' : day;
    filter(service.value);
}
function movePage(delta) {
    page.value += delta;
    load();
}
watch(
    () => props.updatedAt,
    (at) => {
        if (at && dialog.value?.open && !busy.value && !date.value) load(true);
    },
);
onUnmounted(() => controller?.abort());
</script>

<template>
    <div>
        <button
            type="button"
            aria-haspopup="dialog"
            class="control gap-2 px-3 text-[13px] font-semibold"
            @click="open"
        >
            <DevicePhoneMobileIcon class="size-4" /> Mobile usage
        </button>
        <dialog
            v-if="showing"
            ref="dialog"
            aria-labelledby="usage-title"
            class="panel max-h-[90dvh] w-[min(94vw,920px)] overflow-y-auto p-4 text-daf-text-primary backdrop:bg-black/70 sm:p-6"
            @close="close"
        >
            <div class="flex items-center justify-between gap-2">
                <div>
                    <h2 id="usage-title">Daily mobile usage</h2>
                    <p class="mt-1 text-xs text-daf-text-secondary">
                        Authenticated requests by installation · UTC days
                    </p>
                </div>
                <div class="flex items-center gap-2">
                    <time
                        v-if="report"
                        class="mr-1 hidden font-mono text-xs text-daf-text-secondary sm:inline"
                        >Updated {{ time(report.at) }}</time
                    >
                    <button
                        class="control"
                        type="button"
                        aria-label="Refresh mobile usage"
                        :disabled="busy"
                        @click="load(true)"
                    >
                        <ArrowPathIcon
                            class="size-4"
                            :class="{ 'motion-safe:animate-spin': busy }"
                        />
                    </button>
                    <button
                        class="control"
                        type="button"
                        aria-label="Close mobile usage"
                        @click="dialog.close()"
                    >
                        <XMarkIcon class="size-5" />
                    </button>
                </div>
            </div>
            <div class="mt-5 flex flex-wrap items-center gap-2">
                <input
                    aria-label="Usage date in UTC"
                    type="date"
                    :min="earliest"
                    :max="today"
                    :value="date || today"
                    class="control min-w-0 max-w-full px-2 text-sm [color-scheme:dark]"
                    @change="selectDate($event.target.value)"
                />
                <button
                    v-if="date"
                    type="button"
                    class="control px-3 text-sm"
                    @click="selectDate('')"
                >
                    Today
                </button>
                <select
                    v-model="app"
                    class="control py-0 pl-3 pr-8 text-sm"
                    aria-label="Mobile app"
                    @change="filter(service)"
                >
                    <option value="">Both apps</option>
                    <option
                        v-for="(label, key) in apps"
                        :key="key"
                        :value="key"
                    >
                        {{ label }}
                    </option>
                </select>
                <form
                    class="flex items-center gap-2 max-sm:w-full sm:ml-auto"
                    @submit.prevent="findUser(search)"
                >
                    <input
                        v-model="search"
                        aria-label="Mobile user ID"
                        class="control w-36 px-3 text-sm max-sm:flex-1"
                        placeholder="Mobile user ID"
                        inputmode="numeric"
                        pattern="[1-9][0-9]*"
                        maxlength="19"
                    />
                    <button
                        type="submit"
                        aria-label="Find mobile user"
                        class="control"
                    >
                        <MagnifyingGlassIcon class="size-4" />
                    </button>
                    <button
                        v-if="user"
                        type="button"
                        class="control px-3 text-sm"
                        @click="findUser('')"
                    >
                        All users
                    </button>
                </form>
            </div>
            <p v-if="error" role="alert" class="amber mt-4 text-sm">
                {{ error }}
            </p>
            <div v-if="report" :aria-busy="busy">
                <div v-if="service || user" class="mt-4 flex flex-wrap gap-2">
                    <button
                        v-if="user"
                        class="tag flex items-center gap-2"
                        @click="findUser('')"
                    >
                        User #{{ user }} <XMarkIcon class="size-3.5" />
                    </button>
                    <button
                        v-if="service"
                        class="tag flex items-center gap-2"
                        @click="filter()"
                    >
                        {{ selected?.label || service }}
                        <XMarkIcon class="size-3.5" />
                    </button>
                </div>
                <dl
                    class="my-4 grid grid-cols-3 gap-2 border-y border-daf-border py-3"
                >
                    <div
                        v-for="(label, key) in {
                            requests: 'Requests',
                            users: 'Active users',
                            errors: '4xx / 5xx',
                        }"
                        :key="key"
                    >
                        <dt class="text-xs text-daf-text-secondary">
                            {{ label }}
                        </dt>
                        <dd
                            class="mt-1 font-display text-xl font-semibold sm:text-2xl"
                            :class="{
                                mint: key === 'requests',
                                rose: key === 'errors' && report.totals.errors,
                            }"
                        >
                            {{ number(report.totals[key]) }}
                        </dd>
                    </div>
                </dl>
                <div
                    v-if="report.services.length"
                    class="grid items-start gap-6 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
                >
                    <section aria-labelledby="usage-services">
                        <div
                            class="mb-2 flex items-center justify-between gap-2"
                        >
                            <h3
                                id="usage-services"
                                class="text-sm font-semibold"
                            >
                                Requests by service
                            </h3>
                            <span class="text-xs text-daf-text-secondary"
                                >Select to filter</span
                            >
                        </div>
                        <button
                            v-for="item in report.services"
                            :key="item.key"
                            type="button"
                            class="flex w-full flex-col gap-1 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-white/5 aria-pressed:bg-emerald-400/10 aria-pressed:text-[var(--mint)] md:py-1"
                            :aria-pressed="service === item.key"
                            @click="
                                filter(service === item.key ? '' : item.key)
                            "
                        >
                            <span class="flex w-full justify-between gap-2"
                                ><span>{{ item.label }}</span
                                ><span class="font-mono">{{
                                    number(item.requests)
                                }}</span></span
                            >
                            <span
                                class="h-1 w-full overflow-hidden rounded-full bg-white/5"
                            >
                                <span
                                    class="block h-full min-w-px rounded-full bg-[var(--mint)]"
                                    :style="{
                                        width:
                                            (100 * item.requests) /
                                                report.services[0].requests +
                                            '%',
                                    }"
                                ></span>
                            </span>
                        </button>
                    </section>
                    <section aria-labelledby="usage-users">
                        <div
                            class="mb-2 flex items-center justify-between gap-2"
                        >
                            <h3 id="usage-users" class="text-sm font-semibold">
                                Mobile users
                            </h3>
                            <span class="text-xs text-daf-text-secondary"
                                >Select an ID for details</span
                            >
                        </div>
                        <p v-if="!report.users.length" class="empty">
                            No requests for this service.
                        </p>
                        <table v-else class="w-full text-left text-[13px]">
                            <thead class="text-xs text-daf-text-secondary">
                                <tr>
                                    <th scope="col" class="py-2 font-medium">
                                        ID
                                    </th>
                                    <th scope="col" class="font-medium">App</th>
                                    <th
                                        scope="col"
                                        class="text-right font-medium"
                                    >
                                        Requests
                                    </th>
                                    <th
                                        scope="col"
                                        class="text-right font-medium"
                                    >
                                        4xx / 5xx
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="row in report.users"
                                    :key="row.id"
                                    class="border-t border-daf-border"
                                >
                                    <td>
                                        <button
                                            class="sky py-2 pr-2 font-mono hover:underline"
                                            @click="findUser(row.id)"
                                        >
                                            #{{ row.id }}
                                        </button>
                                    </td>
                                    <td class="py-2">
                                        {{ apps[row.app] }}
                                        <span
                                            class="text-xs text-daf-text-secondary max-lg:block"
                                            >{{
                                                row.platform === 'ios'
                                                    ? 'iOS'
                                                    : 'Android'
                                            }}</span
                                        >
                                    </td>
                                    <td class="text-right font-mono">
                                        {{ number(row.requests) }}
                                    </td>
                                    <td
                                        class="text-right font-mono"
                                        :class="
                                            row.errors
                                                ? 'rose'
                                                : 'text-daf-text-secondary'
                                        "
                                    >
                                        {{ number(row.errors) }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <div
                            v-if="report.pages > 1"
                            class="mt-3 flex items-center justify-end gap-3 text-xs text-daf-text-secondary"
                        >
                            <button
                                type="button"
                                class="control"
                                :disabled="page <= 1 || busy"
                                aria-label="Previous users"
                                @click="movePage(-1)"
                            >
                                <ChevronLeftIcon class="size-4" />
                            </button>
                            Page {{ page }} of {{ report.pages }}
                            <button
                                type="button"
                                class="control"
                                :disabled="page >= report.pages || busy"
                                aria-label="Next users"
                                @click="movePage(1)"
                            >
                                <ChevronRightIcon class="size-4" />
                            </button>
                        </div>
                    </section>
                </div>
                <p v-else class="empty">
                    No authenticated mobile requests match these filters.
                </p>
            </div>
            <p
                v-else-if="busy"
                class="empty motion-safe:animate-pulse"
                role="status"
            >
                Loading daily usage…
            </p>
        </dialog>
    </div>
</template>
