<?php

return [

    // Most seats one personal invite link can hold.
    'max_invite_seats' => 20,

    // Couples' photos and music, in one folder per wedding.
    'upload_path' => env('UPLOAD_PATH', public_path('uploads')),

    // One-time price in whole pesos (0 = free) and trial length, until the owner saves others in the dashboard.
    'price' => (int) env('INVITATION_PRICE', 2499),
    'trial_days' => max(1, (int) env('TRIAL_DAYS', 5)),

    // The site owner's account, created by `php artisan db:seed` (password hashed).
    'owner_email' => env('OWNER_EMAIL'),
    'owner_password' => env('OWNER_PASSWORD'),

];
