<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Uploads;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/** Paying for an invitation, each event on its own: to the owner's Maya QR with a receipt to approve, or with PayMongo's QR Ph. */
class PaymentController extends Controller
{
    /** The Maya QR code to pay to, and what happened to the receipt they sent. */
    public function maya(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);

        return response()->json(['qr' => Billing::mayaQr(), 'paid' => (bool) $wedding->paid_at, 'receipt' => Billing::receipt($wedding)]);
    }

    /** "I have paid": keeps the receipt for the owner to check. Nothing opens until the owner approves it. */
    public function sendReceipt(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);
        $data = $request->validate(['file' => 'required|file|max:20480', 'reference' => 'nullable|string|max:60'],
            ['file.*' => 'Choose a picture of your receipt, up to 20 MB.']);
        abort_unless(Billing::onTrial($wedding), 422, 'There is nothing to pay.');
        abort_if($wedding->payments()->where('status', 'review')->exists(), 422, 'We already have your receipt. Please wait for approval.');

        $name = Uploads::storeReceipt($wedding, $request->file('file'));
        $saved = DB::transaction(function () use ($wedding, $name, $data) {
            Wedding::whereKey($wedding->id)->lockForUpdate()->first(); // two taps on Send must not make two receipts
            if ($wedding->payments()->where('status', 'review')->exists()) {
                return false;
            }
            // The price on the day they sent it counts, even if a sale ends before the owner looks.
            $wedding->payments()->create(['amount' => Billing::price(Billing::eventOf($wedding)) * 100, 'status' => 'review', 'receipt' => $name, 'reference' => trim((string) ($data['reference'] ?? ''))]);

            return true;
        });
        if (! $saved) {
            File::delete(Uploads::receiptPath($wedding->id, $name));
        }

        return response()->json(['receipt' => Billing::receipt($wedding)], 201);
    }

    /** Makes (or returns) the couple's PayMongo QR code. */
    public function create(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);
        if (! Billing::onTrial($wedding)) {
            return response()->json(['paid' => (bool) $wedding->paid_at, 'message' => 'There is nothing to pay.'], 422);
        }
        if (! Billing::enabled(Billing::eventOf($wedding))) {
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
        $wedding = $this->ownEvent($request);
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
