<?php

namespace Tests\Feature;

use App\Http\Middleware\CountVisit;
use App\Models\User;
use App\Models\Wedding;
use App\Support\WeddingContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class VisitTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

    private function owner(): User
    {
        $owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'password123']);
        $owner->forceFill(['is_owner' => true])->save();

        return $owner;
    }

    private function couple(): User
    {
        $user = User::create(['name' => 'Ana & Ben', 'email' => 'ana@example.com', 'password' => 'password123']);
        $user->wedding()->create(['slug' => Wedding::freeSlug('Ana', 'Ben'), 'content' => WeddingContent::forCouple('Ana', 'Ben', null)]);

        return $user->fresh();
    }

    public function test_each_browser_counts_once_a_day_per_page(): void
    {
        $first = $this->withHeaders(['User-Agent' => self::PHONE])->get('/?fbclid=abc');
        $first->assertOk()->assertCookie(CountVisit::COOKIE);
        $id = $first->getCookie(CountVisit::COOKIE)->getValue();

        // The same browser again, and on to the create page: still one visitor
        $this->withCookie(CountVisit::COOKIE, $id)->withHeaders(['User-Agent' => self::PHONE])->get('/')->assertOk();
        $this->withCookie(CountVisit::COOKIE, $id)->withHeaders(['User-Agent' => self::PHONE, 'Referer' => url('/')])->get('/create')->assertOk();
        // A second browser (no cookie yet) from Google
        $this->unencryptedCookies = [];
        $this->defaultCookies = [];
        $this->withHeaders(['User-Agent' => self::PHONE, 'Referer' => 'https://www.google.com/'])->get('/')->assertOk();

        $this->assertSame(3, DB::table('visits')->count());
        $this->assertSame(2, DB::table('visits')->distinct()->count('visitor'));
        $this->assertSame('facebook', DB::table('visits')->where(['visitor' => $id, 'page' => 'home'])->value('source'));
        $this->assertSame('site', DB::table('visits')->where(['visitor' => $id, 'page' => 'create'])->value('source'));

        $report = $this->actingAs($this->owner())->getJson('/api/owner/visits')->assertOk();
        $report->assertJsonPath('today', 2)->assertJsonPath('month', 2)->assertJsonPath('allTime', 2)
            ->assertJsonPath('funnel.create', 1)->assertJsonCount(30, 'daily')->assertJsonPath('daily.29.visitors', 2);
        $this->assertEqualsCanonicalizing([['name' => 'facebook', 'visitors' => 1], ['name' => 'site', 'visitors' => 1], ['name' => 'google', 'visitors' => 1]], $report->json('sources'));
    }

    public function test_robots_the_owner_couples_and_previews_are_not_counted(): void
    {
        $couple = $this->couple();
        $slug = $couple->wedding->slug;

        $this->withHeaders(['User-Agent' => 'facebookexternalhit/1.1'])->get('/')->assertOk();
        $this->withHeaders(['User-Agent' => 'Mozilla/5.0 (compatible; Googlebot/2.1)'])->get("/{$slug}")->assertOk();
        $this->withHeaders(['User-Agent' => ''])->get('/')->assertOk();
        $this->actingAs($couple)->withHeaders(['User-Agent' => self::PHONE])->get("/{$slug}")->assertOk();
        $this->withHeaders(['User-Agent' => self::PHONE])->get("/{$slug}?preview=1")->assertOk();
        $this->actingAs($this->owner())->withHeaders(['User-Agent' => self::PHONE])->get('/')->assertOk();
        $this->getJson('/api/session')->assertOk();
        $this->assertSame(0, DB::table('visits')->count());

        // A guest opening the couple's invitation is counted
        auth()->logout();
        $this->app['session']->flush();
        $this->withHeaders(['User-Agent' => self::PHONE])->get("/{$slug}")->assertOk();
        $this->assertSame('invitation', DB::table('visits')->value('page'));
    }

    public function test_only_the_owner_sees_visitors(): void
    {
        $this->getJson('/api/owner/visits')->assertUnauthorized();
        $this->actingAs($this->couple())->getJson('/api/owner/visits')->assertForbidden();
    }
}
