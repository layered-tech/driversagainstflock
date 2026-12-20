<?php

use App\Http\Middleware\AuthenticateMobileUser;
use App\Models\ApiLog;
use App\Models\User;
use App\Services\Operations\MobileUsage;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Middleware\ThrottleRequestsWithRedis;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Laravel\Nightwatch\Core;
use Laravel\Nightwatch\Facades\Nightwatch;
use Laravel\Sanctum\PersonalAccessToken;

beforeEach(function (): void {
    $this->app->bind(ThrottleRequestsWithRedis::class, ThrottleRequests::class);
    $this->mobileToken = 'mobile_'.bin2hex(random_bytes(32));
    $this->mobileMetadata = ['app' => 'driversagainstflock', 'platform' => 'ios'];
});

function resetMobileRequestAuth(): void
{
    Auth::forgetGuards();
    Auth::shouldUse('web');
    app(Core::class)->executionState->user->flush();
}

it('creates a scoped Sanctum user from a phone secret and tolerates lost registration responses', function (string $app, string $platform): void {
    $metadata = compact('app', 'platform');
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $metadata + [
        'email' => 'owner@example.test', 'password' => 'ignored', 'name' => 'Admin', 'osm_uid' => 123, 'roles' => ['admin'],
    ])->assertNoContent();
    expect(Auth::id())->toBe(User::sole()->id);
    resetMobileRequestAuth();
    $this->postJson('/api/v1/mobile-users', $metadata)->assertNoContent();

    $user = User::sole();
    $token = PersonalAccessToken::sole();
    expect($user->name)->toBe("Mobile User {$user->id}")
        ->and($user->email)->toBeNull()
        ->and($user->password)->toBeNull()
        ->and($user->osm_uid)->toBeNull()
        ->and($user->is_anonymous)->toBeTrue()
        ->and($user->app)->toBe($app)
        ->and($user->platform)->toBe($platform)
        ->and($user->roles)->toBeEmpty()
        ->and($token->tokenable->is($user))->toBeTrue()
        ->and($token->token)->toBe(hash('sha256', $this->mobileToken))
        ->and($token->abilities)->toBe(['mobile']);

    resetMobileRequestAuth();
    $this->getJson('/api/user')->assertOk()->assertJsonPath('user.id', $user->id)
        ->assertJsonPath('user.is_anonymous', true)->assertJsonMissingPath('user.password');
    expect(ApiLog::all()->toJson())->not->toContain($this->mobileToken, $token->token, 'owner@example.test', 'Mobile User');
})->with([['driversagainstflock', 'ios'], ['driversagainstflock', 'android'], ['navigator', 'android']]);

it('authenticates the active guard for services and Nightwatch before throttling', function (): void {
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    $user = User::sole();
    resetMobileRequestAuth();
    Http::fake(['*' => Http::response(['elements' => []])]);
    $this->getJson('/api/v1/speed-limit?latitude=45.523&longitude=-122.676')
        ->assertOk()->assertHeader('X-RateLimit-Limit', 120);
    expect(Auth::id())->toBe($user->id)
        ->and(request()->user()->is($user))->toBeTrue()
        ->and(request()->user()->can('viewHorizon'))->toBeFalse()
        ->and(PersonalAccessToken::sole()->last_used_at)->not->toBeNull()
        ->and(app(Core::class)->executionState->user->details())->toBe([
            'id' => $user->id,
            'name' => "Mobile User {$user->id}",
        ]);
    $log = ApiLog::where('request_path', 'api/v1/speed-limit')->sole();
    expect($log->request_headers['authorization'])->toBe(['[REDACTED]'])
        ->and($log->request_payload)->toBe(['redacted' => true])
        ->and($log->response_payload)->toBe(['redacted' => true]);
    Http::assertSent(fn ($request): bool => ! $request->hasHeader('Authorization'));
});

it('uses the mobile guard only on the intended navigation endpoints', function (): void {
    $paths = collect(Route::getRoutes())
        ->filter(fn ($route): bool => in_array(AuthenticateMobileUser::class, $route->gatherMiddleware(), true))
        ->map(fn ($route): string => $route->uri())->values()->all();

    expect($paths)->toEqualCanonicalizing([
        'api/markers', 'api/search/autocomplete', 'api/search', 'api/place/{placeId}', 'api/locality-boundary',
        'api/directions', 'api/v1/directions', 'api/v1/fuel-prices/state-averages', 'api/v1/hotlist',
        'api/v1/speed-limit', 'api/v2/road-corridor-manifest', 'api/v2/road-corridor-tiles/{tile}',
        'api/v1/road-corridor', 'api/v1/police-alerts', 'api/v1/electronic-horizon/alpr',
    ]);
    expect(array_keys(MobileUsage::SERVICES))->toEqualCanonicalizing($paths);
});

it('counts authenticated calls once per UTC day and service with sampling disabled', function (): void {
    Nightwatch::dontSample();
    $this->travelTo(now('UTC')->setDate(2026, 12, 8)->setTime(23, 59, 55));
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    $user = User::sole();
    resetMobileRequestAuth();
    $this->getJson('/api/user')->assertOk();
    $this->getJson('/api/v1/areas')->assertUnauthorized();
    $this->assertDatabaseCount('mobile_service_usage', 0);

    Http::fake(['*' => Http::response(['elements' => []])]);
    $this->getJson('/api/v1/speed-limit?latitude=45.523&longitude=-122.676')->assertOk();
    $this->getJson('/api/v1/speed-limit')->assertUnprocessable();
    $this->postJson('/api/v1/directions', [])->assertUnprocessable();
    $this->assertDatabaseHas('mobile_service_usage', [
        'user_id' => $user->id, 'usage_date' => '2026-12-08', 'service' => 'speed-limits', 'requests' => 2, 'errors' => 1,
    ]);
    $this->assertDatabaseHas('mobile_service_usage', [
        'user_id' => $user->id, 'usage_date' => '2026-12-08', 'service' => 'directions', 'requests' => 1, 'errors' => 1,
    ]);
    $this->travel(10)->seconds();
    $this->getJson('/api/v1/speed-limit')->assertUnprocessable();
    $this->assertDatabaseHas('mobile_service_usage', [
        'user_id' => $user->id, 'usage_date' => '2026-12-09', 'service' => 'speed-limits', 'requests' => 1, 'errors' => 1,
    ]);
    $this->assertDatabaseCount('mobile_service_usage', 3);
    expect(array_keys((array) DB::table('mobile_service_usage')->first()))->toEqualCanonicalizing([
        'id', 'user_id', 'usage_date', 'service', 'requests', 'errors',
    ]);
});

it('includes throttled service requests once in both daily totals and errors', function (): void {
    RateLimiter::for('speed-limits', fn (): Limit => Limit::perMinute(1)->by('mobile-test'));
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    resetMobileRequestAuth();
    Http::fake(['*' => Http::response(['elements' => []])]);
    $this->getJson('/api/v1/speed-limit?latitude=45.523&longitude=-122.676')->assertOk();
    $this->getJson('/api/v1/speed-limit?latitude=45.523&longitude=-122.676')->assertTooManyRequests();
    $this->assertDatabaseHas('mobile_service_usage', ['service' => 'speed-limits', 'requests' => 2, 'errors' => 1]);
    Http::assertSentCount(1);
});

it('rejects attempts to change a registered identity or claim a different credential', function (): void {
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    resetMobileRequestAuth();
    $this->postJson('/api/v1/mobile-users', ['app' => 'navigator', 'platform' => 'android'])->assertConflict();
    expect(User::sole()->app)->toBe('driversagainstflock');
    $this->withToken(str_repeat('a', 64))->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertJsonValidationErrors('token');
    $this->withToken('mobile_bad')->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertJsonValidationErrors('token');
    $this->withoutToken()->postJson('/api/v1/mobile-users', $this->mobileMetadata + ['token' => $this->mobileToken])->assertJsonValidationErrors('token');
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', ['app' => 'other', 'platform' => 'web'])->assertJsonValidationErrors(['app', 'platform']);
    expect(User::count())->toBe(1);
});

it('allows legacy requests but rejects revoked mobile credentials', function (): void {
    $this->getJson('/api/v1/speed-limit')->assertUnprocessable()->assertHeader('X-RateLimit-Limit', 60);
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    PersonalAccessToken::sole()->delete();
    resetMobileRequestAuth();
    $this->getJson('/api/v1/speed-limit')->assertUnauthorized()->assertHeader('WWW-Authenticate', 'Bearer realm="mobile"');
    $this->getJson('/api/user')->assertUnauthorized();
    $this->assertDatabaseCount('mobile_service_usage', 0);
});

it('does not accept a mobile credential as an area subscription token', function (): void {
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    resetMobileRequestAuth();
    $this->getJson('/api/v1/areas')->assertUnauthorized();
});

it('limits registrations separately from authenticated service requests', function (): void {
    for ($i = 0; $i < 10; $i++) {
        $this->withToken('mobile_'.bin2hex(random_bytes(32)))->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    }
    $this->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertTooManyRequests();
    $this->getJson('/api/v1/speed-limit')->assertUnprocessable()->assertHeader('X-RateLimit-Limit', 120);
});

it('keeps requests from two installations on the same IP in separate rate limits', function (): void {
    $second = 'mobile_'.bin2hex(random_bytes(32));
    foreach ([$this->mobileToken, $second] as $token) {
        resetMobileRequestAuth();
        $this->withToken($token)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    }
    expect(User::count())->toBe(2);
    foreach ([[$this->mobileToken, 119], [$this->mobileToken, 118], [$second, 119]] as [$token, $remaining]) {
        resetMobileRequestAuth();
        $this->withToken($token)->getJson('/api/v1/speed-limit')
            ->assertUnprocessable()->assertHeader('X-RateLimit-Remaining', $remaining);
    }
    expect(DB::table('mobile_service_usage')->orderBy('requests')->pluck('requests')->all())->toBe([1, 2]);
});

it('prunes only inactive anonymous users and their credentials after ninety days', function (): void {
    $old = now()->subDays(91);
    $account = User::factory()->create(['created_at' => $old]);
    $this->withToken($this->mobileToken)->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    $inactive = User::where('is_anonymous', true)->sole();
    $this->withToken('mobile_'.bin2hex(random_bytes(32)))->postJson('/api/v1/mobile-users', $this->mobileMetadata)->assertNoContent();
    User::where('is_anonymous', true)->update(['created_at' => $old]);
    resetMobileRequestAuth();
    $this->getJson('/api/user')->assertOk();
    $active = Auth::user();
    $this->artisan('model:prune', ['--model' => [User::class]])->assertSuccessful();
    $this->assertModelMissing($inactive);
    $this->assertModelExists($account);
    $this->assertModelExists($active);
    expect(PersonalAccessToken::sole()->tokenable_id)->toBe($active->id);
});
