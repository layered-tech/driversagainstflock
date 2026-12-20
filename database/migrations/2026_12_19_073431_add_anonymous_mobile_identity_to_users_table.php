<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('password')->nullable()->change();
            $table->boolean('is_anonymous')->default(false);
            $table->string('app', 32)->nullable();
            $table->string('platform', 16)->nullable();
            $table->index(['is_anonymous', 'created_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('users')->whereNull('password')->update(['password' => '!']);

        Schema::table('users', function (Blueprint $table): void {
            $table->dropIndex(['is_anonymous', 'created_at']);
            $table->dropColumn(['is_anonymous', 'app', 'platform']);
            $table->string('password')->nullable(false)->change();
        });
    }
};
