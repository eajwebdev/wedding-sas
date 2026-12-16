<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Database\Seeders\DecemberSaleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Tests\TestCase;

class BillingTest extends TestCase
{
    use RefreshDatabase;

    private string $intentStatus = 'awaiting_next_action';

    private int $intentAmount = 49900;

    private bool $payMongoDown = false;

    private string $uploads;

    protected function setUp(): void
    {
        parent::setUp();
        $this->uploads = storage_path('framework/testing/billing');
        config(['wedding.upload_path' => $this->uploads, 'services.paymongo.secret' => 'sk_test_x', 'services.google.client_id' => null]);
        Billing::save(499, 5);
        $n = 0;
        Http::preventStrayRequests();
        Http::fake(function ($request) use (&$n) {
            if ($this->payMongoDown) {
                return Http::response([], 500);
            }
            $url = $request->url();

            return match (true) {
                str_ends_with($url, '/attach') => Http::response(['data' => ['attributes' => ['next_action' => ['code' => ['image_url' => 'aGk=', 'test_url' => 'https://test.example/pay']]]]]),
                str_ends_with($url, '/payment_methods') => Http::response(['data' => ['id' => 'pm_1']]),
                str_ends_with($url, '/payment_intents') => Http::response(['data' => ['id' => 'pi_'.(++$n), 'attributes' => ['client_key' => 'ck']]]),
                default => Http::response(['data' => ['attributes' => ['status' => $this->intentStatus, 'amount' => $this->intentAmount]]]),
            };
        });
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->uploads);
        parent::tearDown();
    }

    private function couple(string $email = 'chela@example.com', string $first = 'Chela'): User
    {
        $user = User::create(['name' => $first, 'email' => $email, 'password' => 'password123']);
        $user->wedding()->create(['slug' => Wedding::freeSlug($first, 'Maria'), 'content' => WeddingContent::forCouple($first, 'Maria', null), 'trial_ends_at' => now()->addDays(5)]);
        File::ensureDirectoryExists("{$this->uploads}/{$user->wedding->id}");
        File::put("{$this->uploads}/{$user->wedding->id}/a.jpg", 'x');

        return $user->fresh();
    }

    private function owner(): User
    {
        $owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'password123']);
        $owner->forceFill(['is_owner' => true])->save();

        return $owner;
    }

    private function pageData(string $path): array
    {
        preg_match('~id="wedding-data">(.*?)</script>~s', $this->get($path)->assertOk()->getContent(), $m);

        return json_decode($m[1], true);
    }

    public function test_unpaid_invitations_show_everything_but_hide_replies_until_paid(): void
    {
        $user = $this->couple();
        $page = $this->pageData('/chela-and-maria');
        $this->assertCount(10, $page['content']['sections']); // guests see all of it...
        $this->assertNotEmpty($page['content']['faq']);
        $this->assertNotEmpty($page['content']['gifts']['items']);
        $this->assertSame(499, $page['trial']['price']); // ...with the "not paid" reminders
        $this->assertNotNull($this->pageData('/chela-and-maria?preview=1')['trial']); // a guest can't use the preview to get rid of them
        $this->postJson('/api/w/chela-and-maria/rsvp', ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1, 'message' => 'See you!'])->assertOk();
        $this->assertDatabaseCount('rsvps', 1);

        // The couple learn that someone replied, not who.
        $this->actingAs($user);
        $this->getJson('/api/my/guests')->assertOk()->assertJson(['rsvps' => [], 'hiddenReplies' => 1]);
        $this->get('/api/my/export')->assertStatus(402);
        $this->assertNull($this->pageData('/chela-and-maria?preview=1')['trial']); // no reminders in their own preview
        $this->assertNotNull($this->pageData('/chela-and-maria')['trial']);

        $this->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 499, 'image' => 'data:image/png;base64,aGk=', 'test' => true, 'testUrl' => 'https://test.example/pay']);
        $this->postJson('/api/my/payment')->assertOk();
        $this->assertDatabaseCount('payments', 1); // the same QR code is reused
        $this->getJson('/api/my/payment')->assertExactJson(['paid' => false]);

        $this->intentStatus = 'succeeded';
        $this->intentAmount = 100;
        $this->getJson('/api/my/payment')->assertExactJson(['paid' => false]); // too little
        $this->intentAmount = 49900;
        $this->getJson('/api/my/payment')->assertExactJson(['paid' => true]);
        $this->actingAs($user->fresh())->getJson('/api/my/wedding')->assertJsonPath('trial', null)->assertJsonPath('paid', true);
        $open = $this->pageData('/chela-and-maria');
        $this->assertNull($open['trial']);
        $this->assertCount(10, $open['content']['sections']);
        $this->getJson('/api/my/guests')->assertOk()->assertJsonPath('hiddenReplies', null)->assertJsonPath('rsvps.0.guestName', 'Juan')->assertJsonPath('rsvps.0.message', 'See you!');
        $this->get('/api/my/export')->assertOk()->assertSee('Juan');

        $this->travel(30)->days();
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->assertDatabaseCount('weddings', 1);
    }

    public function test_webhook_is_only_believed_when_paymongo_agrees(): void
    {
        $this->actingAs($this->couple())->postJson('/api/my/payment')->assertOk();
        $event = ['data' => ['attributes' => ['type' => 'payment.paid', 'data' => ['id' => 'pay_1', 'attributes' => ['payment_intent_id' => 'pi_1', 'status' => 'paid']]]]];
        $this->postJson('/api/webhooks/paymongo', $event)->assertOk();
        $this->assertNull(Wedding::first()->paid_at); // forged
        $this->postJson('/api/webhooks/paymongo', ['junk' => true])->assertOk();
        $this->intentStatus = 'succeeded';
        $this->postJson('/api/webhooks/paymongo', $event)->assertOk();
        $this->assertNotNull(Wedding::first()->paid_at);
    }

    public function test_unpaid_accounts_are_deleted_with_everything_they_own(): void
    {
        $chela = $this->couple();
        $ana = $this->couple('ana@example.com', 'Ana');
        $this->actingAs($chela)->postJson('/api/my/invites', ['name' => 'Santos', 'seats' => 2])->assertCreated();
        DB::table('rsvps')->insert(['wedding_id' => $chela->wedding->id, 'guest_name' => 'Juan', 'attendance' => 'yes', 'guest_count' => 1, 'created_at' => now()]);
        $this->postJson('/api/my/payment')->assertOk();
        $ana->wedding->update(['trial_ends_at' => now()->addDays(9)]);

        $this->travel(4)->days();
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->travel(2)->days();
        $this->artisan('weddings:purge-unpaid')->assertSuccessful();

        $this->assertSame(['ana@example.com'], User::pluck('email')->all());
        foreach (['invites', 'rsvps', 'payments'] as $table) {
            $this->assertDatabaseCount($table, 0);
        }
        $this->assertDirectoryDoesNotExist("{$this->uploads}/{$chela->wedding->id}");
        $this->assertDirectoryExists("{$this->uploads}/{$ana->wedding->id}");
        $this->get('/chela-and-maria')->assertNotFound();
    }

    public function test_nobody_is_deleted_by_mistake(): void
    {
        $user = $this->couple();
        $this->actingAs($user)->postJson('/api/my/payment')->assertOk();
        $this->travel(6)->days();

        $this->payMongoDown = true; // can't check for a payment
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->payMongoDown = false;

        config(['services.paymongo.secret' => null]); // no way to pay
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->assertSame(['endsAt' => null, 'price' => 499, 'regular' => 499, 'sale' => null], $this->pageData('/chela-and-maria')['trial']); // still locked
        $this->postJson('/api/my/payment')->assertStatus(422);
        config(['services.paymongo.secret' => 'sk_test_x']);

        $this->postJson('/api/my/payment')->assertOk(); // a fresh QR code, still payable
        $this->assertSame(0, Billing::purgeUnpaid());

        $this->intentStatus = 'succeeded'; // paid, but the webhook never arrived
        $this->travel(2)->hours();
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->assertNotNull($user->wedding->fresh()->paid_at);
    }

    public function test_price_comes_from_the_settings_file_until_the_owner_saves_one(): void
    {
        DB::table('settings')->delete();
        config(['wedding.price' => 3499, 'wedding.trial_days' => 7]);
        $this->getJson('/api/session')->assertJsonPath('pricing', ['price' => 3499, 'regular' => 3499, 'sale' => null, 'days' => 7]);
        $this->actingAs($this->couple())->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 3499]);
        $this->assertDatabaseHas('payments', ['amount' => 349900]);
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/payment_intents') && $r['data']['attributes']['amount'] === 349900);

        Billing::save(0, 5); // a saved 0 still means free
        $this->assertFalse(Billing::enabled());
    }

    public function test_reminders_show_even_before_paymongo_is_connected(): void
    {
        config(['services.paymongo.secret' => null]);
        $this->getJson('/api/session')->assertJsonPath('pricing', ['price' => 499, 'regular' => 499, 'sale' => null, 'days' => null]);
        $this->postJson('/api/register', ['first' => 'Ana', 'second' => 'Ben', 'phone' => '09171234567', 'address' => 'Dumaguete City', 'email' => 'ana@example.com', 'password' => 'password123'])->assertCreated();
        $page = $this->pageData('/ana-and-ben');
        $this->assertCount(10, $page['content']['sections']);
        $this->assertSame(['endsAt' => null, 'price' => 499, 'regular' => 499, 'sale' => null], $page['trial']);
        $this->postJson('/api/w/ana-and-ben/rsvp', ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1])->assertOk();
        $this->getJson('/api/my/guests')->assertJson(['rsvps' => [], 'hiddenReplies' => 1]);
        $this->travel(60)->days();
        $this->assertSame(0, Billing::purgeUnpaid());

        config(['services.paymongo.secret' => 'sk_test_x']); // connected later: the full trial starts now, not at sign-up
        $this->assertNotNull($this->pageData('/ana-and-ben')['trial']['endsAt']);
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->assertTrue(Wedding::first()->trial_ends_at->isFuture());
    }

    public function test_owner_sets_the_price(): void
    {
        $user = $this->couple();
        $this->actingAs($user)->getJson('/api/owner/pricing')->assertForbidden();
        $this->actingAs($user)->putJson('/api/owner/pricing', ['price' => 1, 'days' => 60])->assertForbidden();
        $this->actingAs($user)->postJson("/api/owner/weddings/{$user->wedding->id}/paid")->assertForbidden();

        $owner = $this->owner();
        $this->actingAs($owner)->putJson('/api/owner/pricing', ['price' => -1, 'days' => 0])->assertStatus(422);
        $this->actingAs($owner)->putJson('/api/owner/pricing', ['price' => 799, 'days' => 3])->assertOk()->assertJson(['price' => 799, 'days' => 3, 'enabled' => true]);
        $this->actingAs($owner)->postJson("/api/owner/weddings/{$user->wedding->id}/paid")->assertOk();
        $this->actingAs($owner)->getJson('/api/owner/pricing')->assertJson(['collected' => 799, 'paidCount' => 1]);
        $this->assertNotNull($user->wedding->fresh()->paid_at);

        Billing::save(0, 5);
        $this->couple('ana@example.com', 'Ana');
        $this->assertNull($this->pageData('/ana-and-maria')['trial']);
    }

    private function google(string $id, string $email, bool $verified = true): void
    {
        config(['services.google.client_id' => 'id', 'services.google.client_secret' => 'secret']);
        $user = (new GoogleUser)->setRaw(['email_verified' => $verified, 'given_name' => 'Chela'])->map(['id' => $id, 'email' => $email, 'name' => 'Chela Cruz']);
        Socialite::shouldReceive('driver->user')->andReturn($user);
    }

    public function test_a_sale_lowers_the_price_until_its_last_day(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-16 10:00', 'Asia/Manila'));
        (new DecemberSaleSeeder)->run();
        $this->assertSame(1999, Billing::price());
        $this->assertSame(['price' => 1999, 'regular' => 3499, 'sale' => ['name' => 'December Sale', 'endsAt' => '2026-12-31T23:59:59+08:00']], Billing::offer());

        // Everyone who sees a price sees the sale: visitors of the sample, people signing up, and couples on trial.
        Wedding::create(['user_id' => $this->owner()->id, 'slug' => 'sample', 'is_sample' => true, 'content' => WeddingContent::sample()]);
        $this->assertSame(3499, $this->pageData('/')['offer']['regular']);
        $this->getJson('/api/session')->assertJsonPath('pricing.price', 1999)->assertJsonPath('pricing.sale.name', 'December Sale');
        $this->actingAs($this->couple());
        $this->getJson('/api/my/wedding')->assertJsonPath('trial.price', 1999)->assertJsonPath('trial.regular', 3499);
        $this->intentAmount = 199900;
        $this->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 1999]);

        // The last minute of December 31 in Manila is still on sale; the next one is not.
        $this->travelTo(CarbonImmutable::parse('2026-12-31 23:59', 'Asia/Manila'));
        $this->assertSame(1999, Billing::price());
        $this->travelTo(CarbonImmutable::parse('2027-01-01 00:00', 'Asia/Manila'));
        $this->assertSame(3499, Billing::price());
        $this->assertNull(Billing::offer()['sale']);
        $this->getJson('/api/my/wedding')->assertJsonPath('trial.price', 3499)->assertJsonPath('trial.sale', null);
    }

    public function test_owner_sets_a_sale(): void
    {
        $this->actingAs($this->owner());
        $this->putJson('/api/owner/pricing', ['price' => 3499, 'days' => 5, 'salePrice' => 3999, 'saleEnds' => '2099-12-31'])->assertStatus(422);
        $this->putJson('/api/owner/pricing', ['price' => 3499, 'days' => 5, 'salePrice' => 1499, 'saleEnds' => null])->assertStatus(422);
        $this->putJson('/api/owner/pricing', ['price' => 3499, 'days' => 5, 'salePrice' => 1499, 'saleName' => 'Holiday Sale', 'saleEnds' => '2099-12-31'])
            ->assertOk()->assertJson(['price' => 3499, 'salePrice' => 1499, 'saleName' => 'Holiday Sale', 'saleOn' => true]);
        $this->assertSame(1499, Billing::price());
        $this->putJson('/api/owner/pricing', ['price' => 3499, 'days' => 5, 'salePrice' => 0, 'saleEnds' => null])->assertOk()->assertJson(['saleOn' => false]);
        $this->assertSame(3499, Billing::price());
    }

    public function test_google_sign_up_then_phone_and_address(): void
    {
        $this->google('g1', 'Chela@gmail.com');
        $form = ['first' => 'Chela', 'second' => 'Maria', 'phone' => '0917 123 4567', 'address' => 'Dumaguete City'];
        $this->postJson('/api/register', $form + ['email' => 'x@example.com', 'password' => 'password123'])->assertStatus(422);
        $this->get('/auth/google/callback')->assertRedirect('/create');
        $this->assertDatabaseCount('users', 0);
        $this->getJson('/api/session')->assertJsonPath('signup', ['email' => 'chela@gmail.com', 'first' => 'Chela'])->assertJsonPath('pricing.price', 499);
        $this->postJson('/api/register', ['phone' => 'none'] + $form)->assertStatus(422)->assertJsonValidationErrors('phone');
        $this->postJson('/api/register', ['address' => ''] + $form)->assertStatus(422)->assertJsonValidationErrors('address');
        $this->postJson('/api/register', $form + ['email' => 'someone@else.com', 'google_id' => 'zz'])->assertCreated();

        $user = User::first();
        $this->assertSame(['chela@gmail.com', 'g1', '0917 123 4567', 'Dumaguete City', null], [$user->email, $user->google_id, $user->phone, $user->address, $user->password]);
        $this->assertEqualsWithDelta(now()->addDays(5)->timestamp, $user->wedding->trial_ends_at->timestamp, 5);
        $this->getJson('/api/my/wedding')->assertOk();

        $this->postJson('/api/logout')->assertOk();
        $this->postJson('/api/login', ['email' => 'chela@gmail.com', 'password' => ''])->assertStatus(422);
        $this->get('/auth/google/callback')->assertRedirect('/dashboard');
        $this->assertDatabaseCount('users', 1);
    }

    public function test_google_takes_over_an_account_made_with_the_same_email(): void
    {
        $user = $this->couple('chela@gmail.com');
        $this->postJson('/api/login', ['email' => 'chela@gmail.com', 'password' => 'password123'])->assertOk();
        $this->getJson('/api/my/wedding')->assertOk();
        $before = session()->all();
        $this->google('g1', 'chela@gmail.com');
        $this->get('/auth/google/callback')->assertRedirect('/dashboard');
        $this->assertAuthenticatedAs($user);
        $this->getJson('/api/my/wedding')->assertOk();
        $this->postJson('/api/logout')->assertOk();
        $this->postJson('/api/login', ['email' => 'chela@gmail.com', 'password' => 'password123'])->assertStatus(422); // the old password no longer works
        auth()->forgetGuards();
        $this->withSession($before)->getJson('/api/my/wedding')->assertUnauthorized(); // nor does a session opened with it
    }

    public function test_unverified_google_email_is_refused(): void
    {
        $this->couple('chela@gmail.com');
        $this->google('g1', 'chela@gmail.com', false);
        $this->get('/auth/google/callback')->assertRedirect('/login?google=failed');
        $this->assertGuest();
    }
}
