<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('unmatched_requests', function (Blueprint $table) {
            $table->id();
            $table->timestamp('occurred_at')->index();
            $table->string('method', 12);
            $table->unsignedSmallInteger('status');
            $table->string('path', 64);
            $table->string('agent', 16);
            $table->string('source', 12);
            $table->boolean('probe');
            $table->string('log_file', 64);
            $table->unsignedBigInteger('log_offset');
            $table->unique(['log_file', 'log_offset']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('unmatched_requests');
    }
};
