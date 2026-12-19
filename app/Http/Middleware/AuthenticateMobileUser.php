<?php

namespace App\Http\Middleware;

use App\Services\Operations\MobileUsage;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateMobileUser
{
    public function __construct(private readonly MobileUsage $usage) {}

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! str_starts_with($request->bearerToken() ?? '', 'mobile_')) {
            return $next($request);
        }

        $user = $request->user('sanctum');
        if (! $user?->is_anonymous || ! $user->tokenCan('mobile')) {
            return response()->json(['message' => 'Unauthenticated.'], 401, [
                'WWW-Authenticate' => 'Bearer realm="mobile"',
                'Cache-Control' => 'no-store',
            ]);
        }

        Auth::shouldUse('sanctum');
        $day = now('UTC')->toDateString();
        $response = $next($request);

        rescue(fn () => $this->usage->record($day, $user->id, $request->route()->uri(), $response->getStatusCode()));

        return $response;
    }
}
