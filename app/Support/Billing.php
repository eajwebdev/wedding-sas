<?php

namespace App\Support;

use App\Models\Payment;
use App\Models\Wedding;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The one-time payment. Every kind of event has its own price and its own promo. Until it is paid, guests see the whole invitation under a bar and reminders to pay, and the couple
 * sees every reply; when the trial ends it is deleted. The reminders are on whenever there is a price. Deletion also
 * needs PayMongo connected, so nobody is deleted without a way to pay.
 */
class Billing
{
    public const MAX_PRICE = 100000;

    /** A sale ends at the end of its last day, Philippine time. */
    public const SALE_ZONE = 'Asia/Manila';

    /** All settings, read once per request: a list of many couples asks for the price again for each of them. */
    private static ?array $settings = null;

    private static function text(string $key): ?string
    {
        self::$settings ??= DB::table('settings')->pluck('value', 'key')->all();

        return self::$settings[$key] ?? null;
    }

    /** Read the settings again; put() does this by itself. */
    public static function forget(): void
    {
        self::$settings = null;
    }

    private static function setting(string $key, int $default): int
    {
        return (int) (self::text($key) ?? $default);
    }

    private static function put(array $values): void
    {
        self::forget();
        DB::table('settings')->upsert(array_map(fn ($k, $v) => ['key' => $k, 'value' => (string) $v], array_keys($values), $values), ['key'], ['value']);
    }

    /**
     * Prices by kind of event: ['debut' => ['price' => 3499, 'salePrice' => 1299, 'saleName' => 'New Year Promo', 'saleEnds' => '2027-01-31']].
     * Kinds left out keep theirs. A promo runs until the end of its last day; a promo price of 0 or an empty date means none.
     */
    public static function savePrices(array $prices, int $days): void
    {
        $values = ['trial_days' => $days];
        foreach ($prices as $event => $p) {
            $values += ["price:{$event}" => $p['price'], "sale_price:{$event}" => $p['salePrice'] ?? 0,
                "sale_name:{$event}" => $p['saleName'] ?? '', "sale_ends:{$event}" => $p['saleEnds'] ?? ''];
        }
        self::put($values);
    }

    /** What the owner's price form shows for one kind of event, a promo that has ended included. */
    public static function priceForm(string $event): array
    {
        [$price, $name, $ends] = self::promo($event);

        return ['price' => self::regularPrice($event), 'salePrice' => $price, 'saleName' => $name, 'saleEnds' => $ends, 'saleOn' => self::sale($event) !== null];
    }

    /** The kind of event this is, which decides its price. */
    public static function eventOf(Wedding $wedding): string
    {
        return Events::valid($wedding->content['event'] ?? null);
    }

    /** The usual price of this kind of event in whole pesos. 0 means it is free. */
    public static function regularPrice(string $event): int
    {
        return self::setting("price:{$event}", (int) config('wedding.price'));
    }

    /** The promo as the owner saved it, or the one every event starts with. @return array{int, string, string} */
    private static function promo(string $event): array
    {
        $start = config('wedding.promo');

        return [self::setting("sale_price:{$event}", $start['price']), self::text("sale_name:{$event}") ?? $start['name'], self::text("sale_ends:{$event}") ?? $start['ends']];
    }

    /** The promo running now for this kind of event: its price, name and last moment. Null when there is none, or it has ended. */
    public static function sale(string $event): ?array
    {
        [$price, $name, $ends] = self::promo($event);
        if ($price <= 0 || $price >= self::regularPrice($event) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $ends)) {
            return null;
        }
        $last = CarbonImmutable::parse($ends, self::SALE_ZONE)->endOfDay();

        return $last->isPast() ? null : ['price' => $price, 'name' => $name ?: 'Promo', 'endsAt' => $last];
    }

    /** What a customer pays today for this kind of event, in whole pesos: the promo price while a promo runs. */
    public static function price(string $event): int
    {
        return self::sale($event)['price'] ?? self::regularPrice($event);
    }

    /** The price as customers are told it: today's price, the usual one, and the sale if there is one. Null when free. */
    public static function offer(string $event): ?array
    {
        if (self::price($event) <= 0) {
            return null;
        }
        $sale = self::sale($event);

        return ['price' => self::price($event), 'regular' => self::regularPrice($event),
            'sale' => $sale ? ['name' => $sale['name'], 'endsAt' => $sale['endsAt']->toIso8601String()] : null];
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

    /** The owner's own Maya QR code, where couples send the payment. Replace the picture to change it; null when there is none. */
    public static function mayaQr(): ?string
    {
        $file = public_path('images/maya-qr.jpg');

        return is_file($file) ? '/images/maya-qr.jpg?v='.filemtime($file) : null;
    }

    /** The couple's latest receipt and what the owner decided. Null when none was sent. */
    public static function receipt(Wedding $wedding): ?array
    {
        $payment = $wedding->payments()->whereNotNull('receipt')->latest('id')->first();

        return $payment ? ['id' => $payment->id, 'status' => $payment->status, 'amount' => $payment->amount / 100, 'reference' => $payment->reference,
            'note' => $payment->note, 'sentAt' => $payment->created_at->toIso8601String()] : null;
    }

    /** Invitations waiting for the owner to check a receipt. */
    public static function toReview(): int
    {
        return Payment::where('status', 'review')->whereHas('wedding', fn ($q) => $q->whereNull('paid_at'))->count();
    }

    /** Couples can pay with PayMongo, and unpaid invitations are deleted when their trial ends. */
    public static function enabled(string $event): bool
    {
        return self::mode() !== '' && self::price($event) > 0;
    }

    /**
     * The kind of event sets the price, so once it is paid (or a receipt or QR code for it is still open) it can't be
     * changed to a kind that costs more: that would be paying the cheaper price for the dearer one.
     */
    public static function costsMore(Wedding $wedding, string $to): bool
    {
        return self::price($to) > self::price(self::eventOf($wedding)) && ($wedding->paid_at || $wedding->payments()
            ->where(fn ($q) => $q->where('status', 'review')->orWhere(fn ($q) => $q->where('status', 'pending')->where('expires_at', '>', now())))->exists());
    }

    /** Unpaid, so guests see reminders and replies are hidden from the couple. The clock starts at sign-up, or now for invitations made before PayMongo was connected. */
    public static function onTrial(Wedding $wedding): bool
    {
        $event = self::eventOf($wedding);
        if ($wedding->paid_at || $wedding->is_sample || self::price($event) <= 0 || $wedding->user->is_owner) {
            return false;
        }
        if (self::enabled($event) && ! $wedding->trial_ends_at) {
            $wedding->update(['trial_ends_at' => now()->addDays(self::trialDays())]);
        }

        return true;
    }

    /** What the pages need to show about the lock, or null when there is none. `endsAt` is null while nothing will be deleted. */
    public static function trial(Wedding $wedding): ?array
    {
        $event = self::eventOf($wedding);

        return self::onTrial($wedding) ? ['endsAt' => self::enabled($event) ? $wedding->trial_ends_at->toIso8601String() : null, ...self::offer($event)] : null;
    }

    /** A QR code for this wedding; one that is still good is reused, so reloading doesn't create more. */
    public static function qr(Wedding $wedding): Payment
    {
        $amount = self::price(self::eventOf($wedding)) * 100;
        $open = $wedding->payments()->where('status', 'pending')->where('amount', $amount)->where('expires_at', '>', now()->addMinutes(3))->latest('id')->first();
        if ($open) {
            return $open;
        }
        $qr = PayMongo::createQr($amount, "Invitation: {$wedding->slug}");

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

    /** Deletes every invitation whose trial ended unpaid, with its guests, replies and upload folder (and the account, if it has no other event). Returns how many. */
    public static function purgeUnpaid(): int
    {
        if (self::mode() === '') {
            return 0;
        }
        $deleted = $checked = 0;
        $due = Wedding::with('user')->whereNull('paid_at')->where('is_sample', false)->where('trial_ends_at', '<=', now())->lazyById(50);
        foreach ($due as $wedding) {
            if (! self::enabled(self::eventOf($wedding))) {
                continue; // this kind of event is free
            }
            if (++$checked > 50) {
                break; // the rest next time
            }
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
        if ($wedding->payments()->where('status', 'review')->exists()) {
            return false; // they sent a receipt; the owner decides first
        }
        foreach ($wedding->payments()->where('status', 'pending')->get() as $payment) {
            // Never delete someone who has paid, or whose QR code can still be paid.
            if (self::confirm($payment) || $payment->expires_at->copy()->addMinutes(30)->isFuture()) {
                return false;
            }
        }
        return Accounts::erase($wedding, fn () => Wedding::whereKey($wedding->id)->whereNull('paid_at')->where('trial_ends_at', '<=', now())->exists());
    }

    /** Cleans up after a page has been sent, at most every 10 minutes, so it also works on hosting without a cron job. */
    public static function purgeSoon(): void
    {
        if (Cache::add('purge-unpaid', 1, 600)) {
            app()->terminating(fn () => self::purgeUnpaid());
        }
    }
}
