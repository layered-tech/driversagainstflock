<script setup>
import { CircleStackIcon } from '@heroicons/vue/24/outline';
import { age, number } from './format';
import Infrastructure from './Infrastructure.vue';

defineProps({ snapshot: { type: Object, required: true } });
</script>

<template>
    <div class="data-panels grid gap-5">
        <Infrastructure :snapshot="snapshot" />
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
    </div>
</template>
