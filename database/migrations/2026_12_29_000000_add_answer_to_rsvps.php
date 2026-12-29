<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The guest's answer to the host's own RSVP question (allergies, shirt size, boy or girl). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rsvps', function (Blueprint $table) {
            $table->string('answer', 200)->default('')->after('message');
        });
    }

    public function down(): void
    {
        Schema::table('rsvps', fn (Blueprint $table) => $table->dropColumn('answer'));
    }
};
