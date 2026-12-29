<?php

namespace App\Support;

use App\Models\User;
use App\Models\Wedding;
use Illuminate\Support\Facades\DB;

/** Removes an event from the system completely, and its account when it has no other. Used by the owner's Delete button and by the clean-up of unpaid trials. */
class Accounts
{
    /**
     * Deletes the event and everything that belongs to it: guest links, replies, payments and receipts, chat messages and
     * every uploaded file (photos, music, logos, receipts). The customer's other events are never touched. Only when this
     * was their last one does the account go too, with its password-reset links and sign-in sessions.
     * `$still` runs inside the transaction with the event's row locked; returning false there keeps everything.
     */
    public static function erase(Wedding $wedding, ?callable $still = null): bool
    {
        $user = $wedding->user;
        if (! $user || $user->is_owner || $wedding->is_sample) {
            return false;
        }
        $done = DB::transaction(function () use ($wedding, $user, $still) {
            // The account first, always in this order: two of its events deleted at once, or one deleted while another is
            // being added, then happen one after the other.
            User::whereKey($user->id)->lockForUpdate()->first();
            Wedding::whereKey($wedding->id)->lockForUpdate()->first();
            if ($still && ! $still()) {
                return false;
            }
            // Deleted one by one, not left to the database alone, so nothing is kept even where foreign keys are off.
            foreach (['messages', 'payments', 'rsvps', 'invites'] as $table) {
                DB::table($table)->where('wedding_id', $wedding->id)->delete();
            }
            Wedding::whereKey($wedding->id)->delete();
            if (Wedding::where('user_id', $user->id)->lockForUpdate()->exists()) {
                return true; // the account stays for its other events
            }
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            if (config('session.driver') === 'database') {
                DB::table(config('session.table', 'sessions'))->where('user_id', $user->id)->delete(); // signs them out everywhere
            }
            User::whereKey($user->id)->delete();

            return true;
        });
        if ($done) {
            Uploads::deleteAll($wedding->id);
        }

        return $done;
    }
}
