<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\GoogleController;
use App\Http\Controllers\InvitationController;
use App\Http\Controllers\MyWeddingController;
use App\Http\Controllers\OwnerController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\RsvpController;
use App\Http\Controllers\SearchController;
use Illuminate\Support\Facades\Route;

$slug = '[a-z0-9]+(?:-[a-z0-9]+)*';

// Laravel serves one Blade shell; Vite mounts the React invitation or dashboard into it.
Route::get('/', [InvitationController::class, 'home'])->name('home');
Route::get('/robots.txt', [SearchController::class, 'robots']);
Route::get('/sitemap.xml', [SearchController::class, 'sitemap']);
Route::get('/samples/{event}', [InvitationController::class, 'sample'])->name('samples');
foreach (['create' => 'Create your invitation', 'login' => 'Sign in', 'forgot-password' => 'Reset your password', 'dashboard' => 'Your invitation'] as $page => $title) {
    Route::view("/{$page}", 'app', ['page' => $page, 'title' => "{$title} | EventDay PH"])->name($page);
}
Route::view('/reset-password/{token}', 'app', ['page' => 'reset-password', 'title' => 'Choose a new password | EventDay PH'])->name('password.reset');

Route::get('/auth/google', [GoogleController::class, 'redirect']);
Route::get('/auth/google/callback', [GoogleController::class, 'callback']);

Route::prefix('api')->group(function () use ($slug) {
    Route::get('session', [AuthController::class, 'session']);
    Route::get('slug', [AuthController::class, 'slug'])->middleware('throttle:60,1,slug');
    Route::post('register', [AuthController::class, 'register'])->middleware('throttle:20,60,register');
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:30,1,login');
    Route::post('logout', [AuthController::class, 'logout']);
    Route::post('forgot', [AuthController::class, 'forgot'])->middleware('throttle:5,10,forgot');
    Route::post('reset', [AuthController::class, 'reset'])->middleware('throttle:10,10,reset');

    Route::get('w/{slug}/invite', [RsvpController::class, 'invite'])->where('slug', $slug)->middleware('throttle:60,1,invite');
    Route::post('w/{slug}/rsvp', [RsvpController::class, 'store'])->where('slug', $slug)->middleware('throttle:30,1,rsvp');

    Route::post('webhooks/paymongo', [PaymentController::class, 'webhook'])->middleware('throttle:120,1,webhook');

    Route::middleware('auth')->group(function () {
        Route::prefix('my')->controller(MyWeddingController::class)->group(function () {
            Route::get('wedding', 'show');
            Route::put('wedding', 'update');
            Route::put('event', 'changeEvent');
            Route::put('settings', 'settings');
            Route::post('upload', 'upload')->middleware('throttle:60,1,upload');
            Route::get('guests', 'guests');
            Route::post('invites', 'storeInvite');
            Route::delete('invites/{id}', 'destroyInvite')->whereNumber('id');
            Route::delete('rsvps/{id}', 'destroyRsvp')->whereNumber('id');
            Route::get('export', 'export');
        });
        Route::post('my/events', [AuthController::class, 'addEvent'])->middleware('throttle:10,60,add-event');
        Route::put('my/password', [AuthController::class, 'changePassword'])->middleware('throttle:10,10,password');
        Route::post('my/payment', [PaymentController::class, 'create'])->middleware('throttle:10,5,qr');
        Route::get('my/payment', [PaymentController::class, 'status'])->middleware('throttle:40,1,paystatus');
        Route::get('my/payment/maya', [PaymentController::class, 'maya'])->middleware('throttle:40,1,maya');
        Route::post('my/payment/receipt', [PaymentController::class, 'sendReceipt'])->middleware('throttle:10,60,receipt');
        Route::get('owner/payments/{payment}/receipt', [OwnerController::class, 'receipt'])->whereNumber('payment');
        Route::post('owner/payments/{payment}/review', [OwnerController::class, 'review'])->whereNumber('payment');
        Route::get('owner/visits', [OwnerController::class, 'visits'])->middleware('throttle:60,1,visits');
        Route::get('owner/pricing', [OwnerController::class, 'pricing']);
        Route::put('owner/pricing', [OwnerController::class, 'savePricing']);
        Route::post('owner/weddings/{wedding}/paid', [OwnerController::class, 'markPaid'])->whereNumber('wedding');
        Route::get('owner/weddings', [OwnerController::class, 'index']);
        Route::put('owner/weddings/{wedding}', [OwnerController::class, 'suspend'])->whereNumber('wedding');
        Route::delete('owner/weddings/{wedding}', [OwnerController::class, 'destroy'])->whereNumber('wedding')->middleware('throttle:30,1,owner-delete');
        // Chat between each couple and the owner
        Route::get('my/messages', [ChatController::class, 'mine'])->middleware('throttle:120,1,chat-read');
        Route::post('my/messages', [ChatController::class, 'sendMine'])->middleware('throttle:40,1,chat-send');
        Route::get('messages/unread', [ChatController::class, 'unread'])->middleware('throttle:120,1,chat-unread');
        Route::get('owner/chats', [ChatController::class, 'inbox'])->middleware('throttle:120,1,chat-inbox');
        Route::get('owner/chats/{wedding}', [ChatController::class, 'conversation'])->whereNumber('wedding')->middleware('throttle:120,1,chat-read');
        Route::post('owner/chats/{wedding}', [ChatController::class, 'reply'])->whereNumber('wedding')->middleware('throttle:60,1,chat-send');
    });
});

// Last, so a couple's address can never shadow the pages above (those names are also reserved in App\Models\Wedding).
Route::get('/{slug}/calendar.ics', [InvitationController::class, 'calendar'])->where('slug', $slug);
Route::get('/{slug}', [InvitationController::class, 'show'])->where('slug', $slug)->name('invitation');

Route::fallback(fn () => abort(404));
