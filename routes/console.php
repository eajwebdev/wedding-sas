<?php

use App\Console\ProductionCheck;
use App\Support\Billing;
use App\Support\Events;
use App\Support\Landing;
use App\Support\WeddingContent;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('weddings:purge-unpaid', function () {
    $this->info(Billing::purgeUnpaid().' unpaid invitation(s) deleted.');
})->purpose('Delete invitations whose trial ended without payment');

Schedule::command('weddings:purge-unpaid')->hourly();

Artisan::command('landing:photos', function () {
    $photos = collect(Events::all())->flatMap(fn ($spec, $id) => [$spec['image'], WeddingContent::sample($id)['photos'][0]['src'] ?? null])
        ->push('/images/walking-sunset.jpg')->filter()->unique(); // the last one is on the wedding sample
    $photos->each(fn ($src) => Landing::shrink($src));
    $this->info("{$photos->count()} photos made small in public/images/small.");
})->purpose('Make the small copies of the photos on the home page (after changing a sample photo; then commit them)');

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
