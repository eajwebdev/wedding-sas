<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Models\Wedding;
use App\Support\Billing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** The site owner's list of every couple. Shows counts only; guests' names and messages stay with the couple. */
class OwnerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $replies = DB::table('rsvps')->groupBy('wedding_id')->selectRaw('wedding_id, count(*) as total')->pluck('total', 'wedding_id');

        return response()->json(['weddings' => Wedding::with('user')->latest('id')->get()->map(fn (Wedding $w) => [
            'id' => $w->id,
            'slug' => $w->slug,
            'names' => $w->user->name,
            'email' => $w->user->email,
            'phone' => $w->user->phone,
            'address' => $w->user->address,
            'paid' => (bool) $w->paid_at,
            'trial' => Billing::trial($w),
            'date' => $w->fullContent()['date']['local'],
            'replies' => (int) ($replies[$w->id] ?? 0),
            'published' => $w->published,
            'suspended' => $w->suspended,
            'isSample' => $w->is_sample,
            'plan' => $w->plan,
            'createdAt' => $w->created_at->toIso8601String(),
        ])]);
    }

    public function pricing(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $paid = Payment::where('status', 'paid');

        return response()->json(['price' => Billing::price(), 'days' => Billing::trialDays(), 'mode' => Billing::mode(), 'enabled' => Billing::enabled(),
            'webhook' => url('/api/webhooks/paymongo'), 'collected' => (clone $paid)->sum('amount') / 100, 'paidCount' => $paid->count()]);
    }

    public function savePricing(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        $data = $request->validate(['price' => 'required|integer|min:0|max:'.Billing::MAX_PRICE, 'days' => 'required|integer|min:1|max:60']);
        Billing::save($data['price'], $data['days']);

        return $this->pricing($request);
    }

    /** For couples who paid another way, such as cash. */
    public function markPaid(Request $request, Wedding $wedding): JsonResponse
    {
        abort_unless($request->user()->is_owner, 403);
        abort_if((bool) $wedding->paid_at || $wedding->is_sample, 422, 'This invitation is already open.');
        Billing::markPaid($wedding->payments()->create(['amount' => Billing::price() * 100]));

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
