<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Events;
use App\Support\MetaPixel;
use App\Support\WeddingContent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

use function Illuminate\Support\defer;

/** Customers' accounts. Signing up also creates their first event and its address; more can be added later. */
class AuthController extends Controller
{
    private const MAX_FAILS = 5;

    private const LOCK_SECONDS = 15 * 60;

    /** Also hands the page its XSRF-TOKEN cookie for the requests that change things. */
    public function session(Request $request): JsonResponse
    {
        Billing::purgeSoon();
        $user = $request->user();

        return response()->json([
            'user' => $user ? ['name' => $user->name, 'email' => $user->email, 'isOwner' => (bool) $user->is_owner, 'hasPassword' => $user->is_owner || ! $user->google_id] : null,
            // Every event of this account, for choosing one in the dashboard.
            'events' => $user ? $user->weddings->map(function (Wedding $w) {
                $content = $w->fullContent();

                return ['id' => $w->id, 'slug' => $w->slug, 'event' => $content['event'], 'names' => $w->names($content),
                    'paid' => (bool) $w->paid_at, 'unpaid' => Billing::onTrial($w)];
            }) : [],
            'google' => GoogleController::usable($request),
            'signup' => array_intersect_key($request->session()->get('google_signup', []), ['email' => 1, 'first' => 1]) ?: null, // back from Google, form not finished
            'pricing' => (object) array_filter(array_combine(Events::ids(), array_map( // by kind of event; free ones are left out
                fn (string $id) => ($offer = Billing::offer($id)) ? [...$offer, 'days' => Billing::enabled($id) ? Billing::trialDays() : null] : null, Events::ids()))),
        ]);
    }

    /** The address they would get, shown while they type their names. */
    public function slug(Request $request): JsonResponse
    {
        $data = $request->validate(self::nameRules($request));

        return response()->json(['slug' => Wedding::freeSlug($data['first'], $data['second'] ?? '', Events::valid($data['event'] ?? null))]);
    }

    /** Which name boxes must be filled in depends on the event: a wedding has two people, a debut one. */
    private static function nameRules(Request $request): array
    {
        $second = Events::get($request->input('event'))['second'];

        return [
            'event' => ['nullable', 'string', Rule::in(Events::ids())],
            'first' => 'required|string|max:60',
            'second' => ['required' => 'required|string|max:60', 'optional' => 'nullable|string|max:60', 'none' => 'exclude'][$second],
        ];
    }

    private const EXTRA_RULES = ['age' => 'nullable|integer|min:1|max:150', 'date' => 'nullable|date_format:Y-m-d|after_or_equal:today'];

    private const EXTRA_MESSAGES = ['age.*' => 'Enter a number from 1 to 150, or leave it empty.', 'date.after_or_equal' => 'Choose a date from today onwards.'];

    /** A new event with its own address, starting words and trial. */
    private static function createEvent(User $user, array $data): Wedding
    {
        $event = Events::valid($data['event'] ?? null);
        $second = $data['second'] ?? '';

        return $user->weddings()->create([
            'slug' => Wedding::freeSlug($data['first'], $second, $event),
            'content' => WeddingContent::forEvent($event, $data['first'], $second, $data['date'] ?? null, isset($data['age']) ? (int) $data['age'] : null),
            'trial_ends_at' => Billing::enabled($event) ? now()->addDays(Billing::trialDays()) : null,
        ]);
    }

    /** Another event for the same customer. It has its own link, guests, trial and payment; the others are not touched. */
    public function addEvent(Request $request): JsonResponse
    {
        abort_if($request->user()->is_owner, 422, 'This is the site owner\'s account. Use a customer account to add events.');
        $data = $request->validate([...self::nameRules($request), ...self::EXTRA_RULES], self::EXTRA_MESSAGES);
        $event = DB::transaction(function () use ($request, $data) {
            $user = User::whereKey($request->user()->id)->lockForUpdate()->first() ?? abort(401); // one at a time, so the limit below holds
            $max = config('wedding.max_unpaid_events');
            abort_if(Billing::offer(Events::valid($data['event'] ?? null)) && $user->weddings->filter(fn (Wedding $w) => Billing::onTrial($w))->count() >= $max, 422,
                "You have {$max} unpaid events. Pay for one of them first, then add another.");

            return self::createEvent($user, $data);
        });

        return response()->json(['id' => $event->id, 'slug' => $event->slug], 201);
    }

    public function register(Request $request): JsonResponse
    {
        // With Google usable, the email always comes from Google. Without it (or inside an app's browser, where Google
        // refuses to sign in), the form asks for an email and password.
        $google = $request->session()->get('google_signup');
        if (! $google && GoogleController::usable($request)) {
            return response()->json(['message' => 'Continue with Google first.'], 422);
        }
        $request->merge(['email' => $google['email'] ?? Str::lower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            ...self::nameRules($request),
            ...self::EXTRA_RULES,
            'email' => 'required|email|max:190|unique:users,email',
            'password' => $google ? 'exclude' : 'required|string|min:8|max:72',
            // Optional, so signing up stays short: every extra box lost people who came from an ad.
            'phone' => ['nullable', 'string', 'regex:/^[0-9+()\-\s]{7,30}$/'],
            'address' => 'nullable|string|max:255',
        ], [
            ...self::EXTRA_MESSAGES,
            'phone.*' => 'Check the mobile number, or leave it empty.',
            'address.*' => 'Keep the address under 255 characters.',
            'email.unique' => 'That email already has an account. Sign in, then add this event to it.',
            'password.min' => 'Use at least 8 characters for your password.',
        ]);

        [$user, $event] = DB::transaction(function () use ($data, $google) {
            $user = new User(['name' => Events::names($data['first'], $data['second'] ?? ''), 'email' => $data['email'], 'password' => $data['password'] ?? null,
                'phone' => (string) ($data['phone'] ?? ''), 'address' => (string) ($data['address'] ?? '')]);
            $user->google_id = $google['id'] ?? null;
            $user->save();

            return [$user, self::createEvent($user, $data)];
        });
        $request->session()->forget('google_signup');
        Auth::login($user, $google !== null);
        $request->session()->regenerate();

        // The page sends the same event through the Pixel with this id; Meta counts it once.
        $eventId = MetaPixel::newEventId();
        defer(fn () => MetaPixel::send('CompleteRegistration', $eventId, $request, ['email' => $data['email'], 'phone' => $data['phone'] ?? '', 'first' => $data['first']]));

        return response()->json(['slug' => $event->slug, 'eventId' => $eventId], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $email = Str::lower(trim((string) $request->input('email')));
        $key = 'login:'.$request->ip().'|'.$email;
        if (RateLimiter::tooManyAttempts($key, self::MAX_FAILS)) {
            $minutes = (int) ceil(RateLimiter::availableIn($key) / 60);

            return response()->json(['message' => "Too many attempts. Try again in {$minutes} minutes."], 429);
        }
        if (! Auth::attempt(['email' => $email, 'password' => (string) $request->input('password')], true)) {
            RateLimiter::hit($key, self::LOCK_SECONDS);

            return response()->json(['message' => 'Incorrect email or password.'], 422);
        }
        RateLimiter::clear($key);
        $request->session()->regenerate();

        return response()->json(['ok' => true]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['ok' => true]);
    }

    /** Always answers the same, so it can't be used to find out who has an account. */
    public function forgot(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => 'required|email']);
        Password::sendResetLink(['email' => Str::lower($data['email'])]);

        return response()->json(['message' => 'If that email has an account, a reset link is on its way.']);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => 'required|email', 'token' => 'required|string', 'password' => 'required|string|min:8|max:72']);
        $data['email'] = Str::lower($data['email']);
        $status = Password::reset($data, fn (User $user, string $password) => $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save());

        return $status === Password::PASSWORD_RESET
            ? response()->json(['ok' => true])
            : response()->json(['message' => 'This reset link has expired. Ask for a new one.'], 422);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $data = $request->validate(['current' => 'required|string', 'password' => 'required|string|min:8|max:72']);
        if (! Hash::check($data['current'], (string) $request->user()->password)) {
            return response()->json(['message' => 'Your current password is not correct.'], 422);
        }
        $request->user()->forceFill(['password' => $data['password'], 'remember_token' => Str::random(60)])->save();

        return response()->json(['ok' => true]);
    }
}
