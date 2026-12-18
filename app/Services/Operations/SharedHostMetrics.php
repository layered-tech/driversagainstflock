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

    /** @return array<string, array{value: float, at: int, series?: list<?float>}> */
    public function read(Timeframe $timeframe = Timeframe::OneHour): array
    {
        return Cache::remember("operations:host:v2:{$timeframe->value}", 60, function () use ($timeframe): array {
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

            $end = now();
            $step = $timeframe->bucketMinutes() * 60;
            $start = $end->copy()->setTimestamp((intdiv($end->timestamp, $step) - $timeframe->buckets() + 1) * $step);
            $result = $this->aws->cloudWatch()->getMetricData([
                'StartTime' => $start,
                'EndTime' => $end,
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
                    if (in_array($series['Id'], ['cpu', 'memory'], true)) {
                        $buckets = array_fill(0, $timeframe->buckets(), []);
                        foreach ($series['Timestamps'] as $index => $stamp) {
                            $bucket = intdiv($stamp->getTimestamp() - $start->timestamp, $step);
                            $buckets[$bucket][] = $series['Values'][$index];
                        }
                        $metrics[$series['Id']]['series'] = array_map(
                            fn (array $samples) => $samples ? round(array_sum($samples) / count($samples), 1) : null,
                            $buckets
                        );
                    }
                }
            }

            return $metrics;
        });
    }
}
