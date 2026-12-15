<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('google_id', 64)->nullable()->unique();
            $table->string('phone', 30)->default('');
            $table->string('address', 255)->default('');
            $table->string('password')->nullable()->change(); // Google accounts have none
        });

        Schema::table('weddings', function (Blueprint $table) {
            $table->timestamp('trial_ends_at')->nullable()->index(); // unpaid invitations are deleted after this
            $table->timestamp('paid_at')->nullable();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wedding_id')->constrained()->cascadeOnDelete();
            $table->string('intent_id', 80)->nullable()->unique(); // PayMongo pi_...; empty when the owner marked it paid by hand
            $table->unsignedInteger('amount'); // centavos
            $table->string('status', 20)->default('pending'); // pending or paid
            $table->mediumText('qr_image')->nullable();
            $table->string('test_url', 500)->nullable(); // PayMongo test mode only
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });

        Schema::create('settings', function (Blueprint $table) {
            $table->string('key', 50)->primary();
            $table->string('value');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
        Schema::dropIfExists('payments');
        Schema::table('weddings', function (Blueprint $table) {
            $table->dropIndex(['trial_ends_at']);
            $table->dropColumn(['trial_ends_at', 'paid_at']);
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['google_id']);
            $table->dropColumn(['google_id', 'phone', 'address']);
        });
    }
};
