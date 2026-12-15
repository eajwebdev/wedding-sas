<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Wedding;
use App\Support\WeddingContent;
use Illuminate\Database\Seeder;

/**
 * Creates the site owner's account from OWNER_EMAIL / OWNER_PASSWORD in .env, with the home-page sample as its invitation.
 * Run it again after changing the password in .env; edits made to the sample are kept.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $email = strtolower(trim((string) config('wedding.owner_email')));
        $password = (string) config('wedding.owner_password');
        if ($email === '' || $password === '') {
            $this->command?->warn('OWNER_EMAIL / OWNER_PASSWORD are empty in .env, so no owner account was created.');

            return;
        }
        $user = User::firstOrNew(['email' => $email]);
        $user->forceFill(['name' => $user->name ?? 'Site owner', 'password' => $password, 'is_owner' => true])->save();
        if (! Wedding::sample() && ! $user->wedding) {
            $user->wedding()->create(['slug' => 'sample', 'is_sample' => true, 'content' => WeddingContent::clean(WeddingContent::sample())]);
        }
        $this->command?->info("Owner account \"{$email}\" is ready.");
    }
}
