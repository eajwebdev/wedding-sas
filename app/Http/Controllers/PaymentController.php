<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Support\Billing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Paying for an invitation with QR Ph. */
class PaymentController extends Controller
{
    /** Makes (or returns) the couple's QR code. */
    public function create(Request $request): JsonResponse
    {
        $wedding = $request->user()->wedding ?? abort(404);
        if (! Billing::onTrial($wedding)) {
            return response()->json(['paid' => (bool) $wedding->paid_at, 'message' => 'There is nothing to pay.'], 422);
        }
        if (! Billing::enabled()) {
            return response()->json(['message' => 'Online payment is not ready yet. Please contact us to pay.'], 422);
        }
        try {
            $payment = Billing::qr($wedding);
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['message' => 'We could not create the QR code. Try again in a minute.'], 502);
        }

        return response()->json(['image' => $payment->qr_image, 'amount' => $payment->amount / 100, 'expiresAt' => $payment->expires_at->toIso8601String(),
            'test' => Billing::mode() === 'test', 'testUrl' => $payment->test_url]);
    }

    /** The payment screen asks this every few seconds while the QR code is open. */
    public function status(Request $request): JsonResponse
    {
        $wedding = $request->user()->wedding ?? abort(404);
        if (! $wedding->paid_at) {
            foreach ($wedding->payments()->where('status', 'pending')->latest('id')->limit(3)->get() as $payment) {
                try {
                    if (Billing::confirm($payment)) {
                        break;
                    }
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        }

        return response()->json(['paid' => (bool) $wedding->fresh()->paid_at]);
    }

    /**
     * PayMongo calls this when a payment goes through. The message itself is never trusted: it only tells us which
     * payment to look up, and PayMongo is then asked directly, so a forged call can't unlock anything.
     */
    public function webhook(Request $request): JsonResponse
    {
        $intent = $request->json('data.attributes.data.attributes.payment_intent_id') ?? $request->json('data.attributes.data.id');
        $payment = is_string($intent) ? Payment::where('intent_id', $intent)->first() : null;
        if ($payment) {
            Billing::confirm($payment); // an error here answers 500, and PayMongo tries again later
        }

        return response()->json(['ok' => true]);
    }
}
