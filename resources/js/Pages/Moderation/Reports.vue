<script setup>
import ModerationListing from '@/Components/Moderation/ModerationListing.vue';
import NodeLink from '@/Components/Moderation/NodeLink.vue';
import { locationLabel } from '@/moderation';
import { platformLabel, stateLabel } from '@/moderationFlags';
import {
    moderationListingProps,
    useModerationListing,
} from '@/useModerationListing';

const props = defineProps(moderationListingProps);
const listing = useModerationListing(props, 'reports');
const { absoluteTime, apply, debounce, state } = listing;
const columns = [
    [null, 'Node'],
    [null, 'Report'],
    [null, 'Platform'],
    [null, 'Received'],
    [null, 'Reported'],
    [null, 'Area flag'],
];
</script>

<template>
    <ModerationListing :columns="columns" :listing="listing">
        <template #filters>
            <input
                v-model="state.osm_id"
                aria-label="OSM node ID"
                class="mod-input !w-[170px] font-mono"
                inputmode="numeric"
                pattern="[1-9][0-9]*"
                placeholder="OSM node ID"
                @input="debounce"
            />
            <select
                :value="state.platform || ''"
                aria-label="Platform"
                class="mod-input !w-auto !pr-9"
                @change="apply({ platform: $event.target.value })"
            >
                <option value="">All platforms</option>
                <option value="android_auto">Android Auto</option>
                <option value="carplay">CarPlay</option>
            </select>
            <select
                :value="state.report_window || ''"
                aria-label="Report received window"
                class="mod-input !w-auto !pr-9"
                @change="apply({ report_window: $event.target.value })"
            >
                <option value="">Received anytime</option>
                <option value="24h">Last 24 h</option>
                <option value="7d">Last 7 d</option>
                <option value="30d">Last 30 d</option>
            </select>
        </template>
        <template #row="{ row }">
            <td class="whitespace-nowrap font-mono">
                <NodeLink
                    :filters="filters"
                    :node-id="row.osm_node_id"
                    class="mod-link !text-[13px]"
                    from="reports"
                />
                <div class="text-xs text-daf-text-tertiary">
                    {{
                        locationLabel({
                            latitude: row.server_latitude,
                            longitude: row.server_longitude,
                        })
                    }}
                </div>
            </td>
            <td class="font-mono text-xs text-daf-text-secondary">
                #{{ row.id }}
            </td>
            <td class="whitespace-nowrap">{{ platformLabel(row.platform) }}</td>
            <td
                v-for="field in ['received_at', 'occurred_at']"
                :key="field"
                class="min-w-[132px] text-xs text-daf-text-secondary"
            >
                <time :datetime="row[field]">{{
                    absoluteTime(row[field])
                }}</time>
            </td>
            <td class="whitespace-nowrap">
                <span v-if="row.flag" class="mod-chip">{{
                    stateLabel(row.flag)
                }}</span>
                <span v-else class="text-xs text-daf-text-tertiary"
                    >No flag</span
                >
            </td>
        </template>
    </ModerationListing>
</template>
