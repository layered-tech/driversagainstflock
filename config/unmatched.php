<?php

return [
    'directory' => storage_path('logs'),
    'sample_rate' => (float) env('NIGHTWATCH_UNMATCHED_SAMPLE_RATE', 0.01),
    'spike_threshold' => (int) env('UNMATCHED_SPIKE_THRESHOLD', 100),
];
