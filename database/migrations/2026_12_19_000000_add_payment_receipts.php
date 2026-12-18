<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Payments sent to the owner's own Maya QR: the couple upload a receipt, and the owner approves or declines it. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            // status can now also be "review" (waiting for the owner) or "declined"
            $table->string('receipt', 60)->nullable(); // file name in the private receipts folder
            $table->string('reference', 60)->default('');
            $table->string('note', 200)->default(''); // why it was declined
        });
    }

    public function down(): void
    {
        Schema::table('payments', fn (Blueprint $table) => $table->dropColumn(['receipt', 'reference', 'note']));
    }
};