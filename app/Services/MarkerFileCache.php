<?php

namespace App\Services;

use App\Repositories\MapRepository;
use Illuminate\Support\Facades\File;
use RuntimeException;

class MarkerFileCache
{
    public const PAYLOAD_VERSION = 'v4';

    private const DIRECTORY = 'app/markers';

    private const FILENAME = 'markers-'.self::PAYLOAD_VERSION.'.json';

    private const BUFFER_BYTES = 256 * 1024;

    public function __construct(
        private readonly MapRepository $markerRepository,
        private readonly ?string $path = null,
    ) {}

    public function getOrCreatePath(bool $geoJson = false): string
    {
        $path = $this->path($geoJson);
        if (File::exists($path)) {
            return $path;
        }

        return $this->withExclusiveLock(function () use ($path): string {
            if (! File::exists($path)) {
                $this->writeMarkerFile(overviewOnly: File::exists($this->path()));
            }

            return $path;
        });
    }

    public function refresh(): string
    {
        return $this->withExclusiveLock(fn () => $this->writeMarkerFile());
    }

    public function delete(): void
    {
        File::delete([$this->path(), $this->path(geoJson: true)]);
    }

    public function path(bool $geoJson = false): string
    {
        $path = $this->path ?? storage_path(self::DIRECTORY.DIRECTORY_SEPARATOR.self::FILENAME);

        return $geoJson ? $path.'.geojson' : $path;
    }

    private function withExclusiveLock(callable $callback): string
    {
        File::ensureDirectoryExists($this->directory());

        $lockPath = $this->path().'.lock';
        $handle = fopen($lockPath, 'c');

        if ($handle === false) {
            throw new RuntimeException("Unable to open marker file lock: {$lockPath}");
        }

        try {
            if (! flock($handle, LOCK_EX)) {
                throw new RuntimeException("Unable to lock marker file: {$lockPath}");
            }

            return $callback();
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    /** Read the v4 file in bounded batches when a deployment adds the overview. */
    private function cachedMarkerPoints(): iterable
    {
        $stream = fopen($this->path(), 'rb');
        if ($stream === false) {
            throw new RuntimeException('Unable to read the nationwide marker file.');
        }

        try {
            $header = '{"points":[';
            if (fread($stream, strlen($header)) !== $header) {
                throw new RuntimeException('Invalid marker file header.');
            }
            $buffer = '';
            while (! feof($stream)) {
                $chunk = fread($stream, self::BUFFER_BYTES);
                if ($chunk === false) {
                    throw new RuntimeException('Unable to read marker file contents.');
                }
                $buffer .= $chunk;
                // The v4 writer always puts location first. Keep the last, possibly incomplete point.
                $boundary = strrpos($buffer, ',{"location":[');
                if ($boundary !== false) {
                    yield from json_decode('['.substr($buffer, 0, $boundary).']', true, flags: JSON_THROW_ON_ERROR);
                    $buffer = substr($buffer, $boundary + 1);
                }
                if (strlen($buffer) > 8 * 1024 * 1024) {
                    throw new RuntimeException('Marker file record too large.');
                }
            }
            if (! str_ends_with($buffer, ']}')) {
                throw new RuntimeException('Incomplete marker file.');
            }
            yield from json_decode('['.substr($buffer, 0, -2).']', true, flags: JSON_THROW_ON_ERROR);
        } finally {
            fclose($stream);
        }
    }

    private function writeMarkerFile(bool $overviewOnly = false): string
    {
        File::ensureDirectoryExists($this->directory());

        $paths = ['overview' => $this->path(geoJson: true)];
        $buffers = ['overview' => '{"type":"FeatureCollection","features":['];
        if (! $overviewOnly) {
            $paths['website'] = $this->path();
            $buffers['website'] = '{"points":[';
        }
        $handles = [];
        try {
            foreach ($paths as $key => $path) {
                $handle = fopen($path.'.tmp', 'wb');
                if ($handle === false) {
                    throw new RuntimeException("Unable to open marker file for writing: {$path}");
                }
                $handles[$key] = $handle;
            }
            $points = $overviewOnly ? $this->cachedMarkerPoints() : $this->markerRepository->lazyMarkerFilePoints();
            $isFirstPoint = true;
            foreach ($points as $point) {
                $separator = $isFirstPoint ? '' : ',';
                if (! $overviewOnly) {
                    $buffers['website'] .= $separator.json_encode($point, JSON_THROW_ON_ERROR);
                }
                $buffers['overview'] .= $separator.json_encode([
                    'type' => 'Feature',
                    'geometry' => ['type' => 'Point', 'coordinates' => $point['location']],
                    'properties' => [
                        'markerId' => (string) $point['properties']['id'],
                        'osm_id' => $point['properties']['osm_id'],
                    ],
                ], JSON_THROW_ON_ERROR);
                $isFirstPoint = false;
                foreach ($handles as $key => $handle) {
                    if (strlen($buffers[$key]) >= self::BUFFER_BYTES) {
                        $this->write($handle, $buffers[$key]);
                        $buffers[$key] = '';
                    }
                }
            }

            foreach ($handles as $key => $handle) {
                $this->write($handle, $buffers[$key].']}');
                fclose($handle);
            }
            foreach ($paths as $path) {
                if (! rename($path.'.tmp', $path)) {
                    throw new RuntimeException("Unable to move marker file into place: {$path}");
                }
            }
        } finally {
            foreach ($handles as $handle) {
                if (is_resource($handle)) {
                    fclose($handle);
                }
            }
            foreach ($paths as $path) {
                File::delete($path.'.tmp');
            }
        }

        return $this->path();
    }

    private function directory(): string
    {
        return dirname($this->path());
    }

    private function write(mixed $handle, string $contents): void
    {
        if (fwrite($handle, $contents) !== strlen($contents)) {
            throw new RuntimeException('Unable to write marker file contents.');
        }
    }
}
