<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\RegisterMobileUserRequest;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class MobileUserController extends Controller
{
    public function __invoke(RegisterMobileUserRequest $request): Response
    {
        $token = $request->validated('token');
        $app = $request->validated('app');
        $platform = $request->validated('platform');

        try {
            $user = DB::transaction(function () use ($token, $app, $platform): User {
                $user = new User;
                $user->is_anonymous = true;
                $user->app = $app;
                $user->platform = $platform;
                $user->name = 'Mobile User';
                $user->save();
                $user->update(['name' => "Mobile User {$user->id}"]);

                $credential = $user->tokens()->create([
                    'name' => 'mobile',
                    'token' => hash('sha256', $token),
                    'abilities' => ['mobile'],
                ]);

                return $user->withAccessToken($credential);
            });
        } catch (UniqueConstraintViolationException $exception) {
            // Another request may have committed before the phone received its response.
            $user = $request->user('sanctum');
            if (! $user) {
                throw $exception;
            }

            abort_unless($user->is_anonymous && $user->tokenCan('mobile') && $user->app === $app && $user->platform === $platform, 409);
        }

        Auth::shouldUse('sanctum');
        Auth::setUser($user);

        return response()->noContent()->header('Cache-Control', 'no-store');
    }
}
