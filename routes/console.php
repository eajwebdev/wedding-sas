<?php

use App\Support\Billing;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('weddings:purge-unpaid', function () {
    $this->info(Billing::purgeUnpaid().' unpaid invitation(s) deleted.');
})->purpose('Delete invitations whose trial ended without payment');

Schedule::command('weddings:purge-unpaid')->hourly();
