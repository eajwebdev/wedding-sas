<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Text chat between each couple and the site owner: one conversation per invitation. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wedding_id')->constrained()->cascadeOnDelete();
            $table->boolean('from_owner')->default(false);
            $table->text('body');
            $table->timestamp('read_at')->nullable(); // when the other side saw it
            $table->timestamp('created_at')->nullable();
            $table->index(['wedding_id', 'id']);
            $table->index(['from_owner', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
    }
};
