<?php

return [

    // Most seats one personal invite link can hold.
    'max_invite_seats' => 20,

    // Couples' photos and music, in one folder per wedding.
    'upload_path' => env('UPLOAD_PATH', public_path('uploads')),

    // Payment receipts couples send. Not under public/: only the site owner can open them.
    'receipt_path' => env('RECEIPT_PATH', storage_path('app/private/receipts')),

    // One-time price in whole pesos of every kind of event (0 = free) and the trial length, until the owner saves others
    // under "Price & payments" in the dashboard, where each kind of event has its own price and promo.
    'price' => 1799,

    // The promo every kind of event starts with, until the owner saves others there. It ends by itself after its last day.
    'promo' => ['price' => 799, 'name' => 'New Year Promo', 'ends' => '2027-01-31'],
    'trial_days' => max(1, (int) env('TRIAL_DAYS', 5)),

    // One account can hold many events. This is how many may be unpaid at the same time.
    'max_unpaid_events' => 5,

    // The site owner's account, created by `php artisan db:seed` (password hashed).
    'owner_email' => env('OWNER_EMAIL'),
    'owner_password' => env('OWNER_PASSWORD'),

];
