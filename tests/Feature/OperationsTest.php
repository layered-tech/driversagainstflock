<?php

use App\Models\ApiLog;
use App\Models\AreaAlertDelivery;
use App\Models\AreaSubscription;
use App\Models\ModerationProcess;
use App\Models\User;
use App\Services\Operations\CloudWatchAlarms;
use App\Services\Operations\GraphBuild;
use App\Services\Operations\OperationsAws;
use App\Services\Operations\RoutingMetrics;
use App\Services\Operations\SharedHostMetrics;
use Aws\CloudWatch\CloudWatchClient;
use Aws\Exception\AwsException;
use Aws\MockHandler;
use Aws\Result;
use Aws\S3\S3Client;
use Aws\Ssm\SsmClient;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Horizon\Contracts\JobRepository;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;
use Laravel\Horizon\Contracts\SupervisorRepository;
use Laravel\Pulse\Contracts\Storage;
use Laravel\Pulse\Pulse;

beforeEach(function (): void {
    config([
        'inertia.ssr.enabled' => false,
        'moderation.approved_osm_ids' => ['123'],
        'directions.provider' => 'graphhopper',
        'directions.graphhopper.circuit_breaker.store' => 'array',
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
})->with(['operations.index', 'operations.snapshot', 'operations.alarms', 'operations.builder']);

test('the operations page keeps readings out of navigation history', function () {
    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->get(route('operations.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('Operations')
            ->where('environment', 'testing')->missing('traffic')->where('tools.Horizon', null));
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
    $area = AreaSubscription::factory()->create(['alert_mode' => 'instant', 'name' => 'sensitive-area']);
    AreaSubscription::factory()->create(['alert_mode' => 'instant', 'created_at' => now()->subWeek()]);
    AreaSubscription::factory()->create(['alert_mode' => 'daily']);
    AreaSubscription::factory()->create(['alert_mode' => 'weekly']);
    AreaSubscription::factory()->create(['alert_mode' => 'off']);
    foreach ([now(), now()->subDays(2)] as $index => $when) {
        AreaAlertDelivery::create(['area_subscription_id' => $area->id, 'delivery_key' => 'sensitive-'.$index, 'payload' => ['sensitive-push'], 'status' => 'delivered', 'preference_version' => 1, 'created_at' => $when]);
    }
    ModerationProcess::create(['name' => 'rules', 'state' => 'failed', 'last_error' => 'sensitive-error']);
    Redis::shouldReceive('connection->ping')->andReturn(true);
    $this->mock(MasterSupervisorRepository::class)->shouldReceive('all')->andReturn([(object) ['status' => 'running']]);
    $this->mock(SupervisorRepository::class)->shouldReceive('all')->andReturn([(object) ['processes' => ['default' => 2]]]);
    $this->mock(JobRepository::class)->shouldReceive('countRecentlyFailed')->andReturn(3);
    Queue::shouldReceive('connection->pendingSize')->andReturn(4);

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.snapshot'))->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertJsonPath('database.ok', true)->assertJsonPath('redis.ok', true)
        ->assertJsonPath('horizon.workers', 2)->assertJsonPath('horizon.queues.moderation', 4)
        ->assertJsonPath('horizon.failed', 3)->assertJsonPath('scheduler.ok', true)
        ->assertJsonPath('routing.ok', true)->assertJsonPath('osm.nodes', 0)
        ->assertJsonPath('traffic.minutes.59.requests', 2)->assertJsonPath('traffic.minutes.59.duration', 148)
        ->assertJsonPath('traffic.minutes.59.serverErrors', 1)->assertJsonPath('traffic.minutes.0.clientErrors', 1)
        ->assertJsonPath('traffic.minutes.0.serverErrors', 0)->assertJsonCount(60, 'traffic.minutes')
        ->assertJsonFragment(['label' => 'Areas'])->assertJsonPath('hostConfigured', false)
        ->assertJsonPath('areaSubscriptions.total', 5)
        ->assertJsonPath('areaSubscriptions.byMode', ['instant' => 2, 'daily' => 1, 'weekly' => 1, 'off' => 1])
        ->assertJsonPath('alerts.delivered', 1)->assertJsonPath('moderation.0.name', 'rules')
        ->assertJsonPath('appHost.cpu', 42)->assertJsonPath('appHost.memory', 30)->assertJsonPath('appHost.disk', 50)
        ->assertDontSee('sensitive')->assertDontSee('481/cameras')->assertDontSee('secret-data')->assertDontSee('private-token');
    Http::assertSentCount(1);
});

test('dependency failures leave independent checks visible and never leak errors', function () {
    Redis::shouldReceive('connection')->andThrow(new RuntimeException('sensitive connection details'));
    $this->mock(MasterSupervisorRepository::class)->shouldReceive('all')->andThrow(new RuntimeException('sensitive connection details'));
    Cache::put('operations:scheduler', now()->subMinutes(3)->timestamp);
    Cache::put('directions:graphhopper:open', true);
    config(['services.cloudwatch.shared_host' => 'sensitive-instance']);
    $this->mock(SharedHostMetrics::class)->shouldReceive('read')->andThrow(new RuntimeException('sensitive connection details'));

    $this->actingAs(User::factory()->create(['osm_uid' => 123]))
        ->getJson(route('operations.snapshot'))->assertOk()
        ->assertJsonPath('database.ok', true)->assertJsonPath('redis.ok', null)
        ->assertJsonPath('scheduler.ok', false)->assertJsonPath('horizon.ok', null)
        ->assertJsonPath('areaSubscriptions.total', 0)
        ->assertJsonPath('areaSubscriptions.byMode', ['instant' => 0, 'daily' => 0, 'weekly' => 0, 'off' => 0])
        ->assertJsonPath('routing.state', 'Fallback active')->assertJsonPath('host', null)
        ->assertJsonPath('hostConfigured', true)->assertDontSee('sensitive');
    Http::assertNothingSent();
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
    ]])]);
    config(['services.cloudwatch.shared_host' => 'test-instance']);
    $client = new CloudWatchClient(['version' => '2010-08-01', 'region' => 'us-east-1', 'credentials' => false, 'handler' => $handler]);
    $this->partialMock(OperationsAws::class)->shouldReceive('cloudWatch')->once()->andReturn($client);
    $metrics = app(SharedHostMetrics::class);

    expect($metrics->read())->toBe(['memory' => ['value' => 66.7, 'at' => now()->timestamp]])
        ->and($metrics->read())->toHaveCount(1);
    $queries = collect($handler->getLastCommand()['MetricDataQueries'])->keyBy('Id');
    expect($queries['memory']['MetricStat']['Metric'])->toMatchArray([
        'Namespace' => 'DAF/Routing',
        'MetricName' => 'ServingMemoryUsedPercent',
        'Dimensions' => [['Name' => 'InstanceId', 'Value' => 'test-instance']],
    ]);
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
    expect(app(CloudWatchAlarms::class)->read()['current']['total'])->toBe(3)
        ->and($handler->getLastCommand()['HistoryItemType'])->toBe('StateUpdate');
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
        ->and($data['minutes'][59])->toBe(33)->and($data['requests'])->toBe(0);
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
    expect($data['unavailable'])->toBe(1)->and($data['minutes'][59])->toBe(0);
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
        ->and($statements['ReadGraphBuildStatus']['Resource'])->toBe(array_map(fn ($key) => 'arn:aws:s3:::'.config('filesystems.disks.road-corridors.bucket').'/'.$key, ['operations/active-build.json', 'operations/builds/*/status.json']))
        ->and($statements['ReadDeployedGraphVersion']['Action'])->toBe('ssm:GetParameter')
        ->and($statements['ReadDeployedGraphVersion']['Resource'])->toMatch('/^arn:aws:ssm:us-east-1:\d{12}:parameter\/daf-routing\/graph-artifact-prefix$/');
});
