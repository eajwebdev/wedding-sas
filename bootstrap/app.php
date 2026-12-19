<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // The RSVP form is posted from the static invitation page, which has no Laravel CSRF token;
        // it is public by design and guarded by validation, a rate limit and a spam trap. Dashboard requests all carry X-XSRF-TOKEN.
        $middleware->validateCsrfTokens(except: ['api/w/*/rsvp', 'api/webhooks/paymongo']);
        // Meta's Pixel sets these in the browser, unencrypted; the Conversions API reads them as they are.
        $middleware->encryptCookies(except: ['_fbp', '_fbc']);
        // A changed password signs out every other device.
        $middleware->authenticateSessions();
        // Standard browser protections (framing, file types, referrer) on every response.
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);
        // Unique website visitors for the owner's "Visitors" tab (pages only, never the owner or robots).
        $middleware->web(append: [\App\Http\Middleware\CountVisit::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // The pages read every /api answer as JSON, errors included (e.g. 419 when an session expired).
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $request->is('api/*'));
    })->create();
