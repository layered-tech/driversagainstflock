<?php

namespace App\Services\Operations;

use Illuminate\Support\Facades\Cache;

class SharedHostMetrics
{
    private const METRICS = [
        'cpu' => ['AWS/EC2', 'CPUUtilization'],
        'memory' => ['DAF/Routing', 'ServingMemoryUsedPercent'],
        'data' => ['DAF/OSM', 'DataVolumeUsedPercent'],
        'graph' => ['DAF/Routing', 'ServingGraphVolumeUsedPercent'],
        'source' => ['DAF/OSM', 'SharedFeedSourceLagSeconds'],
        'current' => ['DAF/OSM', 'CurrentConsumerLagSeconds'],
        'history' => ['DAF/OSM', 'HistoryConsumerLagSeconds'],
        'changesets' => ['DAF/OSM', 'ChangesetConsumerLagSeconds'],
        'backup' => ['DAF/OSM', 'BackupAgeSeconds'],
    ];

    public function __construct(private OperationsAws $aws) {}

    /** @return array<string, array{value: float, at: int}> */
    public function read(): array
    {
        return Cache::remember('operations:host:v1', 60, function (): array {
            $queries = [];
            foreach (self::METRICS as $id => [$namespace, $name]) {
                $queries[] = [
                    'Id' => $id,
                    'MetricStat' => [
                        'Metric' => [
                            'Namespace' => $namespace,
                            'MetricName' => $name,
                            'Dimensions' => [['Name' => 'InstanceId', 'Value' => config('services.cloudwatch.shared_host')]],
                        ],
                        'Period' => 60,
                        'Stat' => 'Average',
                    ],
                ];
            }

            $result = $this->aws->cloudWatch()->getMetricData([
                'StartTime' => now()->subMinutes(10),
                'EndTime' => now(),
                'MetricDataQueries' => $queries,
                'ScanBy' => 'TimestampDescending',
            ]);
            $metrics = [];
            foreach ($result['MetricDataResults'] as $series) {
                if ($series['StatusCode'] === 'Complete' && isset($series['Values'][0], $series['Timestamps'][0])) {
                    $metrics[$series['Id']] = [
                        'value' => round($series['Values'][0], 1),
                        'at' => $series['Timestamps'][0]->getTimestamp(),
                    ];
                }
            }

            return $metrics;
        });
    }
}
