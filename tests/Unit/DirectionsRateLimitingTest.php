<?php

use App\Models\User;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

uses(TestCase::class);

test('web and API endpoints use separate directions and search limits', function (string $path, string $limiter): void {
    $route = Route::getRoutes()->match(Request::create($path, 'POST'));

    expect($route->gatherMiddleware())->toContain('throttle:'.$limiter);
})->with([
    ['/directions', 'directions'],
    ['/api/directions', 'directions'],
    ['/api/v1/directions', 'directions'],
    ['/search', 'searches'],
    ['/api/search', 'searches'],
]);

test('anonymous limits reset independently and leave the other service and other IPs available', function (
    string $limiter, string $other, int $shortLimit, int $windowMinutes, int $longLimit,
): void {
    $this->freezeTime();
    $throttle = app(ThrottleRequests::class);
    $send = fn (string $name, string $ip = '192.0.2.1') => $throttle->handle(
        Request::create('/', 'POST', server: ['REMOTE_ADDR' => $ip]),
        fn (): Response => response()->noContent(),
        $name,
    );

    for ($i = 1; $i <= $longLimit; $i++) {
        $send($limiter);
        if ($i % $shortLimit === 0) {
            expect(fn () => $send($limiter))->toThrow(ThrottleRequestsException::class);
            $this->travel($windowMinutes)->minutes();
        }
    }

    expect(fn () => $send($limiter))->toThrow(ThrottleRequestsException::class)
        ->and($send($other)->getStatusCode())->toBe(204)
        ->and($send($limiter, '192.0.2.2')->getStatusCode())->toBe(204);
})->with([
    ['directions', 'searches', 60, 60, 500],
    ['searches', 'directions', 100, 1, 300],
]);

test('authenticated limits remain per user', function (string $name, int $attempts, int $seconds): void {
    $request = Request::create('/');
    $request->setUserResolver(fn (): User => (new User)->forceFill(['id' => 42]));
    $limit = RateLimiter::limiter($name)($request);

    expect($limit->key)->toBe(42)
        ->and($limit->maxAttempts)->toBe($attempts)
        ->and($limit->decaySeconds)->toBe($seconds);
})->with([
    ['directions', 500, 86400],
    ['searches', 100, 60],
]);
