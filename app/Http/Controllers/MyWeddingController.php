<?php

namespace App\Http\Controllers;

use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Events;
use App\Support\GuestList;
use App\Support\Uploads;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * The customer's dashboard, for one of their events at a time. The event is always looked up among the signed-in
 * account's own (see Controller::ownEvent), so no number in a request can reach someone else's invitation or guests.
 */
class MyWeddingController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);

        return response()->json([
            'id' => $wedding->id,
            'slug' => $wedding->slug,
            'published' => $wedding->published,
            'suspended' => $wedding->suspended,
            'isSample' => $wedding->is_sample,
            'trial' => Billing::trial($wedding),
            'paid' => (bool) $wedding->paid_at,
            'receipt' => $wedding->paid_at ? null : Billing::receipt($wedding),
            'toReview' => $request->user()->is_owner ? Billing::toReview() : 0,
            'content' => $wedding->fullContent(),
            'fonts' => WeddingContent::FONTS,
            'timezones' => timezone_identifiers_list(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);
        $content = $request->json('content');
        if (! is_array($content)) {
            return response()->json(['message' => 'Nothing to save.'], 422);
        }
        $content['event'] = $wedding->fullContent()['event']; // chosen at sign-up; changed only through changeEvent()
        $wedding->update(['content' => WeddingContent::clean($content, $wedding->id)]);
        Uploads::removeUnused($wedding);

        return response()->json(['content' => $wedding->fullContent()]);
    }

    /**
     * For someone who picked the wrong kind of event. Everything still at its starting value becomes the new event's;
     * whatever they already changed stays as it is.
     */
    public function changeEvent(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);
        abort_if($wedding->is_sample, 422, 'The home-page sample stays a wedding.');
        $event = $request->validate(['event' => ['required', Rule::in(Events::ids())]])['event'];
        abort_if(Billing::costsMore($wedding, $event), 422, 'That kind of event has a higher price than the one you paid for. Send us a message and we will help you change it.');
        $wedding->update(['content' => WeddingContent::clean(WeddingContent::switchEvent($wedding->fullContent(), $event), $wedding->id)]);

        return response()->json(['content' => $wedding->fullContent(), 'trial' => Billing::trial($wedding)]); // another kind can have another price
    }

    public function settings(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);
        $data = $request->validate(['slug' => 'sometimes|string|max:80', 'published' => 'sometimes|boolean']);
        if (isset($data['slug']) && $data['slug'] !== $wedding->slug) {
            if (! Wedding::slugAllowed($data['slug'])) {
                return response()->json(['message' => 'Use 3 to 80 small letters, numbers and dashes, like chela-and-maria or sofia-debut.'], 422);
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

        return response()->json(Uploads::store($this->ownEvent($request), $request->file('file'), $request->input('kind')), 201);
    }

    /**
     * The signed-in couple's own replies and invites, paid or not: only rows of their wedding are ever read.
     * hiddenReplies stays null; the dashboard still understands it if replies are ever hidden again.
     */
    public function guests(Request $request): JsonResponse
    {
        $wedding = $this->ownEvent($request);

        return response()->json([
            'rsvps' => GuestList::rsvps($wedding->id),
            'invites' => GuestList::invites($wedding->id),
            'hiddenReplies' => null,
            'maxInviteSeats' => config('wedding.max_invite_seats'),
        ]);
    }

    public function storeInvite(Request $request): JsonResponse
    {
        $id = $this->ownEvent($request)->id;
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
        return GuestList::delete('invites', $this->ownEvent($request)->id, $id) ? response()->json(['ok' => true]) : abort(404);
    }

    public function destroyRsvp(Request $request, int $id): JsonResponse
    {
        return GuestList::delete('rsvps', $this->ownEvent($request)->id, $id) ? response()->json(['ok' => true]) : abort(404);
    }

    /** The guest list as a CSV for the caterer and seating plan: every reply, plus invites still waiting for one. */
    public function export(Request $request): Response
    {
        $wedding = $this->ownEvent($request);
        $zone = $wedding->fullContent()['date']['timezone'];
        $invites = GuestList::invites($wedding->id);
        $seats = array_column($invites, 'seats', 'id');
        $when = fn (string $iso) => CarbonImmutable::parse($iso)->setTimezone($zone)->format('M j, Y, g:i A');
        $question = $wedding->fullContent()['text']['rsvpExtra'] ?: 'Answer';
        $rows = [['Name', 'Reply', 'Guests', 'Seats reserved', 'Mobile', 'Message', 'Received', $question]];
        foreach (GuestList::rsvps($wedding->id) as $r) {
            $rows[] = [$r['guestName'], $r['attendance'] === 'yes' ? 'Attending' : 'Declined', $r['guestCount'],
                $r['inviteId'] !== null ? ($seats[$r['inviteId']] ?? '') : '', $r['phone'], $r['message'], $when($r['createdAt']), $r['answer']];
        }
        foreach ($invites as $i) {
            if (! $i['reply']) {
                $rows[] = [$i['name'], 'No reply yet', '', $i['seats'], '', '', '', ''];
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
