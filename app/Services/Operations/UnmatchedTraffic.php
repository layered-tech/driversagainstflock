<?php

namespace App\Services\Operations;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class UnmatchedTraffic
{
    /** @return array<string, mixed> */
    public function read(Timeframe $timeframe): array
    {
        return Cache::remember("operations:unmatched:{$timeframe->value}", 10, function () use ($timeframe): array {
            $now = now('UTC')->startOfSecond();
            $start = $now->copy()->subMinutes($timeframe->value);
            $import = Cache::get('operations:unmatched:import');
            $buckets = array_fill(0, $timeframe->buckets(), 0);
            $requests = DB::table('unmatched_requests')
                ->where('occurred_at', '>', $start)
                ->where('occurred_at', '<=', $now);

            $counts = (clone $requests)
                ->selectRaw('floor(extract(epoch from (?::timestamp - occurred_at)) / ?) as bucket,
                    count(*) as attempts, count(*) filter (where probe) as probes',
                    [$now, $timeframe->bucketMinutes() * 60])
                ->groupBy('bucket')->get();
            foreach ($counts as $row) {
                $buckets[count($buckets) - 1 - (int) $row->bucket] = (int) $row->attempts;
            }

            $top = [];
            foreach (['paths' => 'path', 'sources' => 'source', 'agents' => 'agent'] as $key => $column) {
                $top[$key] = (clone $requests)->select($column.' as label')->selectRaw('count(*) as attempts')
                    ->groupBy($column)->orderByDesc('attempts')->orderBy($column)->limit(5)->get()
                    ->map(fn (object $row): array => ['label' => $row->label, 'count' => (int) $row->attempts])->all();
            }

            $recent = DB::table('unmatched_requests')
                ->where('occurred_at', '>', $now->copy()->subMinutes(65))->where('occurred_at', '<=', $now)
                ->selectRaw('count(*) as total, count(*) filter (where occurred_at > ?) as recent', [$now->copy()->subMinutes(5)])->first();

            return [
                ...$top,
                'total' => array_sum($buckets),
                'probes' => $counts->sum('probes'),
                'other' => array_sum($buckets) - $counts->sum('probes'),
                'buckets' => $buckets,
                'at' => $now->timestamp,
                'importedAt' => $import['at'] ?? null,
                'invalid' => $import['invalid'] ?? 0,
                'recent' => $recent->recent,
                'spike' => $recent->recent >= config('unmatched.spike_threshold')
                    && $recent->recent > 3 * ($recent->total - $recent->recent) / 12,
            ];
        });
    }
}
