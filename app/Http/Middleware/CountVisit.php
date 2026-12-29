<?php

namespace App\Http\Middleware;

use App\Support\Visits;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Counts unique visitors for the owner's "Visitors" tab. Each browser gets a random id in a cookie and is counted
 * once a day per kind of page. Not counted: the owner, a couple opening their own invitation, the dashboard preview,
 * link-preview robots and crawlers, and anything that is not a page someone actually opened.
 */
class CountVisit
{
    public const COOKIE = 'vid';

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        try {
            $page = $this->page($request, $response);
            if ($page !== null) {
                $visitor = $request->cookie(self::COOKIE);
                if (! is_string($visitor) || ! preg_match('/^[a-z0-9]{32}$/', $visitor)) {
                    $visitor = Str::lower(Str::random(32));
                    Cookie::queue(Cookie::make(self::COOKIE, $visitor, 60 * 24 * 400, null, null, null, true, false, 'lax'));
                }
                DB::table('visits')->insertOrIgnore([
                    'day' => Visits::today(), 'visitor' => $visitor, 'page' => $page,
                    'source' => $this->source($request), 'created_at' => now(),
                ]);
            }
        } catch (\Throwable $e) {
            report($e); // counting must never break a page
        }

        return $response;
    }

    /** Which kind of page this was, or null when it should not be counted. */
    private function page(Request $request, Response $response): ?string
    {
        if (! $request->isMethod('GET') || $request->expectsJson() || $response->getStatusCode() !== 200
            || ! str_contains((string) $response->headers->get('Content-Type'), 'text/html') || $request->has('preview')) {
            return null;
        }
        $agent = (string) $request->userAgent();
        if ($agent === '' || preg_match('/bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|preview|whatsapp|telegram|viber|discord|skype|curl|wget|python|java\/|go-http|headless|lighthouse|monitor|uptime|scan/i', $agent)) {
            return null;
        }
        $user = $request->user();
        if ($user?->is_owner) {
            return null;
        }
        $route = $request->route();
        $name = $route?->getName();
        if ($name === 'invitation') {
            return $user?->weddings()->where('slug', $route->parameter('slug'))->exists() ? null : 'invitation';
        }

        return ['home' => 'home', 'samples' => 'samples', 'create' => 'create', 'login' => 'login'][$name] ?? null;
    }

    /** Where the visitor came from: an ad's utm_source, a Facebook click id, or the site that linked here. */
    private function source(Request $request): string
    {
        $utm = Str::lower(trim((string) $request->query('utm_source')));
        if ($utm !== '') {
            $utm = preg_replace('/[^a-z0-9_.-]+/', '', $utm);
            if (preg_match('/^(fb|facebook|meta|ig|instagram)/', $utm)) {
                return str_starts_with($utm, 'i') ? 'instagram' : 'facebook';
            }

            return Str::limit($utm, 24, '') ?: 'other';
        }
        if ($request->query('fbclid')) {
            return 'facebook';
        }
        $host = Str::lower((string) parse_url((string) $request->headers->get('referer'), PHP_URL_HOST));
        if ($host === '') {
            return 'direct';
        }
        if ($host === Str::lower($request->getHost())) {
            return 'site';
        }
        foreach (['facebook' => '/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/', 'instagram' => '/(^|\.)instagram\.com$/',
            'google' => '/(^|\.)google\.[a-z.]+$/', 'tiktok' => '/(^|\.)tiktok\.com$/', 'youtube' => '/(^|\.)(youtube\.com|youtu\.be)$/'] as $name => $pattern) {
            if (preg_match($pattern, $host)) {
                return $name;
            }
        }

        return 'other';
    }
}
