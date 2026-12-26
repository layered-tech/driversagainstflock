<template>
    <section
        id="drive"
        aria-labelledby="drive-title"
        class="overflow-hidden border-y border-daf-border bg-daf-surface-card text-daf-text-primary"
        data-theme="dark"
    >
        <div
            class="mx-auto grid max-w-[var(--width-wide)] items-center gap-4 px-6 py-10 sm:gap-6 sm:py-12 lg:grid-cols-[1.58fr_1fr] lg:gap-[clamp(48px,6vw,96px)] lg:pb-16 lg:pt-[52px]"
        >
            <div class="max-w-[560px] lg:col-start-2 lg:max-w-[435px]">
                <div
                    class="mb-4 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-brand"
                >
                    Roadside tracking
                </div>
                <h2
                    id="drive-title"
                    class="font-display text-[clamp(32px,9vw,42px)] font-bold leading-[1.06] tracking-[var(--ls-display)] lg:text-[clamp(42px,4vw,56px)]"
                >
                    One drive. <br class="sm:hidden lg:block" />Three cameras.
                </h2>
                <p class="mt-5 text-daf-body-lg text-daf-text-secondary">
                    Each camera photographs the same license plate and records
                    the time and location. At the police station, the list of
                    sightings suggests a route.
                </p>
                <a
                    class="mt-3 inline-flex items-center gap-2 py-3 text-daf-body font-semibold text-daf-text-brand underline-offset-4 hover:underline"
                    href="#johndoe"
                >
                    Follow John Doe’s week
                    <ArrowDownIcon aria-hidden="true" class="size-[18px]" />
                </a>
            </div>
            <div class="group relative min-w-0 lg:col-start-1 lg:row-start-1">
                <video
                    ref="video"
                    :poster="poster"
                    aria-label="A red car passes three roadside cameras. Each camera sends a photo of the car’s plate to a rural police station, where a new sighting appears on a checklist."
                    class="block aspect-[64/45] w-full drop-shadow-[0_12px_16px_rgba(0,0,0,0.22)]"
                    loop
                    muted
                    playsinline
                    preload="none"
                    @pause="paused = true"
                    @play="paused = false"
                >
                    <source :src="hevc" type='video/mp4; codecs="hvc1"' />
                    <source :src="webm" type='video/webm; codecs="vp9"' />
                </video>
                <div
                    :class="{ '[@media(hover:hover)]:opacity-0': !paused }"
                    class="absolute bottom-0 left-0 flex gap-2 transition-opacity focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none"
                >
                    <button
                        :aria-label="paused ? 'Play drive' : 'Pause drive'"
                        class="grid size-11 place-items-center rounded-full border border-daf-border-strong bg-daf-surface-alt hover:bg-daf-surface-raised"
                        type="button"
                        @click="togglePlayback"
                    >
                        <component
                            :is="paused ? PlayIcon : PauseIcon"
                            aria-hidden="true"
                            class="size-5"
                        />
                    </button>
                    <button
                        aria-label="Replay drive"
                        class="grid size-11 place-items-center rounded-full border border-daf-border-strong bg-daf-surface-alt hover:bg-daf-surface-raised"
                        type="button"
                        @click="replay"
                    >
                        <ArrowPathIcon aria-hidden="true" class="size-5" />
                    </button>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
import {
    ArrowDownIcon,
    ArrowPathIcon,
    PauseIcon,
    PlayIcon,
} from '@heroicons/vue/24/solid';
import { onBeforeUnmount, onMounted, ref } from 'vue';
import hevc from '../../../../assets/kettle-moraine.mp4';
import webm from '../../../../assets/kettle-moraine.webm';
import poster from '../../../../assets/kettle-moraine.webp';

const video = ref(null);
const paused = ref(true);
let observer;
let motion;
let manualPause = false;

function play() {
    video.value.play().catch(() => {
        paused.value = true;
    });
}

function togglePlayback() {
    manualPause = !video.value.paused;
    if (manualPause) {
        video.value?.pause();
    } else {
        play();
    }
}

function replay() {
    video.value.currentTime = 0;
    manualPause = false;
    play();
}

function onMotionChange() {
    if (motion.matches) {
        manualPause = true;
        video.value?.pause();
    }
}

onMounted(() => {
    motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    manualPause = motion.matches;
    motion.addEventListener('change', onMotionChange);
    observer = new IntersectionObserver(
        ([entry]) => {
            if (!entry.isIntersecting) {
                video.value?.pause();
            } else if (!manualPause && entry.intersectionRatio >= 0.35) {
                play();
            }
        },
        { rootMargin: '-65px 0px 0px', threshold: [0, 0.35] },
    );
    observer.observe(video.value);
});

onBeforeUnmount(() => {
    observer?.disconnect();
    motion?.removeEventListener('change', onMotionChange);
});
</script>
