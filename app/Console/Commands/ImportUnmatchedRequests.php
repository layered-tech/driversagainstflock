<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Laravel\Nightwatch\Facades\Nightwatch;
use SplFileObject;

#[Signature('operations:import-unmatched')]
#[Description('Import unmatched Laravel requests for Operations')]
class ImportUnmatchedRequests extends Command
{
    public function handle(): int
    {
        Nightwatch::dontSample();
        $directory = config('unmatched.directory');
        $cutoff = now('UTC')->subDays(30);
        $previous = Cache::get('operations:unmatched:sizes', []);
        $sizes = [];
        $invalid = 0;
        foreach (File::files($directory) as $file) {
            if (! preg_match('/^daf-app-(\d{4}-\d{2}-\d{2})\.jsonl$/D', $file->getFilename(), $matches) || $file->isLink()) {
                continue;
            }

            if ($matches[1] < $cutoff->toDateString()) {
                File::delete($file->getPathname());

                continue;
            }

            $name = $file->getFilename();
            $sizes[$name] = $file->getSize();
            if (($previous[$name] ?? null) !== $sizes[$name]) {
                $invalid += $this->import($file->openFile());
            }
        }

        DB::table('unmatched_requests')->where('occurred_at', '<', $cutoff)->delete();
        Cache::put('operations:unmatched:sizes', $sizes, now()->addDay());
        Cache::put('operations:unmatched:import', ['at' => now()->timestamp, 'invalid' => $invalid], now()->addDay());

        return self::SUCCESS;
    }

    private function import(SplFileObject $file): int
    {
        $name = $file->getFilename();
        $offset = (int) DB::table('unmatched_requests')->where('log_file', $name)->max('log_offset');
        $size = $file->getSize();
        $file->fseek($offset);
        $rows = [];
        $invalid = 0;
        while ($file->ftell() < $size && ! $file->eof()) {
            $line = $file->fgets();
            if (! str_ends_with($line, "\n")) {
                break;
            }
            $data = json_decode($line, true);
            if (! is_array($data) || ! is_numeric($data['at'] ?? null) || ($data['status'] ?? null) !== 404
                || ! is_string($data['source'] ?? null) || ! is_string($data['path'] ?? null)
                || ! is_string($data['method'] ?? null)
                || ! preg_match('/^[a-f0-9]{12}$/D', $data['source'])
                || ! preg_match('~^/[a-z0-9./_*-]{1,63}$~D', $data['path'])) {
                $invalid++;

                continue;
            }

            $rows[] = [
                'log_file' => $name,
                'log_offset' => $file->ftell(),
                'occurred_at' => gmdate('Y-m-d H:i:s', (int) $data['at']),
                'method' => preg_match('/^[A-Z]{1,12}$/D', $data['method']) ? $data['method'] : 'OTHER',
                'status' => 404,
                'path' => $data['path'],
                'source' => $data['source'],
                'agent' => in_array($data['agent'] ?? null, ['Browser', 'curl', 'Python', 'Bot'], true) ? $data['agent'] : 'Other',
                'probe' => $data['probe'] ?? false,
            ];
            if (count($rows) === 500) {
                DB::table('unmatched_requests')->insertOrIgnore($rows);
                $rows = [];
            }
        }
        if ($rows !== []) {
            DB::table('unmatched_requests')->insertOrIgnore($rows);
        }

        return $invalid;
    }
}
