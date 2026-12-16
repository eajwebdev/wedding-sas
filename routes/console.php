<?php

use App\Console\ProductionCheck;
use App\Support\Billing;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('weddings:purge-unpaid', function () {
    $this->info(Billing::purgeUnpaid().' unpaid invitation(s) deleted.');
})->purpose('Delete invitations whose trial ended without payment');

Schedule::command('weddings:purge-unpaid')->hourly();

Artisan::command('weddings:check', function () {
    $failed = 0;
    foreach (ProductionCheck::run() as $check) {
        [$ok, $what, $fix] = $check;
        if ($check[3] ?? false) {
            $this->line("  • {$what}");
        } elseif ($ok) {
            $this->line("  <fg=green>✓</> {$what}");
        } else {
            $failed++;
            $this->line("  <fg=red>✗</> {$what}\n      <fg=yellow>{$fix}</>");
        }
    }
    $this->newLine();
    $failed ? $this->error("{$failed} thing(s) to fix before taking real couples.") : $this->info('Ready for real couples.');

    return $failed ? 1 : 0;
})->purpose('Check that the live site is set up for real couples and payments');
