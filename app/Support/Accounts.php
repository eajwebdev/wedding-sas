<?php

namespace App\Support;

use App\Models\User;
use App\Models\Wedding;
use Illuminate\Support\Facades\DB;

/** Removes a couple from the system completely. Used by the owner's Delete button and by the clean-up of unpaid trials. */
class Accounts
{
    /**
     * Deletes the account and everything that belongs to it: the wedding, guest links, replies, payments and receipts,
     * chat messages, password-reset links and sign-in sessions, then every uploaded file (photos, music, logos, receipts).
     * `$still` runs inside the transaction with the wedding row locked; returning false there keeps everything.
     */
    public static function erase(Wedding $wedding, ?callable $still = null): bool
    {
        $user = $wedding->user;
        if (! $user || $user->is_owner || $wedding->is_sample) {
            return false;
        }
        $done = DB::transaction(function () use ($wedding, $user, $still) {
            Wedding::whereKey($wedding->id)->lockForUpdate()->first();
            if ($still && ! $still()) {
                return false;
            }
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            if (config('session.driver') === 'database') {
                DB::table(config('session.table', 'sessions'))->where('user_id', $user->id)->delete(); // signs them out everywhere
            }
            // Deleted one by one, not left to the database alone, so nothing is kept even where foreign keys are off.
            foreach (['messages', 'payments', 'rsvps', 'invites'] as $table) {
                DB::table($table)->where('wedding_id', $wedding->id)->delete();
            }
            Wedding::whereKey($wedding->id)->delete();
            User::whereKey($user->id)->delete();

            return true;
        });
        if ($done) {
            Uploads::deleteAll($wedding->id);
        }

        return $done;
    }
}
