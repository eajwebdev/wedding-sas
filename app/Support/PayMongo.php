<?php

namespace App\Support;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

/** The three PayMongo calls QR Ph needs. Failed calls throw. Docs: https://docs.paymongo.com/docs/payment-acceptance-qr-ph-api */
class PayMongo
{
    public const QR_SECONDS = 1800;

    private static function http(): PendingRequest
    {
        return Http::withBasicAuth((string) config('services.paymongo.secret'), '')
            ->baseUrl('https://api.paymongo.com/v1')->acceptJson()->asJson()->connectTimeout(8)->timeout(20)->throw();
    }

    /** @return array{id: string, image: string, test_url: ?string} */
    public static function createQr(int $centavos, string $description): array
    {
        $intent = self::http()->post('/payment_intents', ['data' => ['attributes' => [
            'amount' => $centavos, 'currency' => 'PHP', 'payment_method_allowed' => ['qrph'], 'description' => $description,
        ]]])->json('data');
        $method = self::http()->post('/payment_methods', ['data' => ['attributes' => [
            'type' => 'qrph', 'expiry_seconds' => self::QR_SECONDS,
        ]]])->json('data.id');
        $next = self::http()->post("/payment_intents/{$intent['id']}/attach", ['data' => ['attributes' => [
            'payment_method' => $method, 'client_key' => $intent['attributes']['client_key'],
        ]]])->json('data.attributes.next_action');

        $image = $next['code']['image_url'] ?? null;
        if (! is_string($image) || $image === '') {
            throw new \RuntimeException('PayMongo sent no QR image.');
        }
        if (! preg_match('~^(data:image/|https://)~', $image)) {
            $image = "data:image/png;base64,{$image}";
        }
        $test = $next['code']['test_url'] ?? $next['test_url'] ?? null;

        return ['id' => $intent['id'], 'image' => $image, 'test_url' => is_string($test) && str_starts_with($test, 'https://') ? $test : null];
    }

    public static function isPaid(string $intentId, int $centavos): bool
    {
        $intent = self::http()->get('/payment_intents/'.rawurlencode($intentId))->json('data.attributes');

        return ($intent['status'] ?? '') === 'succeeded' && ($intent['amount'] ?? 0) >= $centavos;
    }
}
