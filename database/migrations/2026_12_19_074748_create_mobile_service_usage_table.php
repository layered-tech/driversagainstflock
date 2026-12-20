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
        Schema::create('mobile_service_usage', function (Blueprint $table): void {
            $table->id();
            $table->date('usage_date');
            $table->foreignId('user_id')->index()->constrained()->cascadeOnDelete();
            $table->string('service', 40);
            $table->unsignedBigInteger('requests');
            $table->unsignedBigInteger('errors');
            $table->unique(['usage_date', 'user_id', 'service']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('mobile_service_usage');
    }
};
