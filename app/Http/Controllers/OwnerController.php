<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Models\Wedding;
use App\Support\Accounts;
use App\Support\Billing;
use App\Support\Interest;
use App\Support\Uploads;
use App\Support\Visits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** The site owner's list of every couple. Shows counts only; guests' names and messages stay with the couple. */
class OwnerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $replies = DB::table('rsvps')->groupBy('wedding_id')->selectRaw('wedding_id, count(*) as total')->pluck('total', 'wedding_id');
        $invites = DB::table('invites')->groupBy('wedding_id')->selectRaw('wedding_id, count(*) as total')->pluck('total', 'wedding_id');

        $receipts = Payment::where('status', 'review')->oldest('id')->get()->keyBy('wedding_id');
        // The payment that opened each paid invitation (the latest, if there were more), so its receipt stays viewable.
        $paid = Payment::where('status', 'paid')->latest('id')->get(['id', 'wedding_id', 'amount', 'paid_at', 'updated_at', 'receipt', 'reference'])
            ->unique('wedding_id')->keyBy('wedding_id');

        return response()->json(['weddings' => Wedding::with('user')->latest('id')->get()->map(function (Wedding $w) use ($replies, $invites, $receipts, $paid) {
            $content = $w->fullContent();

            return [
                'id' => $w->id,
                'slug' => $w->slug,
                'names' => $w->user->name,
                'email' => $w->user->email,
                'phone' => $w->user->phone,
                'address' => $w->user->address,
                'paid' => (bool) $w->paid_at,
                'trial' => Billing::trial($w),
                'receipt' => ! $w->paid_at && ($p = $receipts[$w->id] ?? null)
                    ? ['id' => $p->id, 'amount' => $p->amount / 100, 'reference' => $p->reference, 'sentAt' => $p->created_at->toIso8601String()] : null,
                'payment' => $w->paid_at && ($q = $paid[$w->id] ?? null)
                    ? ['id' => $q->id, 'amount' => $q->amount / 100, 'paidAt' => ($q->paid_at ?? $q->updated_at)->toIso8601String(), 'hasReceipt' => (bool) $q->receipt, 'reference' => $q->reference] : null,
                'date' => $content['date']['local'],
                'replies' => (int) ($replies[$w->id] ?? 0),
                'published' => $w->published,
                'suspended' => $w->suspended,
                'isSample' => $w->is_sample,
                'plan' => $w->plan,
                'createdAt' => $w->created_at->toIso8601String(),
                'updatedAt' => $w->updated_at->toIso8601String(),
                'interest' => Interest::of($content, (int) ($invites[$w->id] ?? 0), (int) ($replies[$w->id] ?? 0)),
            ];
        })]);
    }

    /** Unique website visitors: totals, a day-by-day count, which pages and where they came from. */
    public function visits(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);

        return response()->json(Visits::report());
    }

    public function pricing(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $paid = Payment::where('status', 'paid');

        $sale = DB::table('settings')->whereIn('key', ['sale_price', 'sale_name', 'sale_ends'])->pluck('value', 'key');

        return response()->json(['price' => Billing::regularPrice(), 'days' => Billing::trialDays(), 'mode' => Billing::mode(), 'enabled' => Billing::enabled(),
            'salePrice' => (int) ($sale['sale_price'] ?? 0), 'saleName' => (string) ($sale['sale_name'] ?? ''), 'saleEnds' => (string) ($sale['sale_ends'] ?? ''),
            'saleOn' => Billing::sale() !== null,
            'webhook' => url('/api/webhooks/paymongo'), 'collected' => (clone $paid)->sum('amount') / 100, 'paidCount' => $paid->count()]);
    }

    public function savePricing(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $data = $request->validate([
            'price' => 'required|integer|min:0|max:'.Billing::MAX_PRICE, 'days' => 'required|integer|min:1|max:60',
            'salePrice' => 'sometimes|integer|min:0|max:'.Billing::MAX_PRICE, 'saleName' => 'sometimes|nullable|string|max:40',
            'saleEnds' => 'sometimes|nullable|date_format:Y-m-d',
        ], ['salePrice.*' => 'The sale price must be a whole number of pesos.', 'saleEnds.*' => 'Pick the last day of the sale.']);
        if (($data['salePrice'] ?? 0) > 0 && $data['salePrice'] >= $data['price']) {
            return response()->json(['message' => 'The sale price must be lower than the regular price.'], 422);
        }
        if (($data['salePrice'] ?? 0) > 0 && empty($data['saleEnds'])) {
            return response()->json(['message' => 'Pick the last day of the sale.'], 422);
        }
        Billing::save($data['price'], $data['days']);
        if (array_key_exists('salePrice', $data)) {
            Billing::saveSale($data['salePrice'], trim((string) ($data['saleName'] ?? '')), (string) ($data['saleEnds'] ?? ''));
        }

        return $this->pricing($request);
    }

    /** For couples who paid another way, such as cash. */
    public function markPaid(Request $request, Wedding $wedding): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        abort_if((bool) $wedding->paid_at || $wedding->is_sample, 422, 'This invitation is already open.');
        $receipt = $wedding->payments()->where('status', 'review')->latest('id')->first();
        Billing::markPaid($receipt ?? $wedding->payments()->create(['amount' => Billing::price() * 100]));

        return response()->json(['ok' => true]);
    }

    /** The receipt picture a couple sent. It can show names and account numbers, so only the owner gets it. */
    public function receipt(Request $request, Payment $payment): BinaryFileResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $path = $payment->receipt ? Uploads::receiptPath($payment->wedding_id, $payment->receipt) : '';
        abort_unless($path !== '' && is_file($path), 404);

        return response()->file($path, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    /** Approve a receipt, which opens the invitation, or decline it with a reason the couple will read. */
    public function review(Request $request, Payment $payment): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $data = $request->validate(['approve' => 'required|boolean', 'note' => 'nullable|string|max:200']);
        abort_unless($payment->status === 'review', 422, 'This receipt was already checked.');
        if ($data['approve']) {
            Billing::markPaid($payment);
        } else {
            $payment->update(['status' => 'declined', 'note' => trim((string) ($data['note'] ?? ''))]);
            $wedding = $payment->wedding;
            if ($wedding->trial_ends_at && $wedding->trial_ends_at->lt(now()->addDays(2))) {
                $wedding->update(['trial_ends_at' => now()->addDays(2)]); // time to send a better receipt before anything is deleted
            }
        }

        return response()->json(['ok' => true]);
    }

    /** Deletes a couple for good: account, invitation, guests, replies, payments, receipts, chat and every uploaded file. */
    public function destroy(Request $request, Wedding $wedding): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        abort_if($wedding->is_sample || $wedding->user?->is_owner, 422, 'The sample and your own account cannot be deleted here.');
        abort_unless(Accounts::erase($wedding), 422, 'Could not delete this couple. Try again.');

        return response()->json(['ok' => true]);
    }

    /** Switches an invitation off (or back on) for guests; nothing is deleted. */
    public function suspend(Request $request, Wedding $wedding): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        abort_if($wedding->is_sample, 422, 'The sample cannot be switched off.');
        $wedding->update(['suspended' => $request->boolean('suspended')]);

        return response()->json(['ok' => true]);
    }
}
