<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;

/** "Continue with Google", for signing in and signing up. */
class GoogleController extends Controller
{
    public static function enabled(): bool
    {
        return config('services.google.client_id') && config('services.google.client_secret');
    }

    /**
     * Whether Google sign-in can work for this visitor. Google refuses to sign in inside the browsers built into apps
     * (Facebook, Instagram, Messenger, TikTok, Android web views: "Error 403: disallowed_useragent"), and that is where
     * people who tap an ad land. They sign up with an email and password instead.
     */
    public static function usable(Request $request): bool
    {
        return self::enabled() && ! self::inAppBrowser((string) $request->userAgent());
    }

    public static function inAppBrowser(string $agent): bool
    {
        return (bool) preg_match('/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Instagram|Messenger|MessengerLite|Line\/|musical_ly|TikTok|BytedanceWebview|Snapchat|Twitter|; wv\)/i', $agent);
    }

    public function redirect(Request $request)
    {
        abort_unless(self::enabled(), 404);
        $request->session()->put('google_from_create', $request->query('from') === 'create');

        return Socialite::driver('google')->with(['prompt' => 'select_account'])->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        abort_unless(self::enabled(), 404);
        try {
            $google = Socialite::driver('google')->user();
        } catch (\Throwable $e) {
            if (! $request->has('error')) { // "error" is simply someone pressing Cancel
                report($e);
            }

            return redirect('/login?google=failed');
        }
        $email = Str::lower((string) $google->getEmail());
        if ($email === '' || ! ($google->user['email_verified'] ?? $google->user['verified_email'] ?? false)) {
            return redirect('/login?google=failed');
        }

        $user = User::where('google_id', $google->getId())->first();
        if (! $user && $user = User::where('email', $email)->first()) {
            $user->google_id = $google->getId();
            if (! $user->is_owner) {
                // Someone else could have typed this email with their own password before; Google proves who really owns it.
                // A new random password (not an empty one) also signs out any session they still have open.
                $user->password = Str::random(60);
                $user->remember_token = Str::random(60);
            }
            $user->save();
        }
        if ($user) {
            Auth::login($user, true);
            $request->session()->regenerate();
            // They were making an invitation and already have an account: go back there to add it as another event.
            $adding = $request->session()->pull('google_from_create') && ! $user->is_owner;

            return redirect($adding ? '/create' : '/dashboard');
        }

        // New here: nothing is stored until they finish the short form on /create.
        $request->session()->put('google_signup', ['id' => $google->getId(), 'email' => $email,
            'first' => Str::limit((string) ($google->user['given_name'] ?? $google->getName()), 60, '')]);

        return redirect('/create');
    }
}
