<script setup>
import {
    ArrowRightOnRectangleIcon,
    ArrowUpRightIcon,
    ShieldCheckIcon,
    Squares2X2Icon,
} from '@heroicons/vue/24/outline';
import { Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import logo from '../../../assets/daf-logo-mark.png';

defineProps({
    moderation: Boolean,
    navigation: Boolean,
});

const page = usePage();
const user = computed(() => page.props.auth?.user);
const initials = computed(() =>
    (user.value?.name || '')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase(),
);
const links = computed(() =>
    Object.entries(page.props.tools ?? {}).filter(([, url]) => url),
);
</script>

<template>
    <header
        class="internal-header h-[var(--internal-header-height)] border-b border-daf-border bg-daf-surface-page text-daf-text-primary"
        data-theme="dark"
    >
        <div
            :class="
                moderation
                    ? 'mx-auto max-w-[1560px] lg:px-9 xl:px-12'
                    : '2xl:px-12'
            "
            class="flex h-full w-full items-center gap-2 whitespace-nowrap px-4 sm:gap-4 sm:px-6"
        >
            <Link
                :href="route('home')"
                aria-label="Drivers Against Flock"
                class="flex items-center gap-2 sm:gap-3"
            >
                <img :src="logo" alt="" class="size-9 rounded-dafSm" />
                <span
                    class="font-display text-[17px] font-semibold tracking-tight"
                >
                    <span class="max-[379px]:hidden sm:hidden">DAF</span>
                    <span class="hidden sm:inline">Drivers Against Flock</span>
                </span>
            </Link>
            <div class="hidden h-5 w-px bg-daf-border-strong md:block"></div>
            <div
                class="flex items-center gap-2 text-sm font-semibold text-[var(--mint)]"
            >
                <ShieldCheckIcon v-if="moderation" class="size-[17px]" />
                <Squares2X2Icon v-else class="size-[17px]" />
                {{ moderation ? 'Moderation' : 'Operations' }}
            </div>
            <nav
                v-if="navigation && user"
                aria-label="Internal tools"
                class="ml-auto flex items-center gap-2 text-sm font-semibold text-daf-text-secondary sm:gap-4 lg:gap-7"
            >
                <a
                    v-for="[label, url] in links"
                    :key="label"
                    :href="url"
                    class="hidden items-center gap-1.5 hover:text-white md:flex"
                    rel="noopener"
                    target="_blank"
                    >{{ label }} <ArrowUpRightIcon class="size-3.5"
                /></a>
                <Link
                    :href="
                        route(
                            moderation
                                ? 'operations.index'
                                : 'moderation.index',
                        )
                    "
                    class="flex items-center gap-1.5 hover:text-white"
                >
                    {{ moderation ? 'Operations' : 'Moderation' }}
                    <ArrowUpRightIcon class="size-3.5" />
                </Link>
                <Link
                    :href="route('profile.edit')"
                    :title="user.name"
                    aria-label="Your profile"
                    class="hidden size-8 items-center justify-center rounded-full border border-emerald-400/20 bg-emerald-400/10 text-xs text-[var(--mint)] sm:flex"
                    >{{ initials }}</Link
                >
                <Link
                    v-if="moderation"
                    :href="route('logout')"
                    aria-label="Sign out"
                    as="button"
                    class="flex size-9 items-center justify-center rounded-dafSm hover:bg-white/10 hover:text-white"
                    method="post"
                    title="Sign out"
                >
                    <ArrowRightOnRectangleIcon class="size-5" />
                </Link>
            </nav>
        </div>
    </header>
</template>

<style scoped>
.internal-header {
    --mint: #53e5a5;
    --border: #28313c;
    --text-secondary: #acb9c8;
}
</style>
