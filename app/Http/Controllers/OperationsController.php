<?php

namespace App\Http\Controllers;

use App\Services\Operations\CloudWatchAlarms;
use App\Services\Operations\GraphBuild;
use App\Services\Operations\StackSnapshot;
use Illuminate\Http\JsonResponse;
use Inertia\Inertia;
use Inertia\Response;

class OperationsController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Operations', [
            'environment' => app()->environment(),
        ]);
    }

    public function snapshot(StackSnapshot $stack): JsonResponse
    {
        return response()->json($stack->read())->header('Cache-Control', 'no-store, private');
    }

    public function alarms(CloudWatchAlarms $alarms): JsonResponse
    {
        return response()->json($alarms->read())->header('Cache-Control', 'no-store, private');
    }

    public function builder(GraphBuild $graph): JsonResponse
    {
        return response()->json($graph->read())->header('Cache-Control', 'no-store, private');
    }
}
