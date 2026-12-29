<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** One account can hold several events, such as a wedding and a debut, each paid for on its own. */
return new class extends Migration
{
    public function up(): void
    {
        // The ordinary index comes first: MySQL refuses to drop the unique one while the foreign key has nothing else to use.
        Schema::table('weddings', fn (Blueprint $table) => $table->index('user_id'));
        Schema::table('weddings', fn (Blueprint $table) => $table->dropUnique('weddings_user_id_unique'));
    }

    public function down(): void
    {
        if (DB::table('weddings')->groupBy('user_id')->havingRaw('count(*) > 1')->select('user_id')->exists()) {
            throw new RuntimeException('Some accounts have more than one event, so this cannot be undone without deleting events.');
        }
        Schema::table('weddings', fn (Blueprint $table) => $table->unique('user_id'));
        Schema::table('weddings', fn (Blueprint $table) => $table->dropIndex(['user_id']));
    }
};
