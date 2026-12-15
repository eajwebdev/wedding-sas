<?php

namespace App\Support;

use App\Models\Payment;
use App\Models\Wedding;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The one-time payment. Until it is paid, guests see the first half of an invitation; when the trial ends it is deleted.
 * The lock is on whenever there is a price. Deletion also needs PayMongo connected, so nobody is deleted without a way to pay.
 */
class Billing
{
    public const MAX_PRICE = 100000;

    private static function setting(string $key, int $default): int
    {
        return (int) (DB::table('settings')->where('key', $key)->value('value') ?? $default);
    }

    public static function save(int $price, int $days): void
    {
        DB::table('settings')->upsert([['key' => 'price', 'value' => $price], ['key' => 'trial_days', 'value' => $days]], ['key'], ['value']);
    }

    /** Whole pesos. 0 means invitations are free. */
    public static function price(): int
    {
        return self::setting('price', (int) config('wedding.price'));
    }

    public static function trialDays(): int
    {
        return self::setting('trial_days', (int) config('wedding.trial_days'));
    }

    /** "live", "test" or "" when no key is set. */
    public static function mode(): string
    {
        $key = (string) config('services.paymongo.secret');

        return $key === '' ? '' : (str_starts_with($key, 'sk_live_') ? 'live' : 'test');
    }

    /** Couples can pay online, and unpaid invitations are deleted when their trial ends. */
    public static function enabled(): bool
    {
        return self::mode() !== '' && self::price() > 0;
    }

    /** Unpaid, so the second half is locked. The clock starts at sign-up, or now for invitations made before PayMongo was connected. */
    public static function onTrial(Wedding $wedding): bool
    {
        if ($wedding->paid_at || $wedding->is_sample || self::price() <= 0 || $wedding->user->is_owner) {
            return false;
        }
        if (self::enabled() && ! $wedding->trial_ends_at) {
            $wedding->update(['trial_ends_at' => now()->addDays(self::trialDays())]);
        }

        return true;
    }

    /** What the pages need to show about the lock, or null when there is none. `endsAt` is null while nothing will be deleted. */
    public static function trial(Wedding $wedding): ?array
    {
        return self::onTrial($wedding) ? ['endsAt' => self::enabled() ? $wedding->trial_ends_at->toIso8601String() : null, 'price' => self::price()] : null;
    }

    /** The sections guests may open during the trial: the first half of those switched on. */
    public static function openSections(array $content): array
    {
        $on = array_values(array_filter($content['sections'], fn ($s) => $s['on']));

        return array_slice($on, 0, (int) ceil(count($on) / 2));
    }

    /** The invitation with its second half taken out, so it never reaches the browser. */
    public static function firstHalf(array $content): array
    {
        $content['sections'] = self::openSections($content);
        $open = array_column($content['sections'], 'id');
        foreach (['story' => 'chapters', 'program' => 'program', 'notes' => 'faq'] as $section => $list) {
            if (! in_array($section, $open, true)) {
                $content[$list] = [];
            }
        }
        foreach (['motif', 'gifts'] as $section) {
            if (! in_array($section, $open, true)) {
                $content[$section] = array_map(fn ($v) => is_array($v) ? [] : '', $content[$section]);
            }
        }

        $backdrops = array_values(array_filter($content['photos'], fn ($p) => $p['backdrop'] ?? false));
        if ($backdrops && ! in_array('gallery', $open, true)) {
            $content['photos'] = $backdrops; // the other photos belong to the locked gallery
        }

        return $content;
    }

    /** A QR code for this wedding; one that is still good is reused, so reloading doesn't create more. */
    public static function qr(Wedding $wedding): Payment
    {
        $amount = self::price() * 100;
        $open = $wedding->payments()->where('status', 'pending')->where('amount', $amount)->where('expires_at', '>', now()->addMinutes(3))->latest('id')->first();
        if ($open) {
            return $open;
        }
        $qr = PayMongo::createQr($amount, "Wedding invitation: {$wedding->slug}");

        return $wedding->payments()->create(['intent_id' => $qr['id'], 'amount' => $amount, 'qr_image' => $qr['image'],
            'test_url' => $qr['test_url'], 'expires_at' => now()->addSeconds(PayMongo::QR_SECONDS)]);
    }

    /** Asks PayMongo whether a payment went through, and unlocks the invitation if so. Throws when PayMongo can't be reached. */
    public static function confirm(Payment $payment): bool
    {
        if ($payment->status !== 'paid' && PayMongo::isPaid($payment->intent_id, $payment->amount)) {
            self::markPaid($payment);
        }

        return $payment->status === 'paid';
    }

    public static function markPaid(Payment $payment): void
    {
        DB::transaction(function () use ($payment) {
            $payment->update(['status' => 'paid', 'paid_at' => now(), 'qr_image' => null, 'test_url' => null]);
            Wedding::whereKey($payment->wedding_id)->whereNull('paid_at')->update(['paid_at' => now(), 'plan' => 'paid']);
        });
    }

    /** Deletes every invitation whose trial ended unpaid: the account, guests, replies, and the upload folder. Returns how many. */
    public static function purgeUnpaid(): int
    {
        if (! self::enabled()) {
            return 0;
        }
        $deleted = 0;
        $due = Wedding::with('user')->whereNull('paid_at')->where('is_sample', false)->where('trial_ends_at', '<=', now())->limit(50)->get();
        foreach ($due as $wedding) {
            try {
                $deleted += self::deleteUnpaid($wedding) ? 1 : 0;
            } catch (\Throwable $e) {
                report($e); // usually PayMongo not answering: keep the invitation and try again next time
            }
        }

        return $deleted;
    }

    private static function deleteUnpaid(Wedding $wedding): bool
    {
        if ($wedding->user->is_owner) {
            return false;
        }
        foreach ($wedding->payments()->where('status', 'pending')->get() as $payment) {
            // Never delete someone who has paid, or whose QR code can still be paid.
            if (self::confirm($payment) || $payment->expires_at->copy()->addMinutes(30)->isFuture()) {
                return false;
            }
        }
        $done = DB::transaction(function () use ($wedding) {
            $still = Wedding::whereKey($wedding->id)->whereNull('paid_at')->where('trial_ends_at', '<=', now())->lockForUpdate()->exists();
            if (! $still) {
                return false;
            }
            DB::table('password_reset_tokens')->where('email', $wedding->user->email)->delete();
            $wedding->user->delete(); // the database removes their wedding, invites, replies and payments with it

            return true;
        });
        if ($done) {
            Uploads::deleteAll($wedding->id);
        }

        return $done;
    }

    /** Cleans up after a page has been sent, at most every 10 minutes, so it also works on hosting without a cron job. */
    public static function purgeSoon(): void
    {
        if (Cache::add('purge-unpaid', 1, 600)) {
            app()->terminating(fn () => self::purgeUnpaid());
        }
    }
}
