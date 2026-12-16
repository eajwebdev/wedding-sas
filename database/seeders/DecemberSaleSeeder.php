<?php

namespace Database\Seeders;

use App\Support\Billing;
use Illuminate\Database\Seeder;

/**
 * December Sale: invitations cost ₱1,999 instead of the regular ₱3,499 until the end of December 31, 2026 (Philippine time).
 * After that the regular price applies by itself. The owner can change all of it under "Price & payments".
 *
 *   php artisan db:seed --class=DecemberSaleSeeder
 */
class DecemberSaleSeeder extends Seeder
{
    public function run(): void
    {
        Billing::save(3499, Billing::trialDays());
        Billing::saveSale(1999, 'December Sale', '2026-12-31');
        $this->command?->info('December Sale is on: ₱1,999 instead of ₱3,499 until December 31, 2026.');
    }
}
