<?php

use App\Http\Controllers\Api\AutocompleteSearchController;
use App\Http\Controllers\Api\DirectionsController;
use App\Http\Controllers\Api\LocalityBoundaryController;
use App\Http\Controllers\Api\MarkersController;
use App\Http\Controllers\Api\PlaceController;
use App\Http\Controllers\Api\RegisterController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\V1\AlprPresenceReportController;
use App\Http\Controllers\Api\V1\AreaDeviceController;
use App\Http\Controllers\Api\V1\AreaSubscriptionController;
use App\Http\Controllers\Api\V1\DirectionsController as V1DirectionsController;
use App\Http\Controllers\Api\V1\ElectronicHorizonAlprController;
use App\Http\Controllers\Api\V1\MobileUserController;
use App\Http\Controllers\Api\V1\PoliceAlertsController;
use App\Http\Controllers\Api\V1\PublishedOsmNodeSyncController;
use App\Http\Controllers\Api\V1\RegionalRoadCorridorManifestController;
use App\Http\Controllers\Api\V1\RegionalRoadCorridorTileController;
use App\Http\Controllers\Api\V1\RoadCorridorController;
use App\Http\Controllers\Api\V1\SpeedLimitController;
use App\Http\Controllers\Api\V1\StateGasPricesController;
use App\Http\Controllers\HotlistController;
use App\Http\Middleware\AuthenticateAreaDevice;
use App\Http\Middleware\AuthenticateMobileUser;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;

Route::post('register', RegisterController::class);
Route::post('v1/mobile-users', MobileUserController::class)->middleware('throttle:mobile-user-registration');

Route::middleware(AuthenticateMobileUser::class)->group(function (): void {
    Route::get('markers', MarkersController::class);

    Route::post('search/autocomplete', AutocompleteSearchController::class)
        ->middleware('throttle:autocomplete');

    Route::group(['middleware' => ['throttle:searches']], function (Router $route) {
        $route->post('search', SearchController::class);
        $route->get('place/{placeId}', PlaceController::class);
        $route->get('locality-boundary', LocalityBoundaryController::class);
    });

    Route::group(['middleware' => ['throttle:directions']], function (Router $route) {
        $route->post('directions', DirectionsController::class);
        $route->post('v1/directions', V1DirectionsController::class);
    });

    Route::get('v1/fuel-prices/state-averages', StateGasPricesController::class)
        ->middleware('throttle:gas-prices');

    Route::group(['middleware' => ['throttle:hotlist']], function (Router $route) {
        $route->get('v1/hotlist', [HotlistController::class, 'json']);
    });

    Route::group(['middleware' => ['throttle:speed-limits']], function (Router $route) {
        $route->get('v1/speed-limit', SpeedLimitController::class);
    });

    Route::group(['middleware' => ['throttle:road-corridors']], function (Router $route) {
        $route->get('v2/road-corridor-manifest', RegionalRoadCorridorManifestController::class);
        $route->get('v2/road-corridor-tiles/{tile}', RegionalRoadCorridorTileController::class);
        $route->get('v1/road-corridor', RoadCorridorController::class);
    });

    Route::group(['middleware' => ['throttle:police-alerts']], function (Router $route) {
        $route->get('v1/police-alerts', PoliceAlertsController::class);
    });

    Route::group(['middleware' => ['throttle:electronic-horizon']], function (Router $route) {
        $route->post('v1/electronic-horizon/alpr', ElectronicHorizonAlprController::class);
    });
});

Route::post('v1/alpr-presence-reports', AlprPresenceReportController::class)
    ->middleware('throttle:alpr-presence-reports');

Route::post('v1/osm/published-nodes', PublishedOsmNodeSyncController::class)
    ->middleware('throttle:osm-node-sync');

Route::group(['middleware' => 'auth:sanctum'], function (Router $router) {
    $router->get('user', UserController::class);
});

Route::post('/sanctum/token', function (Request $request) {
    $request->validate([
        'email' => 'required|email',
        'password' => 'required',
        'device_name' => 'required',
    ]);

    $user = User::query()->where('email', $request->email)->first();

    if (! $user || ! Hash::check($request->password, $user->password)) {
        throw ValidationException::withMessages([
            'email' => ['The provided credentials are incorrect.'],
        ]);
    }

    return $user->createToken($request->device_name)->plainTextToken;
});

Route::post('v1/area-devices', [AreaDeviceController::class, 'store'])->middleware('throttle:area-device-registration');
Route::prefix('v1/areas')->middleware([AuthenticateAreaDevice::class, 'throttle:area-requests'])->group(function (): void {
    $controller = AreaSubscriptionController::class;
    Route::patch('device', [AreaDeviceController::class, 'update']);
    Route::get('search', [$controller, 'search']);
    Route::post('preview', [$controller, 'preview']);
    Route::get('/', [$controller, 'index']);
    Route::post('/', [$controller, 'store']);
    Route::patch('{area}', [$controller, 'update'])->whereNumber('area');
    Route::delete('{area}', [$controller, 'destroy'])->whereNumber('area');
    Route::get('{area}/changes', [$controller, 'feed'])->whereNumber('area');
    Route::get('{area}/cameras', [$controller, 'cameras'])->whereNumber('area');
    Route::get('{area}/changes/{change}', [$controller, 'change'])->whereNumber(['area', 'change']);
    Route::post('{area}/read', [$controller, 'markRead'])->whereNumber('area');
});
