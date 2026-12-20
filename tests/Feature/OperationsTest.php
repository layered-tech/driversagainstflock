<?php

use App\Models\ApiLog;
use App\Models\OsmNode;
use App\Models\User;
use App\Services\Operations\GraphBuild;
use App\Services\Operations\OperationsAws;
use App\Services\Operations\RoutingMetrics;
use App\Services\Operations\ServiceActivity;
use App\Services\Operations\SharedHostMetrics;
use App\Services\Operations\Timeframe;
use Aws\CloudWatch\CloudWatchClient;
use Aws\Exception\AwsException;
use Aws\MockHandler;
use Aws\Result;
use Aws\S3\S3Client;
use Aws\Ssm\SsmClient;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Console\Events\ScheduledTaskStarting;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Queue\Job;
use Illuminate\Database\Connection;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Redis\Connections\Connection as RedisConnection;
use Illuminate\Redis\Events\CommandExecuted;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;
use Laravel\Horizon\Contracts\SupervisorRepository;
use Laravel\Pulse\Contracts\Storage;
use Laravel\Pulse\Pulse;
use Laravel\Pulse\Recorders\Queues;
use Laravel\Pulse\Recorders\Servers;
use MatanYadaev\EloquentSpatial\Objects\Point;

beforeEach(function (): void {
    config([
        'inertia.ssr.enabled' => false,
        'moderation.approved_osm_ids' => ['123'],
        'services.graphhopper.token' => 'private-token',
        'services.graphhopper.url' => 'https://routing.test',
        'services.cloudwatch.shared_host' => null,
    ]);
    Http::preventStrayRequests();
});

test('operations routes require an approved OSM session', function (string $route) {
    $this->get(route($route))->assertRedirect(route('login'));
    $this->actingAs(User::factory()->create(['osm_uid' => 456]))
        ->get(route($route))->assertForbidden();
    Http::assertNothingSent();
})->with(['operations.index', 'operations.snapshot', 'operations.alarms', 'operations.builder', 'operations.mobile-usage']);

test('the operations page keeps readings out of navigation history', function () {
    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->get(route('operations.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('Operations')
            ->where('timeframes', [15, 30, 60, 360, 720, 1440])->where('environment', 'testing')->missing('traffic')->where('tools.Horizon', null));
});

test('the snapshot summarizes anonymous traffic and system checks without exposing private fields', function () {
    $this->freezeTime();
    ApiLog::factory()->create(['request_path' => 'api/v1/areas/481/cameras', 'status' => 200, 'elapsed_ms' => 25, 'request_payload' => ['secret-data']]);
    ApiLog::factory()->create(['request_path' => 'api/v1/directions', 'status' => 503, 'elapsed_ms' => 123]);
    ApiLog::factory()->create(['status' => 401, 'created_at' => now()->subMinutes(59)]);
    ApiLog::factory()->create(['status' => 502, 'created_at' => now()->subHour()]);
    Http::fake(['routing.test/info' => Http::response(['profiles' => [['name' => 'car']]])]);
    $heartbeat = collect(app(Schedule::class)->events())->firstWhere('description', 'operations:heartbeat');
    $heartbeat->run(app());
    config(['pulse.enabled' => true]);
    $this->mock(Storage::class)->shouldReceive('values')->andReturn(collect([(object) [
        'timestamp' => now()->timestamp, 'value' => json_encode(['name' => 'sensitive-host', 'cpu' => 42, 'memory_used' => 300, 'memory_total' => 1000, 'storage' => [['total' => 200, 'used' => 100]]]),
    ]]));
    Redis::shouldReceive('connection->ping')->andReturn(true);
    $this->mock(MasterSupervisorRepository::class)->shouldReceive('all')->andReturn([(object) ['status' => 'running']]);
    $this->mock(SupervisorRepository::class)->shouldReceive('all')->andReturn([(object) ['processes' => ['default' => 2]]]);
    Redis::shouldReceive('connection->zcount')->with('recent_failed_jobs', '-inf', -now()->subHour()->timestamp)->andReturn(3);
    Queue::shouldReceive('connection->pendingSize')->andReturn(4);

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.snapshot'))->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertJsonPath('database.ok', true)->assertJsonPath('redis.ok', true)
        ->assertJsonPath('horizon.workers', 2)->assertJsonPath('horizon.queues.moderation', 4)
        ->assertJsonPath('horizon.failed', 3)->assertJsonPath('scheduler.ok', true)
        ->assertJsonPath('routing.ok', true)->assertJsonPath('osm.nodes', 0)
        ->assertJsonPath('unmatched.total', 0)->assertJsonCount(60, 'unmatched.buckets')
        ->assertJsonPath('traffic.buckets.59.requests', 2)->assertJsonPath('traffic.buckets.59.duration', 148)
        ->assertJsonPath('traffic.buckets.59.serverErrors', 1)->assertJsonPath('traffic.buckets.0.clientErrors', 1)
        ->assertJsonPath('traffic.buckets.0.serverErrors', 0)->assertJsonCount(60, 'traffic.buckets')
        ->assertJsonFragment(['label' => 'Areas'])->assertJsonPath('hostConfigured', false)
        ->assertJsonMissingPath('areaSubscriptions')->assertJsonMissingPath('alerts')->assertJsonMissingPath('moderation')
        ->assertJsonPath('appHost.cpu', 42)->assertJsonPath('appHost.memory', 30)->assertJsonPath('appHost.disk', 50)
        ->assertDontSee('sensitive')->assertDontSee('481/cameras')->assertDontSee('secret-data')->assertDontSee('private-token');
    Http::assertSentCount(1);
});

test('operations rejects unsupported timeframes before querying services', function (string $route) {
    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route($route, ['timeframe' => 61]))->assertUnprocessable()->assertJsonValidationErrors('timeframe');
    Http::assertNothingSent();
})->with(['operations.snapshot', 'operations.alarms']);

test('Pulse history uses only the selected app host, queue and routing buckets', function () {
    $this->freezeTime();
    config([
        'pulse.enabled' => true,
        'pulse.recorders.'.Servers::class.'.server_name' => 'private-app',
        'pulse.recorders.'.Queues::class.'.enabled' => true,
        'pulse.recorders.'.Queues::class.'.sample_rate' => 1,
        'services.graphhopper.token' => null,
    ]);
    $pulse = app(Pulse::class)->startRecording();
    $pulse->set('system', 'private-app', json_encode(['cpu' => 45, 'memory_used' => 512, 'memory_total' => 2048]));
    foreach ([0, 20, 420, 780] as $age) {
        $stamp = now()->subMinutes($age);
        $pulse->record('cpu', 'private-app', 44, $stamp)->avg()->onlyBuckets();
        $pulse->record('memory', 'private-app', 512, $stamp)->avg()->onlyBuckets();
        $pulse->record('cpu', 'another-server', 99, $stamp)->avg()->onlyBuckets();
        $pulse->record('daf_routing', 'available', null, $stamp)->count()->onlyBuckets();
        $pulse->record('daf_routing', 'failure', null, $stamp)->count()->onlyBuckets();
        $pulse->record('queued', 'redis-long-running:marker-files', null, $stamp)->count()->onlyBuckets();
        $pulse->record('processed', 'redis:moderation', null, $stamp)->count()->onlyBuckets();
    }
    $pulse->ingest();
    $this->mock(MasterSupervisorRepository::class)->shouldReceive('all')->andReturn([]);
    $this->mock(SupervisorRepository::class)->shouldReceive('all')->andReturn([]);
    Queue::shouldReceive('connection->pendingSize')->andReturn(2);
    Redis::shouldReceive('connection->ping')->andReturn(true);
    $this->actingAs(User::factory()->create(['osm_uid' => 123]));
    foreach ([[15, 15, 1], [30, 30, 2], [60, 60, 2], [360, 60, 2], [720, 30, 3], [1440, 60, 4]] as [$minutes, $buckets, $count]) {
        Redis::shouldReceive('connection->zcount')->once()->with('recent_failed_jobs', '-inf', -now()->subMinutes($minutes)->timestamp)->andReturn($count);
        $this->getJson(route('operations.snapshot', ['timeframe' => $minutes]))->assertOk()
            ->assertJsonCount($buckets, 'appHost.series.cpu')->assertJsonPath('appHost.cpu', 45)
            ->assertJsonPath('appHost.series.cpu.'.($buckets - 1), 44)
            ->assertJsonPath('appHost.series.memory.'.($buckets - 1), 25)
            ->assertJsonPath('appHost.disk', null)->assertJsonPath('horizon.failed', $count)
            ->assertJsonPath('horizon.activity.marker-files.queued', $count)
            ->assertJsonPath('horizon.activity.moderation.processed', $count)
            ->assertJsonPath('horizon.queues.moderation', 2)
            ->assertJsonCount($buckets, 'openRouteService.buckets')
            ->assertJsonPath('openRouteService.available', $count)->assertJsonPath('openRouteService.failures', $count)
            ->assertDontSee('private-app')->assertDontSee('another-server');
    }
});

test('the map measures service work without retaining payloads or counting its own probes', function () {
    $this->freezeTime();
    $this->actingAs(User::factory()->create(['osm_uid' => 123]));
    config(['pulse.enabled' => true, 'osm.reader.connection' => 'osm']);
    $pulse = app(Pulse::class)->startRecording()->register([ServiceActivity::class => true]);
    $activity = app(ServiceActivity::class);
    $pulse->record('daf_service_activity', 'routing', null, now()->subMinutes(20))->count()->onlyBuckets();
    foreach ([config('database.default'), 'osm', 'other'] as $name) {
        $db = new Connection(null, config: ['name' => $name]);
        event(new QueryExecuted('private SQL', ['private value'], 2, $db));
    }
    $redis = Mockery::mock(RedisConnection::class);
    $redis->shouldReceive('getName')->andReturn('cache', 'horizon');
    event(new CommandExecuted('get', ['private key'], 1, $redis));
    event(new CommandExecuted('get', ['ignore bookkeeping'], 1, $redis));
    $activity->record(new JobProcessing('redis-long-running', Mockery::mock(Job::class)));
    $activity->record(new JobProcessing('sync', Mockery::mock(Job::class)));
    $activity->record(new ScheduledTaskStarting(collect(app(Schedule::class)->events())->first()));
    Http::fake(['routing.test/*' => Http::response([])]);
    Http::post('https://routing.test/route', ['private' => true]);
    Http::post('https://routing.test/route');
    Http::get('https://routing.test/info');
    $pulse->ingest();
    $expected = ['database' => 1, 'redis' => 1, 'horizon' => 1, 'routing' => 2, 'osm' => 1, 'scheduler' => 1];
    expect($activity->read(Timeframe::FifteenMinutes))->toBe($expected)
        ->and($activity->read(Timeframe::ThirtyMinutes)['routing'])->toBe(3);
    $pulse->flush();

    config(['osm.reader.connection' => config('database.default')]);
    $this->getJson(route('operations.snapshot', ['timeframe' => 15]))
        ->assertOk()->assertJsonPath('serviceActivity', $expected)->assertDontSee('private');
    $pulse->ingest();
    expect($activity->read(Timeframe::FifteenMinutes))->toBe($expected);
    $this->assertDatabaseMissing('pulse_entries', ['type' => 'daf_service_activity']);
});

test('camera inventory counts ALPR nodes and reports their latest sync', function (bool $published) {
    $this->freezeTime();
    config(['services.graphhopper.token' => null, 'pulse.enabled' => false]);
    foreach (['ALPR', 'ALPR', 'CCTV'] as $index => $type) {
        OsmNode::query()->create([
            'osm_id' => 100 + $index,
            'latitude' => 43,
            'longitude' => -88,
            'location' => new Point(43, -88),
            'surveillance_type' => $type,
            'last_synced_at' => now()->subMinutes(2 - $index),
        ]);
    }

    if ($published) {
        // Only expose the indexed column so a redundant surveillance_type filter fails the test.
        DB::statement('CREATE SCHEMA IF NOT EXISTS osm_current');
        DB::statement("CREATE VIEW osm_current.application_alpr_nodes AS SELECT last_synced_at FROM testing_osm_nodes WHERE surveillance_type = 'ALPR'");
        config([
            'osm.reader.table' => 'osm_current.application_alpr_nodes',
            'osm.reader.connection' => 'osm',
            'database.connections.osm' => config('database.connections.pgsql'),
        ]);
        // The transaction's view is only visible through the configured reader's session.
        DB::connection('osm')->setPdo(DB::connection('pgsql')->getPdo());
    }

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.snapshot'))->assertOk()
        ->assertJsonPath('osm.ok', true)
        ->assertJsonPath('osm.nodes', 2)
        ->assertJsonPath('osm.syncedAt', now()->subMinute()->timestamp);
})->with(['published view' => true, 'mixed reader' => false]);

test('the routing check respects the application HTTP timeouts', function () {
    Http::globalOptions(['connect_timeout' => 8, 'timeout' => 35]);
    $sent = [];
    Http::fake(function (Request $request, array $options) use (&$sent): PromiseInterface {
        $sent = $options;

        return Http::response(['profiles' => [['name' => config('services.graphhopper.profile')]]]);
    });

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.snapshot'))->assertOk()->assertJsonPath('routing.ok', true);

    expect($sent['connect_timeout'])->toBe(8)
        ->and($sent['timeout'])->toBe(35);
});

test('operations AWS checks leave request timeouts to the SDK', function () {
    $aws = app(OperationsAws::class);
    $commands = [
        $aws->cloudWatch()->getCommand('GetMetricData'),
        $aws->parameters()->getCommand('GetParameter'),
        $aws->artifacts()->getCommand('GetObject'),
    ];

    foreach ($commands as $command) {
        expect($command['@http'])->not->toHaveKey('connect_timeout')->not->toHaveKey('timeout');
    }
});

test('operations reads fresh stats at the shortest refresh interval', function () {
    $this->freezeTime();
    config(['services.graphhopper.token' => null, 'pulse.enabled' => false]);
    $this->actingAs(User::factory()->create(['osm_uid' => 123]));
    $this->mock(OperationsAws::class)->shouldReceive('capture')->times(8)->andReturn([]);

    foreach (['snapshot', 'alarms', 'builder'] as $panel) {
        $this->getJson(route('operations.'.$panel))->assertOk()->assertJsonPath('at', now()->timestamp);
    }

    $this->travel(5)->seconds();
    ApiLog::factory()->create(['request_path' => 'api/v1/directions', 'created_at' => now()->subSecond()]);
    $this->getJson(route('operations.snapshot'))->assertOk()
        ->assertJsonPath('osm.at', now()->timestamp)
        ->assertJsonPath('database.at', now()->timestamp)
        ->assertJsonPath('traffic.endpoints.0.requests', 1)
        ->assertJsonPath('unmatched.at', now()->timestamp);
    $this->getJson(route('operations.alarms'))->assertOk()->assertJsonPath('at', now()->timestamp);
    $this->getJson(route('operations.builder'))->assertOk()->assertJsonPath('at', now()->timestamp);
});

test('the selected window bounds traffic and per-service errors without reusing another window', function () {
    $this->freezeTime();
    config(['services.graphhopper.token' => null, 'pulse.enabled' => false]);
    $this->actingAs(User::factory()->create(['osm_uid' => 123]));
    foreach ([0, 15, 30, 60, 360, 720, 1440] as $age) {
        $when = now()->subMinutes($age);
        ApiLog::factory()->create(['request_path' => 'api/v1/directions', 'status' => $age ? 404 : 502, 'elapsed_ms' => 100 + $age, 'created_at' => $when]);
    }

    foreach ([[15, 1, 1, 100], [30, 2, 1, 115], [60, 3, 1, 130], [360, 4, 6, 160], [720, 5, 24, 460], [1440, 6, 24, 820]] as [$minutes, $count, $step, $p95]) {
        $this->getJson(route('operations.snapshot', ['timeframe' => $minutes]))->assertOk()
            ->assertJsonPath('timeframe', $minutes)->assertJsonPath('bucketMinutes', $step)
            ->assertJsonCount(intdiv($minutes, $step), 'traffic.buckets')
            ->assertJsonPath('traffic.endpoints.0.requests', $count)
            ->assertJsonPath('traffic.endpoints.0.errors', 1)
            ->assertJsonPath('traffic.endpoints.0.clientErrors', $count - 1)
            ->assertJsonPath('traffic.p95', $p95);
    }
});

test('dependency failures leave independent checks visible and never leak errors', function () {
    Redis::shouldReceive('connection')->andThrow(new RuntimeException('sensitive connection details'));
    $this->mock(MasterSupervisorRepository::class)->shouldReceive('all')->andThrow(new RuntimeException('sensitive connection details'));
    Cache::put('operations:scheduler', now()->subMinutes(3)->timestamp);
    Http::fake(['routing.test/info' => Http::response([], 503)]);
    config(['services.cloudwatch.shared_host' => 'sensitive-instance']);
    $this->mock(SharedHostMetrics::class)->shouldReceive('read')->andThrow(new RuntimeException('sensitive connection details'));

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.snapshot'))->assertOk()
        ->assertJsonPath('database.ok', true)->assertJsonPath('redis.ok', null)
        ->assertJsonPath('scheduler.ok', false)->assertJsonPath('horizon.ok', null)
        ->assertJsonPath('routing.state', 'Profile unavailable')->assertJsonPath('host', null)
        ->assertJsonPath('hostConfigured', true)->assertDontSee('sensitive');
    Http::assertSentCount(1);
});

test('signing in from operations returns the moderator to the panel', function () {
    config(['moderation.oauth.client_id' => 'test-client', 'moderation.oauth.client_secret' => 'test-secret']);
    Http::fake([
        '*/oauth2/token' => Http::response(['access_token' => 'test-token']),
        '*/user/details.json' => Http::response(['user' => ['id' => 123, 'display_name' => 'Operator']]),
    ]);
    $this->get(route('operations.index'))->assertRedirect(route('login'));
    $this->withSession(['osm_oauth' => ['state' => 'abc', 'verifier' => 'test', 'expires_at' => now()->addMinute()->timestamp]])
        ->get(route('login.osm.callback', ['state' => 'abc', 'code' => 'test-code']))
        ->assertRedirect(route('operations.index'))->assertSessionMissing('url.intended');
});

test('the shared infrastructure uses available memory and omits missing CloudWatch series', function () {
    $this->freezeTime();
    $handler = new MockHandler([new Result(['MetricDataResults' => [
        ['Id' => 'memory', 'Values' => [66.666, 42], 'Timestamps' => [now(), now()->subMinute()], 'StatusCode' => 'Complete'],
        ['Id' => 'cpu', 'Values' => [], 'Timestamps' => [], 'StatusCode' => 'Complete'],
        ['Id' => 'graph', 'Values' => [12], 'Timestamps' => [now()], 'StatusCode' => 'PartialData'],
    ]]), new Result(['MetricDataResults' => []])]);
    config(['services.cloudwatch.shared_host' => 'test-instance']);
    $client = new CloudWatchClient(['version' => '2010-08-01', 'region' => 'us-east-1', 'credentials' => false, 'handler' => $handler]);
    $this->partialMock(OperationsAws::class)->shouldReceive('cloudWatch')->twice()->andReturn($client);
    $metrics = app(SharedHostMetrics::class);

    $data = $metrics->read();
    expect($data['memory'])->toMatchArray(['value' => 66.7, 'at' => now()->timestamp])
        ->and($data['memory']['series'])->toHaveCount(60)
        ->and(array_slice($data['memory']['series'], -3))->toBe([null, 42.0, 66.7])
        ->and($data)->toHaveCount(1);
    $this->travel(5)->seconds();
    expect($metrics->read())->toBe([]);
    $queries = collect($handler->getLastCommand()['MetricDataQueries'])->keyBy('Id');
    expect($queries['memory']['MetricStat']['Metric'])->toMatchArray([
        'Namespace' => 'DAF/Routing',
        'MetricName' => 'ServingMemoryUsedPercent',
        'Dimensions' => [['Name' => 'InstanceId', 'Value' => 'test-instance']],
    ]);
});

test('CloudWatch keeps the latest reading separate from the selected trend and scopes alarm history', function () {
    $this->travelTo(now()->startOfDay()->addHours(14)->addMinutes(35));
    config(['services.cloudwatch.shared_host' => 'test-instance']);
    $samples = new Result(['MetricDataResults' => [[
        'Id' => 'cpu', 'Values' => [70, 40, 10],
        'Timestamps' => [now(), now()->subMinute(), now()->subMinutes(8)], 'StatusCode' => 'Complete',
    ]]]);
    $handler = new MockHandler([
        $samples, $samples,
        new Result(['MetricAlarms' => []]),
        new Result(['AlarmHistoryItems' => []]),
    ]);
    $client = new CloudWatchClient(['version' => '2010-08-01', 'region' => 'us-east-1', 'credentials' => false, 'handler' => $handler]);
    $this->partialMock(OperationsAws::class)->shouldReceive('cloudWatch')->times(4)->andReturn($client);
    $metrics = app(SharedHostMetrics::class);
    expect($metrics->read(Timeframe::FifteenMinutes)['cpu']['series'])->toHaveCount(15);
    $cpu = $metrics->read(Timeframe::SixHours)['cpu'];
    expect($cpu['value'])->toBe(70.0)
        ->and($cpu['series'])->toHaveCount(60)
        ->and(array_slice($cpu['series'], -3))->toBe([null, 10.0, 55.0]);

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.alarms', ['timeframe' => 720]))->assertOk()
        ->assertJsonPath('current.total', 0)->assertJsonCount(0, 'history.items');
    expect($handler->getLastCommand()['StartDate']->getTimestamp())->toBe(now()->subHours(12)->timestamp);
});

test('alarms isolate DAF incidents and include recoveries without exposing AWS details', function () {
    $name = 'daf-infrastructure-shared-host-high-memory';
    $stamp = now()->subMinutes(5);
    $handler = new MockHandler([
        new Result(['MetricAlarms' => [
            ['AlarmName' => $name, 'StateValue' => 'ALARM', 'StateTransitionedTimestamp' => $stamp, 'StateReason' => 'private-diagnostic'],
            ['AlarmName' => 'private-alarm', 'StateValue' => 'ALARM'],
        ], 'NextToken' => 'second']),
        new Result(['MetricAlarms' => [
            ['AlarmName' => 'daf-infrastructure-osm-metrics-missing', 'StateValue' => 'INSUFFICIENT_DATA', 'StateUpdatedTimestamp' => $stamp],
            ['AlarmName' => 'daf-infrastructure-db', 'StateValue' => 'OK'],
        ]]),
        new Result(['AlarmHistoryItems' => [['AlarmName' => 'private-alarm']], 'NextToken' => 'next']),
        new Result(['AlarmHistoryItems' => [[
            'AlarmName' => 'daf-infrastructure-db', 'Timestamp' => $stamp,
            'HistoryData' => json_encode(['oldState' => ['stateValue' => 'ALARM'], 'newState' => ['stateValue' => 'OK', 'stateReason' => 'private-diagnostic']]),
        ]]]),
    ]);
    $client = new CloudWatchClient(['version' => '2010-08-01', 'region' => 'us-east-1', 'credentials' => false, 'handler' => $handler]);
    $this->partialMock(OperationsAws::class)->shouldReceive('cloudWatch')->twice()->andReturn($client);

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))->getJson(route('operations.alarms'))
        ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
        ->assertJsonPath('current.total', 3)->assertJsonCount(1, 'current.active')
        ->assertJsonPath('current.active.0.name', 'shared-host-high-memory')
        ->assertJsonPath('current.active.0.at', $stamp->timestamp)
        ->assertJsonCount(1, 'current.insufficient')->assertJsonCount(1, 'history.items')
        ->assertJsonPath('history.items.0.from', 'ALARM')->assertJsonPath('history.items.0.to', 'OK')
        ->assertDontSee('private-');
    expect($handler->getLastCommand()['HistoryItemType'])->toBe('StateUpdate');
});

test('missing alarm permissions never look like a healthy stack', function () {
    $client = new CloudWatchClient(['version' => '2010-08-01', 'region' => 'us-east-1', 'credentials' => false]);
    $error = new AwsException('private-error', $client->getCommand('DescribeAlarms'), ['code' => 'AccessDenied']);
    $this->partialMock(OperationsAws::class)->shouldReceive('cloudWatch')->twice()->andThrow($error);
    $this->actingAs(User::factory()->create(['osm_uid' => 123]))->getJson(route('operations.alarms'))->assertOk()
        ->assertJsonPath('current.error', 'denied')->assertJsonMissingPath('current.total')
        ->assertJsonPath('history.error', 'denied')->assertDontSee('private-error');
});

test('graph progress and ETA are independent of the deployed graph release', function () {
    $this->freezeTime();
    $old = '20261101T070000Z-us-v1';
    $active = '20261108T070000Z-us-v1';
    $parameters = new MockHandler([new Result(['Parameter' => ['Value' => 'releases/'.$old, 'LastModifiedDate' => now()->subDays(7)]])]);
    $objects = new MockHandler([
        new Result(['Body' => json_encode(['release_id' => $active, 'status' => 'building', 'instance_id' => 'private-instance', 'started_at' => now()->subHour()->toIso8601String()])]),
        new Result(['Body' => json_encode(['release_id' => $active, 'percent' => 20, 'phase' => 'import', 'elapsed_seconds' => 3600, 'updated_epoch' => now()->timestamp])]),
        new Result(['Body' => json_encode(['release_id' => $old, 'percent' => 100, 'phase' => 'complete', 'elapsed_seconds' => 14400, 'updated_epoch' => now()->subDays(7)->timestamp])]),
    ]);
    $aws = $this->partialMock(OperationsAws::class);
    $aws->shouldReceive('parameters')->once()->andReturn(new SsmClient(['region' => 'us-east-1', 'version' => 'latest', 'handler' => $parameters, 'credentials' => false]));
    $aws->shouldReceive('artifacts')->once()->andReturn(new S3Client(['region' => 'us-east-1', 'version' => 'latest', 'handler' => $objects, 'credentials' => false]));
    $this->actingAs(User::factory()->create(['osm_uid' => 123]))->getJson(route('operations.builder'))->assertOk()
        ->assertJsonPath('deployed.release', $old)->assertJsonPath('deployed.createdAt', strtotime('2026-11-01 07:00:00 UTC'))
        ->assertJsonPath('build.release', $active)->assertJsonPath('build.progress.percent', 20)
        ->assertJsonPath('build.estimate.at', now()->addHours(3)->timestamp)->assertJsonPath('build.estimate.basis', 'previous')
        ->assertDontSee('private-instance');
    expect($parameters->getLastCommand()['Name'])->toBe('/daf-routing/graph-artifact-prefix')
        ->and($objects->getLastCommand()['Key'])->toBe("operations/builds/{$old}/status.json");
});

test('corridor publishing is separate from completed graph builds and deployment', function (string $state, string $phase, string $report, ?int $verified) {
    $release = '20261220T070115Z-us-v1';
    $old = '20261206T070117Z-us-v1';
    $deployed = $state === 'deployed' ? $release : $old;
    $parameters = new MockHandler([new Result(['Parameter' => ['Value' => 'releases/'.$deployed, 'LastModifiedDate' => now()]])]);
    $objects = new MockHandler([
        new Result(['Body' => json_encode(['release_id' => $release, 'status' => $state])]),
        new Result(['Body' => json_encode(['release_id' => $release, 'percent' => 100, 'phase' => 'complete', 'elapsed_seconds' => 26760, 'updated_epoch' => now()->timestamp])]),
        new Result(['Body' => json_encode(['release' => $phase === 'mismatch' ? $old : $release, 'phase' => $phase === 'mismatch' ? 'published' : $phase, 'updated_at' => now()->toIso8601String()])]),
        new Result(['Body' => "private-log\n".$report, 'LastModified' => now()]),
    ]);
    $aws = $this->partialMock(OperationsAws::class);
    $aws->shouldReceive('parameters')->once()->andReturn(new SsmClient(['region' => 'us-east-1', 'version' => 'latest', 'handler' => $parameters, 'credentials' => false]));
    $aws->shouldReceive('artifacts')->once()->andReturn(new S3Client(['region' => 'us-east-1', 'version' => 'latest', 'handler' => $objects, 'credentials' => false]));
    $response = $this->actingAs(User::factory()->create(['osm_uid' => 123]))->getJson(route('operations.builder'))->assertOk()
        ->assertJsonPath('deployed.release', $deployed)
        ->assertJsonPath('build.release', $release)
        ->assertJsonPath('build.state', $state)
        ->assertJsonPath('build.progress.percent', 100)
        ->assertDontSee('private-log');
    $prefix = "experimental/road-corridors/{$release}/us";
    if ($phase === 'mismatch') {
        $response->assertJsonPath('build.corridor.error', 'unavailable');
    } else {
        $response->assertJsonPath('build.corridor.phase', $phase);
    }
    if ($phase === 'validating-publishing') {
        expect($objects->getLastCommand()['Key'])->toBe("{$prefix}/diagnostics/build.log")
            ->and($objects->getLastCommand()['Range'])->toBe('bytes=-16384');
        if ($verified === null) {
            $response->assertJsonPath('build.corridor.tiles.error', 'unavailable');
        } else {
            $response->assertJsonPath('build.corridor.tiles.verified', $verified)->assertJsonPath('build.corridor.tiles.total', 82453);
        }
    } else {
        expect($objects->getLastCommand()['Key'])->toBe("{$prefix}/build-status.json");
    }
})->with([
    ['built', 'validating-publishing', "PUBLISH_TILES verified=512 total=82453\nPUBLISH_TILES verified=80384 total=82453\n", 80384],
    ['built', 'validating-publishing', 'PUBLISH_TILES verified=42 total=0', null],
    ['deployment_failed', 'published', '', null],
    ['deploying', 'failed-exporting', '', null],
    ['deployed', 'published', '', null],
    ['built', 'mismatch', '', null],
]);

test('the builder suppresses misleading ETA for stale, mismatched and finished telemetry', function (string $state, int $age, bool $mismatch) {
    $active = '20261206T070117Z-us-v1';
    $objects = new MockHandler([
        new Result(['Body' => json_encode(['release_id' => $active, 'status' => $state])]),
        new Result(['Body' => json_encode(['release_id' => $mismatch ? 'different' : $active, 'percent' => 20, 'phase' => 'import', 'elapsed_seconds' => 3600, 'updated_epoch' => now()->subSeconds($age)->timestamp])]),
    ]);
    $aws = $this->partialMock(OperationsAws::class);
    $aws->shouldReceive('parameters')->once()->andThrow(new RuntimeException('private'));
    $aws->shouldReceive('artifacts')->once()->andReturn(new S3Client(['region' => 'us-east-1', 'version' => 'latest', 'handler' => $objects, 'credentials' => false]));
    $data = app(GraphBuild::class)->read();
    expect($data['deployed'])->toBe(['error' => 'unavailable'])
        ->and($data['build']['estimate'])->toBeNull()
        ->and($data['build']['stale'])->toBe($age > 180)
        ->and(isset($data['build']['progress']['error']))->toBe($mismatch);
})->with([['building', 300, false], ['building', 0, true], ['deployment_failed', 0, false], ['deployed', 0, false]]);

test('observed ORS availability ignores invalid routes, unrelated APIs and old samples', function () {
    config(['pulse.enabled' => true]);
    $pulse = app(Pulse::class);
    $this->freezeTime();
    $pulse->startRecording()->register([RoutingMetrics::class => true]);
    $url = 'https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson';
    Http::fake([
        $url => Http::sequence()->push([], 200)->push([], 400)->push([], 429)->push([], 503),
        'https://unrelated.test/*' => Http::response([], 500),
    ]);
    foreach (range(1, 4) as $i) {
        Http::post($url, ['private' => 'irrelevant']);
    }
    Http::get('https://unrelated.test/other');
    $pulse->ingest();
    $data = app(RoutingMetrics::class)->read();
    expect($data['available'])->toBe(1)->and($data['unavailable'])->toBe(2)
        ->and($data['buckets'][59])->toBe(100 / 3)->and($data['requests'])->toBe(0);
    $this->travel(61)->minutes();
    expect(app(RoutingMetrics::class)->read()['available'])->toBe(0);
});

test('a connection failure counts against ORS availability without retaining request data', function () {
    $this->freezeTime();
    config(['pulse.enabled' => true]);
    $pulse = app(Pulse::class)->startRecording()->register([RoutingMetrics::class => true]);
    Http::fake(['https://api.heigit.org/*' => Http::failedConnection()]);
    expect(fn () => Http::get('https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson?private-query'))
        ->toThrow(ConnectionException::class);
    $pulse->ingest();
    $data = app(RoutingMetrics::class)->read();
    expect($data['unavailable'])->toBe(1)->and($data['buckets'][59])->toBe(0.0);
    $this->assertDatabaseMissing('pulse_entries', ['type' => 'daf_routing']);
    $this->assertDatabaseHas('pulse_aggregates', ['type' => 'daf_routing', 'key' => 'unavailable']);
});

test('the dashboard supplement only grants alarm reads and graph metadata access', function () {
    $policy = json_decode(file_get_contents(base_path('infrastructure/aws/iam/daf-operations-read-policy.json')), true, flags: JSON_THROW_ON_ERROR);
    $statements = collect($policy['Statement'])->keyBy('Sid');
    expect($statements)->toHaveCount(3)
        ->and($statements->every('Effect', 'Allow'))->toBeTrue()
        ->and($statements['ReadOperationsAlarms']['Action'])->toBe(['cloudwatch:DescribeAlarms', 'cloudwatch:DescribeAlarmHistory'])
        ->and($statements['ReadOperationsAlarms']['Condition']['StringEquals']['aws:RequestedRegion'])->toBe('us-east-1')
        ->and($statements['ReadGraphBuildStatus']['Action'])->toBe('s3:GetObject')
        ->and($statements['ReadGraphBuildStatus']['Resource'])->toBe(array_map(fn ($key) => 'arn:aws:s3:::'.config('filesystems.disks.road-corridors.bucket').'/'.$key, ['operations/active-build.json', 'operations/builds/*/status.json', 'experimental/road-corridors/*/us/build-status.json', 'experimental/road-corridors/*/us/diagnostics/build.log']))
        ->and($statements['ReadDeployedGraphVersion']['Action'])->toBe('ssm:GetParameter')
        ->and($statements['ReadDeployedGraphVersion']['Resource'])->toMatch('/^arn:aws:ssm:us-east-1:\d{12}:parameter\/daf-routing\/graph-artifact-prefix$/');
});
