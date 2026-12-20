<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { pulseFrames } from './display';

const props = defineProps({
    nodes: { type: Array, required: true },
    live: Boolean,
});

const paths = [
    'M0 50 H44 Q60 50 60 66 V110 Q60 126 76 126 H150',
    'M0 150 H150',
    'M0 250 H44 Q60 250 60 234 V190 Q60 174 76 174 H150',
];
const links = ref(null);
let resize, visibility, motion;
let visible = false;
let pulses = [];

function sync() {
    const moving = visible && props.live && motion.matches;
    pulses.forEach((pulse, i) => {
        const period = props.nodes[i].activity.period;
        if (!moving || !period) {
            pulse.animation?.cancel();
            pulse.animation = null;
        } else if (!pulse.animation) {
            pulse.animation = pulse.element.animate(pulse.frames, {
                duration: 1000,
                iterations: Infinity,
            });
            pulse.animation.playbackRate = 1 / period;
        } else if (period !== pulse.period) {
            pulse.animation.updatePlaybackRate(1 / period);
        }
        pulse.period = period;
    });
}

function clear() {
    for (const pulse of pulses) pulse.animation?.cancel();
    pulses = [];
}

function layout([entry]) {
    clear();
    const { width, height } = entry.contentRect;
    if (!width || !height) return;

    const wires = links.value.querySelectorAll('path');
    const markers = links.value.querySelectorAll('.flow');
    pulses = Array.from(markers, (element, i) => ({
        element,
        frames: pulseFrames(wires[i], width, height, i >= paths.length),
    }));
    sync();
}

onMounted(() => {
    motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    motion.addEventListener('change', sync);
    visibility = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
    });
    visibility.observe(links.value);
    resize = new ResizeObserver(layout);
    resize.observe(links.value);
});

watch([() => props.live, () => props.nodes], sync, { flush: 'post' });
onUnmounted(() => {
    visibility.disconnect();
    resize.disconnect();
    motion.removeEventListener('change', sync);
    clear();
});
</script>

<template>
    <div ref="links" aria-hidden="true" class="pointer-events-none">
        <svg class="size-full" preserveAspectRatio="none" viewBox="0 0 300 300">
            <path
                v-for="(node, i) in nodes"
                :key="node.id"
                :d="paths[i % paths.length]"
                :data-status="node.status"
                :transform="
                    i >= paths.length
                        ? 'translate(300 0) scale(-1 1)'
                        : undefined
                "
            />
        </svg>
        <i
            v-for="node in nodes"
            :key="node.id"
            :data-status="node.status"
            class="flow"
        ></i>
    </div>
</template>

<style scoped>
path {
    fill: none;
    stroke: var(--status);
    vector-effect: non-scaling-stroke;
    opacity: 0.42;
    stroke-width: 1.4;
}
path[data-status='Unknown'] {
    stroke-dasharray: 4 5;
}
.flow {
    position: absolute;
    left: -7px;
    top: -1.5px;
    width: 14px;
    height: 3px;
    border-radius: 3px;
    background: var(--status);
    box-shadow: 0 0 8px var(--status);
    opacity: 0;
}
</style>
