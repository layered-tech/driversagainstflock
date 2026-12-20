<?php

namespace App\Services\Operations;

use Aws\S3\S3Client;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use UnexpectedValueException;

class GraphBuild
{
    private const RELEASE = '/^([0-9]{8}T[0-9]{6}Z)-us-v[0-9]+$/D';

    public function __construct(private OperationsAws $aws) {}

    /** @return array{deployed: array<string, mixed>, build: array<string, mixed>, at: int} */
    public function read(): array
    {
        return Cache::remember('operations:graph:v2', 20, function (): array {
            $deployed = $this->aws->capture($this->deployed(...));

            return [
                'deployed' => $deployed,
                'build' => $this->aws->capture(fn () => $this->build($deployed['release'] ?? null)),
                'at' => now()->timestamp,
            ];
        });
    }

    /** @return array<string, mixed> */
    private function build(?string $deployed): array
    {
        $client = $this->aws->artifacts();
        $workflow = $this->json($client, 'operations/active-build.json');
        $release = $workflow['release_id'] ?? '';
        if (! preg_match(self::RELEASE, $release)) {
            throw new UnexpectedValueException;
        }
        $state = $workflow['status'] ?? $workflow['launcher_status'] ?? 'unknown';
        $progress = $this->aws->capture(fn () => $this->progress($client, $release));
        $building = in_array($state, ['starting', 'running', 'building'], true);
        $startedAt = isset($workflow['started_at']) ? Carbon::parse($workflow['started_at'])->timestamp : null;
        $lastReport = $progress['at'] ?? $startedAt;
        $stale = $building && $lastReport && $lastReport < now()->subMinutes(3)->timestamp;
        $estimate = null;

        // Progress advances at milestones. The last deployed build gives a better time reference than a linear extrapolation.
        if ($building && ! $stale && isset($progress['percent']) && $progress['percent'] > 0 && $progress['percent'] < 100 && $progress['phase'] !== 'failed') {
            $previous = $deployed && $deployed !== $release
                ? $this->aws->capture(fn () => $this->progress($client, $deployed))
                : [];
            $historical = ($previous['percent'] ?? null) === 100;
            $duration = $historical ? $previous['elapsed'] : round($progress['elapsed'] * 100 / $progress['percent']);
            $finish = $progress['at'] - $progress['elapsed'] + $duration;
            if ($finish > now()->timestamp) {
                $estimate = ['at' => (int) $finish, 'basis' => $historical ? 'previous' : 'progress'];
            }
        }

        return [
            'release' => $release,
            'state' => in_array($state, ['starting', 'running', 'building', 'built', 'build_failed', 'deployment_pending', 'deploying', 'deployed', 'deployment_failed'], true) ? $state : 'unknown',
            'startedAt' => $startedAt,
            'finishedAt' => isset($workflow['finished_at']) ? Carbon::parse($workflow['finished_at'])->timestamp : null,
            'progress' => $progress,
            'corridor' => in_array($state, ['built', 'deployment_pending', 'deploying', 'deployed', 'deployment_failed'], true)
                ? $this->aws->capture(fn () => $this->corridor($client, $release))
                : null,
            'stale' => $stale,
            'estimate' => $estimate,
        ];
    }

    /** @return array<string, mixed> */
    private function json(S3Client $client, string $key): array
    {
        $object = $client->getObject([
            'Bucket' => config('filesystems.disks.road-corridors.bucket'),
            'Key' => $key,
        ]);

        return json_decode((string) $object['Body'], true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return array{at: int, phase: string, percent: int, elapsed: int} */
    private function progress(S3Client $client, string $release): array
    {
        $data = $this->json($client, "operations/builds/{$release}/status.json");
        if (($data['release_id'] ?? null) !== $release
            || ! is_int($data['percent'] ?? null) || $data['percent'] < 0 || $data['percent'] > 100
            || ! is_int($data['updated_epoch'] ?? null) || ! is_int($data['elapsed_seconds'] ?? null)
            || $data['elapsed_seconds'] < 0 || ! preg_match('/^[a-z-]{1,32}$/D', $data['phase'] ?? '')) {
            throw new UnexpectedValueException;
        }

        return ['at' => $data['updated_epoch'], 'phase' => $data['phase'], 'percent' => $data['percent'], 'elapsed' => $data['elapsed_seconds']];
    }

    /** @return array{phase: string, at: int, tiles: array<string, mixed>|null} */
    private function corridor(S3Client $client, string $release): array
    {
        $prefix = "experimental/road-corridors/{$release}/us";
        $status = $this->json($client, "{$prefix}/build-status.json");
        $phase = $status['phase'] ?? '';
        if (($status['release'] ?? null) !== $release
            || ! preg_match('/^(failed-)?(exporting|reviewing-source-geometry|validating-publishing|published)$/D', $phase)
            || empty($status['updated_at'])) {
            throw new UnexpectedValueException;
        }

        return [
            'phase' => $phase,
            'at' => Carbon::parse($status['updated_at'])->timestamp,
            'tiles' => $phase === 'validating-publishing'
                ? $this->aws->capture(fn () => $this->tiles($client, "{$prefix}/diagnostics/build.log"))
                : null,
        ];
    }

    /** @return array{verified: int, total: int, at: int}|array{} */
    private function tiles(S3Client $client, string $key): array
    {
        $log = $client->getObject([
            'Bucket' => config('filesystems.disks.road-corridors.bucket'),
            'Key' => $key,
            'Range' => 'bytes=-16384',
        ]);
        if (! preg_match_all('/^PUBLISH_TILES verified=([0-9]{1,9}) total=([0-9]{1,9})$/m', (string) $log['Body'], $reports, PREG_SET_ORDER)) {
            return [];
        }

        [, $verified, $total] = array_map('intval', end($reports));
        if ($total === 0 || $verified > $total) {
            throw new UnexpectedValueException;
        }

        return ['verified' => $verified, 'total' => $total, 'at' => $log['LastModified']->getTimestamp()];
    }

    /** @return array{release: string, createdAt: int, deployedAt: int} */
    private function deployed(): array
    {
        $parameter = $this->aws->parameters()->getParameter([
            'Name' => '/daf-routing/graph-artifact-prefix',
        ])['Parameter'];
        $release = substr($parameter['Value'], strlen('releases/'));
        if (! str_starts_with($parameter['Value'], 'releases/') || ! preg_match(self::RELEASE, $release, $matches)) {
            throw new UnexpectedValueException;
        }

        return [
            'release' => $release,
            'createdAt' => Carbon::createFromFormat('Ymd\THis\Z', $matches[1], 'UTC')->timestamp,
            'deployedAt' => $parameter['LastModifiedDate']->getTimestamp(),
        ];
    }
}
