<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Each chat message carries an id made by the sender's browser. When a phone loses the connection after the server saved
 * a message, sending it again returns the saved one instead of a duplicate.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            $table->string('client_id', 40)->nullable();
            $table->unique(['wedding_id', 'client_id']);
        });
    }

    public function down(): void
    {
        Schema::table('messages', function (Blueprint $table) {
            $table->dropUnique(['wedding_id', 'client_id']);
            $table->dropColumn('client_id');
        });
    }
};
