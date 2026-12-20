<script setup>
import { computed } from 'vue';
import { number } from './format';

const props = defineProps({
    values: { type: Array, default: null },
    limit: { type: Number, default: undefined },
    color: { type: String, required: true },
});

const peak = computed(() => {
    let highest = null;
    for (const value of props.values ?? []) {
        if (Number.isFinite(value) && (highest == null || value > highest))
            highest = value;
    }
    return highest;
});
</script>

<template>
    <!-- Each poll returns a new array, even when all the samples are unchanged. -->
    <div v-memo="[color, limit, ...(values ?? [])]" class="contents">
        <div
            v-if="peak != null"
            :class="color"
            aria-hidden="true"
            class="spark flex h-[var(--spark-height,3rem)] items-end gap-px border-b border-daf-border-strong"
        >
            <i
                v-for="(value, i) in values"
                :key="i"
                :class="{
                    'min-h-px bg-current': value != null,
                    amber: value > limit,
                }"
                :style="{ height: Math.min(100, value ?? 0) + '%' }"
                class="flex-1 rounded-t-sm"
            ></i>
        </div>
        <span v-else class="text-center text-sm text-daf-text-secondary"
            >No history</span
        >
        <div class="text-right text-sm text-daf-text-secondary">
            Peak avg
            <strong
                class="block font-mono text-base font-medium text-daf-text-primary"
                >{{ peak == null ? '—' : number(peak) + '%' }}</strong
            >
        </div>
    </div>
</template>
