<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** A different person means a different browser session. */
    public function actingAs(\Illuminate\Contracts\Auth\Authenticatable $user, $guard = null)
    {
        $this->app['session']->flush();

        return parent::actingAs($user, $guard);
    }

    /** Each test has its own database, so settings read in an earlier test must not carry over. */
    protected function setUp(): void
    {
        parent::setUp();
        \App\Support\Billing::forget();
    }

    /** The same price for every kind of event, with no promo unless one is given. */
    protected function priceAll(int $price, int $days = 5, array $promo = []): void
    {
        \App\Support\Billing::savePrices(array_fill_keys(\App\Support\Events::ids(), ['price' => $price] + $promo), $days);
    }
}
