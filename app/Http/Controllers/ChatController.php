<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Events;
use Illuminate\Http\JsonResponse;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Text chat between each couple and the site owner. The screens ask for new messages every few seconds while they are
 * open (`after` = the last id they have), which works on any hosting without a socket server.
 * A couple only ever reads and writes the conversation of their own invitation.
 */
class ChatController extends Controller
{
    public const MAX_LENGTH = 2000;

    private const PAGE = 100;

    // ---------- Couple ----------

    public function mine(Request $request): JsonResponse
    {
        $wedding = $this->ownWedding($request);

        return response()->json($this->thread($wedding, false, (int) $request->query('after', 0), (int) $request->query('before', 0)));
    }

    public function sendMine(Request $request): JsonResponse
    {
        return $this->store($this->ownWedding($request), false, $request);
    }

    // ---------- Owner ----------

    /** Every conversation, newest first, with what the owner has not read yet. */
    public function inbox(Request $request): JsonResponse
    {
        $this->owner($request);
        $last = Message::selectRaw('wedding_id, max(id) as last_id')->groupBy('wedding_id');
        $unread = Message::where('from_owner', false)->whereNull('read_at')->groupBy('wedding_id')->selectRaw('wedding_id, count(*) as total')->pluck('total', 'wedding_id');
        $rows = DB::query()->fromSub($last, 'l')->join('messages as m', 'm.id', '=', 'l.last_id')
            ->orderByDesc('m.id')->get(['m.wedding_id', 'm.id', 'm.body', 'm.from_owner', 'm.created_at']);
        $weddings = Wedding::with('user')->whereIn('id', $rows->pluck('wedding_id'))->get()->keyBy('id');

        return response()->json(['chats' => $rows->filter(fn ($r) => isset($weddings[$r->wedding_id]))->map(fn ($r) => [
            'weddingId' => $r->wedding_id,
            'names' => $weddings[$r->wedding_id]->names(),
            'event' => Events::valid($weddings[$r->wedding_id]->content['event'] ?? null),
            'slug' => $weddings[$r->wedding_id]->slug,
            'paid' => (bool) $weddings[$r->wedding_id]->paid_at,
            'last' => mb_strimwidth($r->body, 0, 90, '…'),
            'lastFromOwner' => (bool) $r->from_owner,
            'at' => Carbon::parse($r->created_at)->toIso8601String(),
            'unread' => (int) ($unread[$r->wedding_id] ?? 0),
        ])->values()]);
    }

    public function conversation(Request $request, Wedding $wedding): JsonResponse
    {
        $this->owner($request);

        return response()->json([
            ...$this->thread($wedding, true, (int) $request->query('after', 0), (int) $request->query('before', 0)),
            'names' => $wedding->names(), 'slug' => $wedding->slug, 'email' => $wedding->user->email, 'phone' => $wedding->user->phone,
        ]);
    }

    public function reply(Request $request, Wedding $wedding): JsonResponse
    {
        $this->owner($request);

        return $this->store($wedding, true, $request);
    }

    /** Unread counts for the menu badges: a couple's from the owner, or the owner's across all couples. */
    public function unread(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->is_owner) {
            return response()->json(['unread' => Message::where('from_owner', false)->whereNull('read_at')->count()]);
        }
        if (! $user->wedding) {
            return response()->json(['unread' => 0, 'status' => '', 'elsewhere' => 0]);
        }
        $wedding = $this->ownEvent($request);

        // A short fingerprint of what the owner can change (paid, switched off, receipt): when it changes, the
        // couple's dashboard reloads its details, so "Mark as paid" shows up for them within seconds.
        $status = substr(sha1(json_encode([(bool) $wedding->paid_at, (bool) $wedding->suspended, $wedding->paid_at ? null : Billing::receipt($wedding)])), 0, 12);

        return response()->json([
            'unread' => $wedding->messages()->where('from_owner', true)->whereNull('read_at')->count(),
            'status' => $status,
            // Unread in their other events' chats, so a reply there is noticed from here.
            'elsewhere' => Message::whereIn('wedding_id', $user->weddings()->whereKeyNot($wedding->id)->reorder()->select('id'))
                ->where('from_owner', true)->whereNull('read_at')->count(),
        ]);
    }

    // ---------- Shared ----------

    /**
     * New messages after `after`, or the latest page (and older ones with `before`). Reading marks the other side's
     * messages as seen.
     */
    private function thread(Wedding $wedding, bool $asOwner, int $after, int $before): array
    {
        $query = $wedding->messages();
        if ($after > 0) {
            $messages = $query->where('id', '>', $after)->orderBy('id')->limit(self::PAGE)->get();
        } else {
            $messages = $query->when($before > 0, fn ($q) => $q->where('id', '<', $before))->orderByDesc('id')->limit(self::PAGE)->get()->reverse()->values();
        }
        $wedding->messages()->where('from_owner', ! $asOwner)->whereNull('read_at')->update(['read_at' => now()]);
        // Which of my own messages the other side has seen, so ticks can update without reloading everything.
        $seenUpTo = (int) $wedding->messages()->where('from_owner', $asOwner)->whereNotNull('read_at')->max('id');

        return [
            'messages' => $messages->map(fn (Message $m) => $m->toChat($asOwner))->all(),
            'more' => $after === 0 && $messages->count() === self::PAGE,
            'seenUpTo' => $seenUpTo,
        ];
    }

    /** Saves a message once: the same `clientId` sent again (a retry after a lost connection) returns the saved one. */
    private function store(Wedding $wedding, bool $fromOwner, Request $request): JsonResponse
    {
        $body = $this->body($request);
        $clientId = $request->validate(['clientId' => 'nullable|string|max:40|regex:/^[A-Za-z0-9-]+$/'])['clientId'] ?? null;
        if ($clientId && ($saved = $wedding->messages()->where('client_id', $clientId)->first())) {
            return response()->json(['message' => $saved->toChat($fromOwner)]);
        }
        try {
            $message = $wedding->messages()->create(['from_owner' => $fromOwner, 'body' => $body, 'client_id' => $clientId]);
        } catch (UniqueConstraintViolationException) { // the same retry arrived twice at once
            $message = $wedding->messages()->where('client_id', $clientId)->firstOrFail();
        }

        return response()->json(['message' => $message->toChat($fromOwner)], 201);
    }

    private function body(Request $request): string
    {
        $request->merge(['body' => trim(str_replace("\r\n", "\n", (string) $request->input('body')))]);
        $data = $request->validate(['body' => 'required|string|max:'.self::MAX_LENGTH], [
            'body.required' => 'Type a message first.', 'body.max' => 'Messages can be up to '.self::MAX_LENGTH.' characters.',
        ]);

        return preg_replace("/\n{3,}/", "\n\n", $data['body']);
    }

    private function ownWedding(Request $request): Wedding
    {
        abort_if($request->user()->is_owner, 422, 'You are the site owner: read your messages under Messages.');

        return $this->ownEvent($request);
    }

    private function owner(Request $request): void
    {
        abort_unless($request->user()->is_owner, 403);
    }
}
