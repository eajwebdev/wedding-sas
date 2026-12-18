<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Website visits for the owner's "Visitors" tab: one row per browser, per page kind, per day (Philippine time).
 * `visitor` is a random id kept in a cookie, not an IP address or anything else that says who the person is.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visits', function (Blueprint $table) {
            $table->id();
            $table->date('day');
            $table->string('visitor', 40);
            $table->string('page', 16);   // home, create, login, invitation
            $table->string('source', 24); // facebook, instagram, google, direct, ... (how this browser first came that day)
            $table->timestamp('created_at')->nullable();
            $table->unique(['day', 'visitor', 'page']);
            $table->index(['visitor']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visits');
    }
};
