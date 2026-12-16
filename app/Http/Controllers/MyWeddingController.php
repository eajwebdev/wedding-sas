<?php

namespace App\Http\Controllers;

use App\Models\Wedding;
use App\Support\Billing;
use App\Support\GuestList;
use App\Support\Uploads;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The couple's dashboard. The wedding always comes from the signed-in account, never from the request,
 * so there is no ID a couple could change to reach someone else's invitation or guests.
 */
class MyWeddingController extends Controller
{
    private function wedding(Request $request): Wedding
    {
        return $request->user()->wedding ?? abort(404, 'This account has no invitation.');
    }

    public function show(Request $request): JsonResponse
    {
        $wedding = $this->wedding($request);

        return response()->json([
            'slug' => $wedding->slug,
            'published' => $wedding->published,
            'suspended' => $wedding->suspended,
            'isSample' => $wedding->is_sample,
            'trial' => Billing::trial($wedding),
            'paid' => (bool) $wedding->paid_at,
            'content' => $wedding->fullContent(),
            'fonts' => WeddingContent::FONTS,
            'timezones' => timezone_identifiers_list(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $wedding = $this->wedding($request);
        $content = $request->json('content');
        if (! is_array($content)) {
            return response()->json(['message' => 'Nothing to save.'], 422);
        }
        $wedding->update(['content' => WeddingContent::clean($content, $wedding->id)]);
        Uploads::removeUnused($wedding);

        return response()->json(['content' => $wedding->fullContent()]);
    }

    public function settings(Request $request): JsonResponse
    {
        $wedding = $this->wedding($request);
        $data = $request->validate(['slug' => 'sometimes|string|max:80', 'published' => 'sometimes|boolean']);
        if (isset($data['slug']) && $data['slug'] !== $wedding->slug) {
            if (! Wedding::slugAllowed($data['slug'])) {
                return response()->json(['message' => 'Use 3 to 80 small letters, numbers and dashes, like chela-and-maria.'], 422);
            }
            if (Wedding::where('slug', $data['slug'])->exists()) {
                return response()->json(['message' => 'That address is already taken. Try another one.'], 422);
            }
        }
        $wedding->update($data);

        return response()->json(['slug' => $wedding->slug, 'published' => $wedding->published]);
    }

    public function upload(Request $request): JsonResponse
    {
        $request->validate(['file' => 'required|file', 'kind' => 'required|in:photo,logo,music']);

        return response()->json(Uploads::store($this->wedding($request), $request->file('file'), $request->input('kind')), 201);
    }

    /**
     * Until the invitation is paid, guests can reply but the couple only learn how many have: who replied, and what
     * they said, opens with the payment. Personal links still work, so the couple can keep inviting.
     */
    public function guests(Request $request): JsonResponse
    {
        $wedding = $this->wedding($request);
        $rsvps = GuestList::rsvps($wedding->id);
        $invites = GuestList::invites($wedding->id);
        $hidden = Billing::onTrial($wedding);

        return response()->json([
            'rsvps' => $hidden ? [] : $rsvps,
            'invites' => $hidden ? array_map(fn ($i) => [...$i, 'reply' => null], $invites) : $invites,
            'hiddenReplies' => $hidden ? count($rsvps) : null,
            'maxInviteSeats' => config('wedding.max_invite_seats'),
        ]);
    }

    public function storeInvite(Request $request): JsonResponse
    {
        $id = $this->wedding($request)->id;
        $max = config('wedding.max_invite_seats');
        $request->merge(['name' => preg_replace('/\s+/', ' ', trim((string) $request->input('name')))]);
        $data = $request->validate(['name' => 'required|string|min:2|max:100', 'seats' => "required|integer|min:1|max:{$max}"], [
            'name.*' => "Enter the guest's name (2 to 100 characters).", 'seats.*' => "Seats must be 1 to {$max}.",
        ]);
        GuestList::createInvite($id, $data['name'], (int) $data['seats']);

        return response()->json(['ok' => true], 201);
    }

    /** The invite's link stops working; a reply it already sent is kept (invite_id becomes NULL). */
    public function destroyInvite(Request $request, int $id): JsonResponse
    {
        return GuestList::delete('invites', $this->wedding($request)->id, $id) ? response()->json(['ok' => true]) : abort(404);
    }

    public function destroyRsvp(Request $request, int $id): JsonResponse
    {
        return GuestList::delete('rsvps', $this->wedding($request)->id, $id) ? response()->json(['ok' => true]) : abort(404);
    }

    /** The guest list as a CSV for the caterer and seating plan: every reply, plus invites still waiting for one. */
    public function export(Request $request): Response
    {
        $wedding = $this->wedding($request);
        abort_if(Billing::onTrial($wedding), 402, 'Pay for your invitation to download your guest list.');
        $zone = $wedding->fullContent()['date']['timezone'];
        $invites = GuestList::invites($wedding->id);
        $seats = array_column($invites, 'seats', 'id');
        $when = fn (string $iso) => CarbonImmutable::parse($iso)->setTimezone($zone)->format('M j, Y, g:i A');
        $rows = [['Name', 'Reply', 'Guests', 'Seats reserved', 'Mobile', 'Message', 'Received']];
        foreach (GuestList::rsvps($wedding->id) as $r) {
            $rows[] = [$r['guestName'], $r['attendance'] === 'yes' ? 'Attending' : 'Declined', $r['guestCount'],
                $r['inviteId'] !== null ? ($seats[$r['inviteId']] ?? '') : '', $r['phone'], $r['message'], $when($r['createdAt'])];
        }
        foreach ($invites as $i) {
            if (! $i['reply']) {
                $rows[] = [$i['name'], 'No reply yet', '', $i['seats'], '', '', ''];
            }
        }

        // Quote every cell, and defuse guest-typed text that a spreadsheet would run as a formula (=, +, -, @).
        $cell = function ($v) {
            $s = (string) $v;
            if (preg_match('/^[=+\-@\t\r]/', $s)) {
                $s = "'".$s;
            }

            return '"'.str_replace('"', '""', $s).'"';
        };
        $csv = "\u{FEFF}".implode("\r\n", array_map(fn ($row) => implode(',', array_map($cell, $row)), $rows)); // BOM: Excel then reads "Ñoño" correctly

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => "attachment; filename=\"{$wedding->slug}-guest-list.csv\"",
            'Cache-Control' => 'no-store',
        ]);
    }
}
