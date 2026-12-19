<?php

use App\Models\User;
use App\Services\Operations\MobileUsage;
use Illuminate\Support\Facades\DB;

beforeEach(function (): void {
    config(['moderation.approved_osm_ids' => ['123']]);
    $this->actingAs(User::factory()->create(['osm_uid' => 123]));
    $this->freezeSecond();
    $this->day = now('UTC')->toDateString();
    $this->usage = app(MobileUsage::class);
});

it('shows actual mobile usage for an approved moderator without identifiers from profiles or logs', function (): void {
    $daf = User::factory()->create(['is_anonymous' => true, 'app' => 'driversagainstflock', 'platform' => 'ios']);
    $navigator = User::factory()->create(['is_anonymous' => true, 'app' => 'navigator', 'platform' => 'android']);
    $yesterday = now('UTC')->subDay()->toDateString();
    $this->usage->record($yesterday, $daf->id, 'api/search', 200);
    $this->usage->record($this->day, $daf->id, 'api/directions', 200);
    $this->usage->record($this->day, $daf->id, 'api/v1/directions', 503);
    $this->usage->record($this->day, $daf->id, 'api/place/{placeId}', 200);
    $this->usage->record($this->day, $navigator->id, 'api/v1/directions', 429);

    $report = $this->getJson(route('operations.mobile-usage'))->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertJsonPath('date', $this->day)
        ->assertJsonPath('totals.users', 2)->assertJsonPath('totals.requests', 4)->assertJsonPath('totals.errors', 2)
        ->assertJsonCount(2, 'services')->assertJsonPath('services.0.key', 'directions')
        ->assertJsonPath('services.0.requests', 3)->assertJsonPath('services.0.users', 2)
        ->assertJsonPath('services.1.key', 'place-details')
        ->assertJsonPath('users.0', [
            'id' => $daf->id, 'app' => 'driversagainstflock', 'platform' => 'ios', 'requests' => 3, 'errors' => 1,
        ])->assertDontSee($daf->email)->assertDontSee($navigator->name);
    expect($report->getContent())->not->toContain('placeId', 'user_id', 'token', 'ip_address');

    $this->getJson(route('operations.mobile-usage', ['date' => $yesterday]))->assertOk()
        ->assertJsonPath('totals.requests', 1)->assertJsonPath('services.0.key', 'search');
    $this->getJson(route('operations.mobile-usage', ['app' => 'navigator']))->assertOk()
        ->assertJsonPath('totals.users', 1)->assertJsonPath('users.0.id', $navigator->id);
    $this->getJson(route('operations.mobile-usage', ['user_id' => $daf->id]))->assertOk()
        ->assertJsonCount(2, 'services')->assertJsonPath('totals.requests', 3);
    $this->getJson(route('operations.mobile-usage', ['service' => 'directions', 'user_id' => $daf->id]))->assertOk()
        ->assertJsonPath('totals.requests', 2)->assertJsonPath('users.0.requests', 2)->assertJsonPath('totals.errors', 1);
    $this->getJson(route('operations.mobile-usage', ['service' => 'markers']))->assertOk()
        ->assertJsonPath('totals.requests', 0)->assertJsonCount(0, 'users');
});

it('paginates users deterministically without truncating daily totals', function (): void {
    $users = User::factory(11)->create(['is_anonymous' => true, 'app' => 'navigator', 'platform' => 'android']);
    foreach ($users as $user) {
        $this->usage->record($this->day, $user->id, 'api/markers', 200);
    }

    $this->getJson(route('operations.mobile-usage'))->assertOk()->assertJsonCount(10, 'users')
        ->assertJsonPath('pages', 2)->assertJsonPath('totals.users', 11)->assertJsonPath('users.0.id', $users->first()->id);
    $this->getJson(route('operations.mobile-usage', ['page' => 2]))->assertOk()->assertJsonCount(1, 'users')
        ->assertJsonPath('users.0.id', $users->last()->id)->assertJsonPath('totals.requests', 11);
});

it('bounds filter inputs and limits results to retained UTC dates', function (): void {
    $this->getJson(route('operations.mobile-usage', [
        'date' => now('UTC')->addDay()->toDateString(), 'page' => -5, 'user_id' => 'test', 'app' => 'unknown', 'service' => 'api/place/private',
    ]))->assertUnprocessable()->assertJsonValidationErrors(['date', 'page', 'user_id', 'app', 'service']);
    $expired = now('UTC')->subDays(90)->toDateString();
    $this->getJson(route('operations.mobile-usage', ['date' => $expired]))->assertUnprocessable();
    $user = User::factory()->create(['is_anonymous' => true]);
    $this->usage->record($expired, $user->id, 'api/markers', 200);
    $this->usage->record(MobileUsage::earliestDay(), $user->id, 'api/markers', 200);
    expect($this->usage->prune())->toBe(1)
        ->and(DB::table('mobile_service_usage')->sole()->usage_date)->toBe(MobileUsage::earliestDay());
    $user->delete();
    $this->assertDatabaseCount('mobile_service_usage', 0);
});
