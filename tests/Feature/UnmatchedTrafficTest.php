<?php

use App\Services\Operations\Timeframe;
use App\Services\Operations\UnmatchedTraffic;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Laravel\Nightwatch\Facades\Nightwatch;

beforeEach(function (): void {
    $this->travelTo('2026-12-18 12:00:00');
    $this->logs = storage_path('framework/testing/unmatched-'.bin2hex(random_bytes(8)));
    File::ensureDirectoryExists($this->logs);
    config(['unmatched.directory' => $this->logs]);
});

afterEach(function (): void {
    File::deleteDirectory($this->logs);
});

it('records unmatched requests before sampling and leaves matched errors alone', function (): void {
    config(['unmatched.sample_rate' => 0]);
    Route::get('/missing-record', fn () => abort(404));
    Nightwatch::sample();
    $this->getJson('/missing-record')->assertNotFound();
    $this->postJson('/hotlist')->assertStatus(405);
    expect(Nightwatch::sampling())->toBeTrue()
        ->and(File::files($this->logs))->toBeEmpty();

    $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.88'])
        ->postJson('/api/unknown/very-secret?token=private', ['secret' => 'hidden'], ['User-Agent' => 'curl/8.0 private'])->assertNotFound();
    expect(Nightwatch::sampling())->toBeFalse();
    $contents = File::get($this->logs.'/daf-app-2026-12-18.jsonl');
    expect($contents)->not->toContain('192.0.2.88', 'very-secret', 'private', 'hidden');

    Nightwatch::sample();
    config(['unmatched.sample_rate' => 1, 'nightwatch.sampling.requests' => 1]);
    $this->getJson('/wp-login.php')->assertNotFound();
    expect(Nightwatch::sampling())->toBeFalse();
    $this->getJson('/missing')->assertNotFound();
    expect(Nightwatch::sampling())->toBeTrue();
    $this->artisan('operations:import-unmatched')->assertSuccessful();
    $this->assertDatabaseCount('unmatched_requests', 3);
    $this->assertDatabaseHas('unmatched_requests', ['method' => 'POST', 'agent' => 'curl', 'probe' => false]);
    $this->assertDatabaseHas('unmatched_requests', ['path' => '/wp-login.php', 'probe' => true]);
});

it('imports complete application records once, tracks spikes and expires old attempts', function (): void {
    $this->getJson('/.env')->assertNotFound();
    $file = $this->logs.'/daf-app-2026-12-18.jsonl';
    $line = trim(File::get($file));
    File::put($file, str_repeat($line."\n", 101).$line);
    $this->artisan('operations:import-unmatched')->assertSuccessful();
    $this->assertDatabaseCount('unmatched_requests', 101);
    File::append($file, "\n");
    $this->artisan('operations:import-unmatched')->assertSuccessful();
    $this->assertDatabaseCount('unmatched_requests', 102);
    $data = app(UnmatchedTraffic::class)->read(Timeframe::OneHour);
    expect($data['total'])->toBe(102)->and($data['probes'])->toBe(102)
        ->and($data['other'])->toBe(0)->and($data['spike'])->toBeTrue()
        ->and($data['paths'][0])->toBe(['label' => '/.env', 'count' => 102])
        ->and($data['sources'][0]['count'])->toBe(102)
        ->and(json_encode($data))->not->toContain('192.0')
        ->and(array_sum($data['buckets']))->toBe(102);
    $this->travel(20)->minutes();
    expect(app(UnmatchedTraffic::class)->read(Timeframe::FifteenMinutes)['total'])->toBe(0);
    $this->travel(31)->days();
    $this->artisan('operations:import-unmatched')->assertSuccessful();
    expect(file_exists($file))->toBeFalse()->and(DB::table('unmatched_requests')->count())->toBe(0);
});

it('keeps the original sampling decision when the independent log cannot be written', function (): void {
    config(['unmatched.directory' => $this->logs.'/missing']);
    Nightwatch::sample();
    $this->getJson('/wp-login.php')->assertNotFound();
    expect(Nightwatch::sampling())->toBeTrue();
});

it('recovers after malformed records and a lost cache without recounting attempts', function (): void {
    $this->getJson('/.git/config')->assertNotFound();
    $file = $this->logs.'/daf-app-2026-12-18.jsonl';
    File::append($file, "invalid\n");
    $this->getJson('/api/v1/unknown')->assertNotFound();
    $this->artisan('operations:import-unmatched')->assertSuccessful();
    $data = app(UnmatchedTraffic::class)->read(Timeframe::OneDay);
    expect($data['invalid'])->toBe(1)->and($data['total'])->toBe(2)
        ->and($data['probes'])->toBe(1)->and($data['other'])->toBe(1)
        ->and($data['spike'])->toBeFalse();
    cache()->forget('operations:unmatched:sizes');
    $this->artisan('operations:import-unmatched')->assertSuccessful();
    $this->assertDatabaseCount('unmatched_requests', 2);
});
