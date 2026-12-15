<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// One database for every couple. Each invite and reply carries the wedding_id it belongs to.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('email')->unique();
            $table->string('password'); // bcrypt hash
            $table->boolean('is_owner')->default(false); // runs the whole site: sees every wedding, edits the sample
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('weddings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete(); // one invitation per account
            $table->string('slug', 80)->unique(); // wedding.com/<slug>
            $table->longText('content'); // everything the couple can edit, as JSON (see resources/content/starter.json)
            $table->boolean('is_sample')->default(false); // the one shown on the home page
            $table->boolean('published')->default(true);
            $table->boolean('suspended')->default(false); // switched off by the site owner
            $table->string('plan', 30)->default('free'); // for charging later
            $table->timestamps();
        });

        Schema::create('invites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wedding_id')->constrained()->cascadeOnDelete();
            $table->char('code', 8)->unique(); // the ?invite= part of a personal link
            $table->string('name', 100);
            $table->unsignedTinyInteger('seats');
            $table->dateTime('created_at', 3);
        });

        Schema::create('rsvps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wedding_id')->constrained()->cascadeOnDelete();
            // Unique: a guest with a link has one reply that their later answers overwrite.
            $table->foreignId('invite_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('guest_name', 100);
            $table->enum('attendance', ['yes', 'no']);
            $table->unsignedTinyInteger('guest_count');
            $table->string('phone', 30)->default('');
            $table->string('message', 500)->default('');
            $table->dateTime('created_at', 3); // UTC; the latest reply when a guest changes their answer
        });
    }

    public function down(): void
    {
        foreach (['rsvps', 'invites', 'weddings', 'password_reset_tokens', 'users'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
