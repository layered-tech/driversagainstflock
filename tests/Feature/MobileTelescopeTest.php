<?php

use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Middleware\ThrottleRequestsWithRedis;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Laravel\Telescope\Contracts\EntriesRepository;
use Laravel\Telescope\Telescope;
use Laravel\Telescope\Watchers\ClientRequestWatcher;
use Laravel\Telescope\Watchers\QueryWatcher;
use Laravel\Telescope\Watchers\RequestWatcher;

beforeEach(function (): void {
    $this->app->bind(ThrottleRequestsWithRedis::class, ThrottleRequests::class);
    $this->token = 'mobile_'.bin2hex(random_bytes(32));
    $this->withToken($this->token);
    Telescope::flushEntries();
    (new RequestWatcher([]))->register($this->app);
    (new QueryWatcher([]))->register($this->app);
    (new ClientRequestWatcher([]))->register($this->app);
    Telescope::startRecording();
});

afterEach(function (): void {
    Telescope::stopRecording();
    Telescope::flushEntries();
});

it('stores mobile registration and service requests with their authenticated user and tag', function (): void {
    $this->postJson('/api/v1/mobile-users', ['app' => 'driversagainstflock', 'platform' => 'android'])->assertNoContent();
    $id = Auth::id();
    Auth::forgetGuards();
    Auth::shouldUse('web');

    Http::fake(['*' => Http::response(['elements' => []])]);
    $this->withServerVariables(['REMOTE_ADDR' => '2001:db8::123'])
        ->withHeaders(['X-Forwarded-For' => '192.0.2.31', 'X-Real-IP' => '192.0.2.32', 'Referer' => 'https://example.test/private-place'])
        ->getJson('/api/v1/speed-limit?latitude=45.523&longitude=-122.676&sessionToken=private-session')
        ->assertOk();
    Http::assertSentCount(1);
    Telescope::store(app(EntriesRepository::class));
    Telescope::stopRecording();

    $entries = DB::table('telescope_entries')->orderBy('sequence')->get();
    expect($entries->pluck('type')->all())->toBe(['request', 'request']);
    foreach ($entries as $entry) {
        $content = json_decode($entry->content, true, flags: JSON_THROW_ON_ERROR);
        expect($content['user']['id'])->toBe($id)
            ->and($content['user']['name'])->toBe("Mobile User {$id}")
            ->and($content['ip_address'])->toBe('[REDACTED]')
            ->and($content)->toHaveKeys(['duration', 'memory', 'controller_action', 'middleware']);
        $this->assertDatabaseHas('telescope_entries_tags', ['entry_uuid' => $entry->uuid, 'tag' => "Auth:{$id}"]);
    }
    $registration = json_decode($entries->first()->content, true);
    $service = json_decode($entries->last()->content, true);
    expect($registration['uri'])->toBe('/api/v1/mobile-users')
        ->and($registration['response_status'])->toBe(204)
        ->and($registration['payload'])->toBe(['app' => 'driversagainstflock', 'platform' => 'android'])
        ->and($service['uri'])->toBe('/api/v1/speed-limit')
        ->and($service['method'])->toBe('GET')
        ->and($service['response_status'])->toBe(200)
        ->and($service['response_headers']['x-ratelimit-limit'])->toBe('120')
        ->and($service['response'])->toBe(['ok' => true])
        ->and($entries->toJson())->not->toContain($this->token, hash('sha256', $this->token), '2001:db8::123',
            '192.0.2.31', '192.0.2.32', 'private-place', '45.523', '-122.676', 'private-session');
});

it('redacts dynamic paths, nested input, signed URLs and response headers without changing the response', function (): void {
    $this->postJson('/api/v1/mobile-users', ['app' => 'navigator', 'platform' => 'android'])->assertNoContent();
    Auth::forgetGuards();
    Auth::shouldUse('web');
    Telescope::flushEntries();
    Route::post('/api/private-test/{placeId}', fn () => response()->json([
        'result' => ['geometry' => [[-87.54321, 43.12345]], 'url' => 'https://example.test/private-tile?signature=signed-secret'],
    ])->header('Location', 'https://example.test/private-address')->header('Set-Cookie', 'session=private-cookie'))
        ->middleware('auth:sanctum');

    $this->postJson('/api/private-test/private-id?query=private-query', [
        'start' => ['latitude' => 43.12345, 'longitude' => -87.54321],
        'nested' => ['token' => 'private-token', 'address' => 'private-street'],
    ])->assertOk()->assertJsonPath('result.geometry.0.1', 43.12345)->assertHeader('Location', 'https://example.test/private-address');

    $entry = collect(Telescope::$entriesQueue)->sole();
    expect($entry->content['uri'])->toBe('/api/private-test/{placeId}')
        ->and(json_encode([$entry->content, $entry->tags]))->not->toContain(
            'private-id', 'private-query', 'private-token', 'private-street', 'private-address', 'private-cookie',
            'private-tile', 'signed-secret', '-87.54321', '43.12345', $this->token,
        );
});

it('records rejected mobile credentials without attributing a user or exposing the secret', function (): void {
    $this->getJson('/api/v1/speed-limit?latitude=45.523')->assertUnauthorized();
    $entry = collect(Telescope::$entriesQueue)->sole();
    expect($entry->content['response_status'])->toBe(401)
        ->and($entry->content)->not->toHaveKey('user')
        ->and(json_encode($entry->content))->not->toContain($this->token, '45.523');
});

it('also protects mobile credentials in the ID-prefixed Sanctum format', function (): void {
    $this->postJson('/api/v1/mobile-users', ['app' => 'navigator', 'platform' => 'android'])->assertNoContent();
    $id = Auth::id();
    $credential = Auth::user()->currentAccessToken()->id.'|'.$this->token;
    Auth::forgetGuards();
    Auth::shouldUse('web');
    Telescope::flushEntries();

    $this->withToken($credential)->getJson('/api/user')->assertOk();
    $entry = collect(Telescope::$entriesQueue)->sole();
    expect($entry->content['user']['id'])->toBe($id)
        ->and(json_encode($entry->content))->not->toContain($this->token);
});

it('redacts registration input even when the phone sends a malformed credential', function (): void {
    $this->withToken('invalid-credential')->postJson('/api/v1/mobile-users', [
        'app' => 'private-address', 'platform' => 'android', 'token' => 'private-token',
    ])->assertUnprocessable();

    $entry = collect(Telescope::$entriesQueue)->sole();
    expect($entry->content['response_status'])->toBe(422)
        ->and(json_encode($entry->content))->not->toContain('private-address', 'invalid-credential', 'private-token');
});

it('keeps private area requests out of Telescope', function (): void {
    $this->getJson('/api/v1/areas')->assertUnauthorized();
    expect(Telescope::$entriesQueue)->toBeEmpty();
});
