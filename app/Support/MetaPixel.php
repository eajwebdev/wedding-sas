<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Meta (Facebook) Pixel and Conversions API, so ads can optimize for sign-ups instead of clicks. The browser Pixel and
 * the server send the same event with the same id; Meta counts it once, and still gets it when the browser blocks the Pixel.
 * Loaded only on the sample and the sign-up pages, never on couples' invitations (their guests are not our audience).
 */
class MetaPixel
{
    public static function id(): ?string
    {
        $id = trim((string) config('services.meta.pixel_id'));

        return preg_match('/^\d{5,20}$/', $id) ? $id : null;
    }

    public static function newEventId(): string
    {
        return (string) Str::uuid();
    }

    /** Sends one event through the Conversions API. Does nothing without a pixel id and access token; never throws. */
    public static function send(string $event, string $eventId, Request $request, array $user = []): void
    {
        $id = self::id();
        $token = (string) config('services.meta.capi_token');
        if (! $id || $token === '') {
            return;
        }
        $hash = fn (?string $v) => ($v = Str::lower(trim((string) $v))) === '' ? null : hash('sha256', $v);
        $phone = preg_replace('/\D+/', '', (string) ($user['phone'] ?? ''));
        if (str_starts_with($phone, '09')) {
            $phone = '63'.substr($phone, 1); // Philippine mobile, as Meta wants it: country code, no leading 0
        }
        $userData = array_filter([
            'em' => $hash($user['email'] ?? null),
            'ph' => $hash($phone),
            'fn' => $hash($user['first'] ?? null),
            'client_ip_address' => $request->ip(),
            'client_user_agent' => (string) $request->userAgent(),
            'fbp' => $request->cookie('_fbp'),
            'fbc' => $request->cookie('_fbc'),
        ]);
        $payload = ['data' => [[
            'event_name' => $event,
            'event_time' => time(),
            'event_id' => $eventId,
            'action_source' => 'website',
            'event_source_url' => (string) ($request->headers->get('referer') ?: url('/create')),
            'user_data' => $userData,
        ]]];
        if ($test = config('services.meta.test_code')) {
            $payload['test_event_code'] = $test;
        }
        try {
            Http::timeout(5)->asJson()->post("https://graph.facebook.com/v21.0/{$id}/events?access_token=".urlencode($token), $payload)->throw();
        } catch (\Throwable $e) {
            report($e); // tracking must never break sign-up
        }
    }
}
