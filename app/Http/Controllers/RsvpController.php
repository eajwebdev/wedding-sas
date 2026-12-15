<?php

namespace App\Http\Controllers;

use App\Support\Billing;
use App\Support\GuestList;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The guest side of one invitation: a personal link looks itself up, and the RSVP form posts its answer. */
class RsvpController extends Controller
{
    /** GET /api/w/<slug>/invite?code=CODE: the guest's name, their seats, and any reply they already sent. */
    public function invite(Request $request, string $slug): JsonResponse
    {
        $wedding = InvitationController::find($request, $slug);
        $code = $request->query('code');
        $invite = GuestList::isInviteCode($code) ? GuestList::findInvite($wedding->id, $code) : null;
        if (! $invite) {
            return response()->json(['error' => 'Invalid invite'], 404);
        }

        return response()->json(['code' => $invite['code'], 'name' => $invite['name'], 'seats' => $invite['seats'], 'reply' => $invite['reply']]);
    }

    /**
     * POST /api/w/<slug>/rsvp. With an invite code the name and seat limit come from the invite, and a new answer
     * replaces the old one. Closes the day after the wedding.
     */
    public function store(Request $request, string $slug): JsonResponse
    {
        $wedding = InvitationController::find($request, $slug);
        $content = $wedding->fullContent();
        if (Billing::onTrial($wedding) && ! in_array('rsvp', array_column(Billing::openSections($content), 'id'), true)) {
            return response()->json(['error' => 'Replies are not open yet.'], 402);
        }
        $startsAt = WeddingContent::startsAt($content);
        if ($startsAt && CarbonImmutable::now()->greaterThan($startsAt->addDay())) {
            return response()->json(['error' => 'RSVPs are closed'], 403);
        }
        $body = $request->json()->all();
        if (is_string($body['website'] ?? null) && trim($body['website']) !== '') {
            return response()->json(['ok' => true]); // spam trap
        }

        $invite = null;
        if (($body['invite'] ?? null) !== null) {
            $invite = GuestList::isInviteCode($body['invite']) ? GuestList::findInvite($wedding->id, $body['invite']) : null;
            if (! $invite) {
                return response()->json(['error' => 'Invalid invite'], 400);
            }
        } elseif (! $content['rsvp']['allowOpen']) {
            return response()->json(['error' => 'Please use your personal invitation link to reply.'], 422);
        }

        $text = fn (string $key) => is_string($body[$key] ?? null) ? trim($body[$key]) : '';
        $name = $invite ? $invite['name'] : $text('guestName');
        $maxGuests = $invite ? $invite['seats'] : $content['rsvp']['openMaxGuests'];
        $attendance = $body['attendance'] ?? null;
        $guests = $body['guests'] ?? null;
        $phone = $text('phone');
        $message = $text('message');

        $valid = mb_strlen($name) >= 2 && mb_strlen($name) <= 100
            && in_array($attendance, ['yes', 'no'], true)
            && is_int($guests) && $guests >= 0 && $guests <= $maxGuests
            && ($attendance !== 'yes' || $guests >= 1) && ($attendance !== 'no' || $guests === 0)
            && ($phone === '' || preg_match('/^[0-9+()\-\s]{7,30}$/', $phone) === 1)
            && mb_strlen($message) <= 500;
        if (! $valid) {
            return response()->json(['error' => 'Invalid form values'], 400);
        }

        if (! $wedding->is_sample) { // visitors trying out the sample are not real guests
            GuestList::saveRsvp($wedding->id, $invite['id'] ?? null, $name, $attendance, $guests, $phone, $message);
        }

        return response()->json(['ok' => true]);
    }
}
