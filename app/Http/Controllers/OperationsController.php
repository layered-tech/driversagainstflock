<?php

namespace App\Http\Controllers;

use App\Http\Requests\MobileUsageRequest;
use App\Http\Requests\OperationsRequest;
use App\Services\Operations\CloudWatchAlarms;
use App\Services\Operations\GraphBuild;
use App\Services\Operations\MobileUsage;
use App\Services\Operations\StackSnapshot;
use App\Services\Operations\Timeframe;
use Illuminate\Http\JsonResponse;
use Inertia\Inertia;
use Inertia\Response;

class OperationsController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Operations', [
            'environment' => app()->environment(),
            'timeframes' => Timeframe::cases(),
        ]);
    }

    public function snapshot(OperationsRequest $request, StackSnapshot $stack): JsonResponse
    {
        return response()->json($stack->read($request->timeframe()))->header('Cache-Control', 'no-store, private');
    }

    public function alarms(OperationsRequest $request, CloudWatchAlarms $alarms): JsonResponse
    {
        return response()->json($alarms->read($request->timeframe()))->header('Cache-Control', 'no-store, private');
    }

    public function builder(GraphBuild $graph): JsonResponse
    {
        return response()->json($graph->read())->header('Cache-Control', 'no-store, private');
    }

    public function mobileUsage(MobileUsageRequest $request, MobileUsage $usage): JsonResponse
    {
        return response()->json($usage->read($request->validated()))->header('Cache-Control', 'no-store, private');
    }
}
