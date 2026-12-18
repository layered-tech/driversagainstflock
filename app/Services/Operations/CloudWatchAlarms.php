<?php

namespace App\Services\Operations;

use Illuminate\Support\Facades\Cache;

class CloudWatchAlarms
{
    private const PREFIX = 'daf-infrastructure-';

    public function __construct(private OperationsAws $aws) {}

    /** @return array{current: array<string, mixed>, history: array<string, mixed>, at: int} */
    public function read(Timeframe $timeframe = Timeframe::OneHour): array
    {
        return Cache::remember("operations:alarms:v2:{$timeframe->value}", 30, fn (): array => [
            'current' => $this->aws->capture($this->current(...)),
            'history' => $this->aws->capture(fn () => $this->history($timeframe)),
            'at' => now()->timestamp,
        ]);
    }

    /** @return array{total: int, active: list<array{name: string, at: int}>, insufficient: list<array{name: string, at: int}>} */
    private function current(): array
    {
        $client = $this->aws->cloudWatch();
        $params = ['AlarmNamePrefix' => self::PREFIX, 'MaxRecords' => 100];
        $current = ['total' => 0, 'active' => [], 'insufficient' => []];
        do {
            $page = $client->describeAlarms($params);
            foreach ($page['MetricAlarms'] ?? [] as $alarm) {
                if (! str_starts_with($alarm['AlarmName'], self::PREFIX)) {
                    continue;
                }
                $current['total']++;
                if ($alarm['StateValue'] === 'OK') {
                    continue;
                }
                $key = $alarm['StateValue'] === 'ALARM' ? 'active' : 'insufficient';
                $current[$key][] = [
                    'name' => substr($alarm['AlarmName'], strlen(self::PREFIX)),
                    'at' => ($alarm['StateTransitionedTimestamp'] ?? $alarm['StateUpdatedTimestamp'])->getTimestamp(),
                ];
            }
            $params['NextToken'] = $page['NextToken'];
        } while ($params['NextToken']);

        return $current;
    }

    /** @return array{items: list<array{name: string, at: int, from: string, to: string}>, truncated: bool} */
    private function history(Timeframe $timeframe): array
    {
        $client = $this->aws->cloudWatch();
        $params = [
            'HistoryItemType' => 'StateUpdate',
            'StartDate' => now()->subMinutes($timeframe->value),
            'ScanBy' => 'TimestampDescending',
            'MaxRecords' => 100,
        ];
        $items = [];
        // The history API has no prefix filter. Bound account-wide reads and expose incomplete coverage.
        for ($i = 0; $i < 3; $i++) {
            $page = $client->describeAlarmHistory($params);
            foreach ($page['AlarmHistoryItems'] ?? [] as $event) {
                if (! str_starts_with($event['AlarmName'], self::PREFIX)) {
                    continue;
                }
                $change = json_decode($event['HistoryData'], true);
                $from = $change['oldState']['stateValue'] ?? null;
                $to = $change['newState']['stateValue'] ?? null;
                if (! $from || ! $to || $from === $to) {
                    continue;
                }
                if (count($items) >= 25) {
                    return ['items' => $items, 'truncated' => true];
                }
                $items[] = [
                    'name' => substr($event['AlarmName'], strlen(self::PREFIX)),
                    'at' => $event['Timestamp']->getTimestamp(),
                    'from' => $from, 'to' => $to,
                ];
            }
            if (! $page['NextToken']) {
                return ['items' => $items, 'truncated' => false];
            }
            $params['NextToken'] = $page['NextToken'];
        }

        return ['items' => $items, 'truncated' => true];
    }
}
