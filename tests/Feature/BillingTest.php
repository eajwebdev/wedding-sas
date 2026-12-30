<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Events;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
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
        config(['wedding.upload_path' => $this->uploads, 'wedding.receipt_path' => "{$this->uploads}/receipts", 'services.paymongo.secret' => 'sk_test_x', 'services.google.client_id' => null]);
        $this->priceAll(499, 5);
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
        $this->assertCount(12, $page['content']['sections']); // guests see all of it...
        $this->assertNotEmpty($page['content']['faq']);
        $this->assertNotEmpty($page['content']['gifts']['items']);
        $this->assertSame(499, $page['trial']['price']); // ...with the "not paid" reminders
        $this->assertNotNull($this->pageData('/chela-and-maria?preview=1')['trial']); // a guest can't use the preview to get rid of them
        $this->postJson('/api/w/chela-and-maria/rsvp', ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1, 'message' => 'See you!'])->assertOk();
        $this->assertDatabaseCount('rsvps', 1);

        // The couple see who replied, and what they said, even before paying.
        $this->actingAs($user);
        $this->getJson('/api/my/guests')->assertOk()->assertJsonPath('hiddenReplies', null)->assertJsonPath('rsvps.0.guestName', 'Juan')->assertJsonPath('rsvps.0.message', 'See you!');
        $this->get('/api/my/export')->assertOk()->assertSee('Juan');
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
        $this->assertCount(12, $open['content']['sections']);
        $this->getJson('/api/my/guests')->assertOk()->assertJsonPath('hiddenReplies', null)->assertJsonPath('rsvps.0.guestName', 'Juan')->assertJsonPath('rsvps.0.message', 'See you!');
        $this->get('/api/my/export')->assertOk()->assertSee('Juan');

        $this->travel(30)->days();
        $this->assertSame(0, Billing::purgeUnpaid());
        $this->assertDatabaseCount('weddings', 1);
    }

    private function sendReceipt(User $user, string $reference = ''): \Illuminate\Testing\TestResponse
    {
        return $this->actingAs($user)->post('/api/my/payment/receipt', ['file' => UploadedFile::fake()->image('receipt.png', 400, 900), 'reference' => $reference], ['Accept' => 'application/json']);
    }

    public function test_a_maya_receipt_opens_the_invitation_only_after_the_owner_approves(): void
    {
        config(['services.paymongo.secret' => null]);
        $user = $this->couple();
        $owner = $this->owner();
        $this->actingAs($user)->getJson('/api/my/payment/maya')->assertOk()->assertJson(['paid' => false, 'receipt' => null])->assertJsonPath('qr', Billing::mayaQr());
        $this->assertNotNull(Billing::mayaQr());
        $this->post('/api/my/payment/receipt', ['file' => UploadedFile::fake()->create('x.jpg', 5)], ['Accept' => 'application/json'])->assertStatus(422); // not a picture
        $this->post('/api/my/payment/receipt', [], ['Accept' => 'application/json'])->assertStatus(422);
        $this->assertDatabaseCount('payments', 0);

        $this->sendReceipt($user, 'ABC123')->assertCreated()->assertJsonPath('receipt.status', 'review')->assertJsonPath('receipt.amount', 499);
        $this->sendReceipt($user)->assertStatus(422); // one at a time
        $this->assertCount(1, File::files("{$this->uploads}/receipts/{$user->wedding->id}"));
        $payment = $user->wedding->payments()->first();

        // Sending it opens nothing, and a couple can neither approve it nor look at receipts.
        $this->assertNotNull($this->pageData('/chela-and-maria')['trial']);
        $this->getJson('/api/my/payment')->assertExactJson(['paid' => false]);
        $this->postJson("/api/owner/payments/{$payment->id}/review", ['approve' => true])->assertForbidden();
        $this->getJson("/api/owner/payments/{$payment->id}/receipt")->assertForbidden();
        $this->getJson('/api/my/wedding')->assertJsonPath('receipt.status', 'review')->assertJsonPath('toReview', 0);

        $this->actingAs($owner)->getJson('/api/owner/weddings')->assertJsonPath('weddings.0.receipt.reference', 'ABC123');
        $this->assertSame(1, Billing::toReview());
        $this->get("/api/owner/payments/{$payment->id}/receipt")->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->postJson("/api/owner/payments/{$payment->id}/review", ['approve' => false, 'note' => 'Not received yet.'])->assertOk();
        $this->assertNull($user->wedding->fresh()->paid_at);

        $this->actingAs($user)->getJson('/api/my/payment/maya')->assertJsonPath('receipt.status', 'declined')->assertJsonPath('receipt.note', 'Not received yet.');
        $this->sendReceipt($user)->assertCreated();
        $this->priceAll(999, 5); // the price on the day they paid still counts
        $second = $user->wedding->payments()->latest('id')->first();
        $this->actingAs($owner)->postJson("/api/owner/payments/{$second->id}/review", ['approve' => true])->assertOk();
        $this->postJson("/api/owner/payments/{$second->id}/review", ['approve' => false])->assertStatus(422); // already decided
        $this->postJson("/api/owner/payments/{$payment->id}/review", ['approve' => true])->assertStatus(422);
        $this->getJson('/api/owner/pricing')->assertJson(['collected' => 499, 'paidCount' => 1]);
        $this->assertSame(0, Billing::toReview());
        $this->actingAs($user->fresh())->getJson('/api/my/payment/maya')->assertJson(['paid' => true]);
        $this->assertNull($this->pageData('/chela-and-maria')['trial']);
        $this->sendReceipt($user->fresh())->assertStatus(422); // nothing left to pay
    }

    public function test_a_waiting_receipt_stops_deletion_until_it_is_checked(): void
    {
        $user = $this->couple();
        $this->sendReceipt($user)->assertCreated();
        $this->travel(9)->days();
        $this->assertSame(0, Billing::purgeUnpaid());

        $this->actingAs($this->owner())->postJson('/api/owner/payments/'.$user->wedding->payments()->first()->id.'/review', ['approve' => false])->assertOk();
        $this->assertSame(0, Billing::purgeUnpaid()); // two days to send a better one
        $this->travel(3)->days();
        $this->assertSame(1, Billing::purgeUnpaid());
        $this->assertDirectoryDoesNotExist("{$this->uploads}/receipts/{$user->wedding->id}");
    }

    public function test_each_paid_couple_sees_only_their_own_replies(): void
    {
        $chela = $this->couple();
        $ana = $this->couple('ana@example.com', 'Ana');
        Wedding::query()->update(['paid_at' => now()]);
        // Replies arrive mixed, and both couples have a guest called Juan Cruz.
        foreach ([['chela', 'Juan Cruz', 'for Chela'], ['ana', 'Juan Cruz', 'for Ana'], ['ana', 'Liza Ramos', 'for Ana'], ['chela', 'Pedro Santos', 'for Chela'], ['ana', 'Nena Uy', 'for Ana']] as [$who, $name, $message]) {
            $this->postJson("/api/w/{$who}-and-maria/rsvp", ['guestName' => $name, 'attendance' => 'yes', 'guests' => 1, 'message' => $message])->assertOk();
        }
        // Even a guest who is signed in as another couple replies to the invitation they opened.
        $this->actingAs($ana->fresh())->postJson('/api/w/chela-and-maria/rsvp', ['guestName' => 'Ana Guest', 'attendance' => 'no', 'guests' => 0, 'message' => 'for Chela'])->assertOk();

        foreach ([[$chela, 'for Chela', ['Ana Guest', 'Juan Cruz', 'Pedro Santos']], [$ana, 'for Ana', ['Juan Cruz', 'Liza Ramos', 'Nena Uy']]] as [$user, $message, $names]) {
            $rsvps = collect($this->actingAs($user->fresh())->getJson('/api/my/guests')->assertOk()->assertJsonPath('hiddenReplies', null)->json('rsvps'));
            $this->assertSame($names, $rsvps->pluck('guestName')->sort()->values()->all());
            $this->assertSame([$message], $rsvps->pluck('message')->unique()->values()->all());
            $this->assertStringNotContainsString($message === 'for Ana' ? 'for Chela' : 'for Ana', $this->get('/api/my/export')->assertOk()->getContent());
        }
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
        Billing::forget();
        config(['wedding.price' => 3499, 'wedding.promo.price' => 0, 'wedding.trial_days' => 7]);
        $this->getJson('/api/session')->assertJsonPath('pricing.wedding', ['price' => 3499, 'regular' => 3499, 'sale' => null, 'days' => 7]);
        $this->actingAs($this->couple())->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 3499]);
        $this->assertDatabaseHas('payments', ['amount' => 349900]);
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/payment_intents') && $r['data']['attributes']['amount'] === 349900);

        $this->priceAll(0, 5); // a saved 0 still means free
        $this->assertFalse(Billing::enabled('wedding'));
    }

    public function test_reminders_show_even_before_paymongo_is_connected(): void
    {
        config(['services.paymongo.secret' => null]);
        $this->getJson('/api/session')->assertJsonPath('pricing.wedding', ['price' => 499, 'regular' => 499, 'sale' => null, 'days' => null]);
        $this->postJson('/api/register', ['first' => 'Ana', 'second' => 'Ben', 'phone' => '09171234567', 'address' => 'Dumaguete City', 'email' => 'ana@example.com', 'password' => 'password123'])->assertCreated();
        $page = $this->pageData('/ana-and-ben');
        $this->assertCount(12, $page['content']['sections']);
        $this->assertSame(['endsAt' => null, 'price' => 499, 'regular' => 499, 'sale' => null], $page['trial']);
        $this->postJson('/api/w/ana-and-ben/rsvp', ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1])->assertOk();
        $this->getJson('/api/my/guests')->assertJsonPath('hiddenReplies', null)->assertJsonPath('rsvps.0.guestName', 'Juan');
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
        $this->actingAs($user)->putJson('/api/owner/pricing', ['prices' => [['id' => 'wedding', 'price' => 1]], 'days' => 60])->assertForbidden();
        $this->actingAs($user)->postJson("/api/owner/weddings/{$user->wedding->id}/paid")->assertForbidden();

        $owner = $this->owner();
        $this->actingAs($owner)->putJson('/api/owner/pricing', ['prices' => [['id' => 'wedding', 'price' => -1]], 'days' => 5])->assertStatus(422);
        $this->actingAs($owner)->putJson('/api/owner/pricing', ['prices' => [['id' => 'wedding', 'price' => 799]], 'days' => 3])->assertOk()->assertJson(['prices' => [['id' => 'wedding', 'price' => 799]], 'days' => 3]);
        $this->actingAs($owner)->postJson("/api/owner/weddings/{$user->wedding->id}/paid")->assertOk();
        $this->actingAs($owner)->getJson('/api/owner/pricing')->assertJson(['collected' => 799, 'paidCount' => 1]);
        $this->assertNotNull($user->wedding->fresh()->paid_at);

        $this->priceAll(0, 5);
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
        $this->priceAll(3499, 5, ['salePrice' => 1999, 'saleName' => 'December Sale', 'saleEnds' => '2026-12-31']);
        $this->assertSame(1999, Billing::price('wedding'));
        $this->assertSame(['price' => 1999, 'regular' => 3499, 'sale' => ['name' => 'December Sale', 'endsAt' => '2026-12-31T23:59:59+08:00']], Billing::offer('wedding'));

        // Everyone who sees a price sees the sale: visitors of the sample, people signing up, and couples on trial.
        Wedding::create(['user_id' => $this->owner()->id, 'slug' => 'sample', 'is_sample' => true, 'content' => WeddingContent::sample()]);
        $this->assertSame(3499, $this->get('/')->assertOk()->viewData('data')['events']['wedding']['offer']['regular']);
        $this->getJson('/api/session')->assertJsonPath('pricing.wedding.price', 1999)->assertJsonPath('pricing.wedding.sale.name', 'December Sale');
        $this->actingAs($this->couple());
        $this->getJson('/api/my/wedding')->assertJsonPath('trial.price', 1999)->assertJsonPath('trial.regular', 3499);
        $this->intentAmount = 199900;
        $this->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 1999]);

        // The last minute of December 31 in Manila is still on sale; the next one is not.
        $this->travelTo(CarbonImmutable::parse('2026-12-31 23:59', 'Asia/Manila'));
        $this->assertSame(1999, Billing::price('wedding'));
        $this->travelTo(CarbonImmutable::parse('2027-01-01 00:00', 'Asia/Manila'));
        $this->assertSame(3499, Billing::price('wedding'));
        $this->assertNull(Billing::offer('wedding')['sale']);
        $this->getJson('/api/my/wedding')->assertJsonPath('trial.price', 3499)->assertJsonPath('trial.sale', null);
    }

    public function test_owner_sets_a_promo_for_one_kind_of_event(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-29 10:00', 'Asia/Manila'));
        $this->actingAs($this->owner());
        $save = fn (array $debut) => $this->putJson('/api/owner/pricing', ['days' => 5, 'prices' => [['id' => 'debut'] + $debut]]);
        $save(['price' => 3499, 'salePrice' => 3999, 'saleEnds' => '2027-01-31'])->assertStatus(422)->assertJsonPath('message', 'Debut: the promo price must be lower than the regular price.');
        $save(['price' => 3499, 'salePrice' => 1299, 'saleEnds' => null])->assertStatus(422);
        $save(['price' => 'free', 'salePrice' => 0])->assertStatus(422);
        $this->putJson('/api/owner/pricing', ['days' => 5, 'prices' => [['id' => 'picnic', 'price' => 1]]])->assertStatus(422);
        $this->assertSame(499, Billing::price('debut')); // nothing wrong was kept

        $save(['price' => 3499, 'salePrice' => 1299, 'saleName' => 'New Year Promo', 'saleEnds' => '2027-01-31'])->assertOk()
            ->assertJsonPath('prices.1', ['id' => 'debut', 'price' => 3499, 'salePrice' => 1299, 'saleName' => 'New Year Promo', 'saleEnds' => '2027-01-31', 'saleOn' => true]);
        $this->assertSame([1299, 499], [Billing::price('debut'), Billing::price('wedding')]); // the others keep theirs
        $this->assertNull($this->pageData('/samples/wedding')['offer']['sale']);
        $this->assertSame('New Year Promo', $this->pageData('/samples/debut')['offer']['sale']['name']);

        // A customer with both pays each its own price.
        $user = $this->couple();
        $debut = $this->actingAs($user)->postJson('/api/my/events', ['event' => 'debut', 'first' => 'Sofia'])->assertCreated()->json('id');
        $this->getJson('/api/my/wedding')->assertJsonPath('trial.price', 499);
        $this->withHeader('X-Event', (string) $debut)->getJson('/api/my/wedding')->assertJsonPath('trial.price', 1299)->assertJsonPath('trial.regular', 3499);
        $this->withHeader('X-Event', (string) $debut)->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 1299]);

        $this->travelTo(CarbonImmutable::parse('2027-02-01 00:00', 'Asia/Manila'));
        $this->assertSame(3499, Billing::price('debut'));
        $this->flushHeaders()->actingAs(User::where('is_owner', true)->first());
        $save(['price' => 3499, 'salePrice' => 0, 'saleEnds' => null])->assertOk()->assertJsonPath('prices.1.saleOn', false);
    }

    public function test_every_event_starts_at_2499_on_promo_for_799_until_the_end_of_january(): void
    {
        DB::table('settings')->delete();
        DB::table('settings')->insert([['key' => 'price', 'value' => '3499'], ['key' => 'sale_price', 'value' => '1999']]); // the old single price is not used any more
        Billing::forget();
        $this->travelTo(CarbonImmutable::parse('2027-01-31 23:59', 'Asia/Manila'));
        foreach (Events::ids() as $id) {
            $this->assertSame(['price' => 799, 'regular' => 2499, 'sale' => ['name' => 'January Offer', 'endsAt' => '2027-01-31T23:59:59+08:00']], Billing::offer($id));
        }
        $this->travelTo(CarbonImmutable::parse('2027-02-01 00:00', 'Asia/Manila'));
        foreach (Events::ids() as $id) {
            $this->assertSame(['price' => 2499, 'regular' => 2499, 'sale' => null], Billing::offer($id));
        }
        // Saving without a promo really means none: the starting one does not come back.
        $this->travelTo(CarbonImmutable::parse('2027-01-01 00:00', 'Asia/Manila'));
        $this->actingAs($this->owner())->putJson('/api/owner/pricing', ['days' => 5, 'prices' => [['id' => 'kids', 'price' => 999]]])->assertOk();
        $this->assertSame([999, 799], [Billing::price('kids'), Billing::price('wedding')]);
    }

    public function test_paying_for_a_cheap_event_does_not_buy_a_dearer_one(): void
    {
        Billing::savePrices(['wedding' => ['price' => 3499], 'kids' => ['price' => 799], 'party' => ['price' => 799]], 5);
        $user = $this->couple();
        $this->actingAs($user);
        $change = fn (string $to) => $this->putJson('/api/my/event', ['event' => $to]);
        $change('kids')->assertOk()->assertJsonPath('trial.price', 799); // not paid yet: free to change, and the price follows
        $change('wedding')->assertOk()->assertJsonPath('trial.price', 3499);
        $change('kids')->assertOk();
        $this->postJson('/api/my/payment')->assertOk()->assertJson(['amount' => 799]); // an open QR code for the cheap price
        $change('wedding')->assertStatus(422);
        $user->wedding->fresh()->update(['paid_at' => now()]);
        $this->actingAs($user->fresh());
        $change('wedding')->assertStatus(422);
        $change('party')->assertOk()->assertJsonPath('trial', null);
        $this->assertSame('party', $user->wedding->fresh()->content['event']);
    }

    public function test_a_free_kind_of_event_is_never_deleted(): void
    {
        $user = $this->couple();
        $this->couple('ana@example.com', 'Ana');
        $user->wedding->update(['content' => WeddingContent::forEvent('party', 'Reunion', '', null)]);
        Billing::savePrices(['party' => ['price' => 0]], 5);
        $this->travel(6)->days();
        $this->assertSame(1, Billing::purgeUnpaid());
        $this->assertSame(['chela@example.com'], User::pluck('email')->all());
    }

    public function test_google_sign_up_then_phone_and_address(): void
    {
        $this->google('g1', 'Chela@gmail.com');
        $form = ['first' => 'Chela', 'second' => 'Maria', 'phone' => '0917 123 4567', 'address' => 'Dumaguete City'];
        $this->postJson('/api/register', $form + ['email' => 'x@example.com', 'password' => 'password123'])->assertStatus(422);
        $this->get('/auth/google/callback')->assertRedirect('/create');
        $this->assertDatabaseCount('users', 0);
        $this->getJson('/api/session')->assertJsonPath('signup', ['email' => 'chela@gmail.com', 'first' => 'Chela'])->assertJsonPath('pricing.wedding.price', 499);
        $this->postJson('/api/register', ['phone' => 'none'] + $form)->assertStatus(422)->assertJsonValidationErrors('phone');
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

    public function test_the_owner_sees_how_much_each_couple_has_made_their_own(): void
    {
        $this->postJson('/api/register', ['first' => 'Ana', 'second' => 'Ben', 'phone' => '09171234567', 'address' => 'Dumaguete City', 'email' => 'ana@example.com', 'password' => 'password123'])->assertCreated();
        $ana = User::where('email', 'ana@example.com')->first();
        $owner = $this->owner();
        $interest = fn () => collect($this->actingAs($owner)->getJson('/api/owner/weddings')->assertOk()->json('weddings'))->firstWhere('slug', 'ana-and-ben')['interest'];

        $this->assertSame(0, $interest()['percent']); // signing up alone, with the names, counts for nothing
        $this->assertCount(10, $interest()['missing']);

        $content = $this->actingAs($ana)->getJson('/api/my/wedding')->json('content');
        $content['date']['local'] = '2027-06-12T15:00';
        $content['theme']['accent'] = '#336699';
        $content['photos'] = array_reverse($content['photos']);
        $this->putJson('/api/my/wedding', ['content' => $content])->assertOk();
        $this->postJson('/api/my/invites', ['name' => 'Santos', 'seats' => 2])->assertCreated();

        $this->assertSame(['percent' => 40, 'done' => ['Event date', 'Own photos', 'Design', 'Guest links']], array_intersect_key($interest(), ['percent' => 0, 'done' => 0]));
        $this->actingAs($ana)->getJson('/api/owner/weddings')->assertForbidden(); // only the owner sees it
    }

    public function test_inside_facebooks_browser_people_sign_up_with_an_email_because_google_refuses_there(): void
    {
        config(['services.google.client_id' => 'id', 'services.google.client_secret' => 'secret']);
        $form = ['first' => 'Ana', 'second' => 'Ben', 'phone' => '09171234567', 'address' => 'Dumaguete City', 'email' => 'ana@example.com', 'password' => 'password123'];
        $facebook = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]';

        // A normal browser still signs up through Google only.
        $this->getJson('/api/session')->assertJsonPath('google', true);
        $this->postJson('/api/register', $form)->assertStatus(422);

        // In Facebook's own browser, the page offers the email form and the server accepts it.
        $this->withHeader('User-Agent', $facebook)->getJson('/api/session')->assertJsonPath('google', false);
        $this->withHeader('User-Agent', $facebook)->postJson('/api/register', $form)->assertCreated();
        $this->assertTrue(User::where('email', 'ana@example.com')->whereNull('google_id')->exists());
    }

    public function test_sign_up_needs_only_the_names_an_email_and_a_password(): void
    {
        $res = $this->postJson('/api/register', ['first' => 'Ana', 'second' => 'Ben', 'email' => 'ana@example.com', 'password' => 'password123'])
            ->assertCreated()->assertJson(['slug' => 'ana-and-ben']);
        $this->assertNotEmpty($res->json('eventId')); // the Pixel sends CompleteRegistration with it, matching the server's
        $user = User::where('email', 'ana@example.com')->first();
        $this->assertSame(['', ''], [$user->phone, $user->address]);
    }

    public function test_the_meta_pixel_is_on_the_sample_and_sign_up_but_never_on_a_couples_invitation(): void
    {
        $this->get('/create')->assertDontSee('fbevents.js', false); // nothing until a pixel id is set
        config(['services.meta.pixel_id' => '123456789012345']);
        $this->get('/create')->assertSee('fbevents.js', false)->assertSee('123456789012345', false);
        $this->get('/')->assertSee('fbevents.js', false);
        $this->get('/samples/debut')->assertSee('fbevents.js', false);
        $couple = $this->couple();
        $this->actingAs($couple)->get('/'.$couple->wedding->slug)->assertOk()->assertDontSee('fbevents.js', false);
    }

    public function test_the_owner_deletes_a_couple_and_nothing_of_theirs_is_left(): void
    {
        $owner = $this->owner();
        $keep = $this->couple('keep@example.com', 'Keep');
        $gone = $this->couple();
        $w = $gone->wedding;
        $invite = DB::table('invites')->insertGetId(['wedding_id' => $w->id, 'code' => 'tok12345', 'name' => 'Santos Family', 'seats' => 2, 'created_at' => now()]);
        DB::table('rsvps')->insert(['wedding_id' => $w->id, 'invite_id' => $invite, 'guest_name' => 'Tita Grace', 'attendance' => 'yes', 'guest_count' => 2, 'created_at' => now()]);
        $w->payments()->create(['amount' => 199900, 'status' => 'review', 'receipt' => 'r.jpg']);
        $w->messages()->create(['from_owner' => false, 'body' => 'Hello po']);
        DB::table('password_reset_tokens')->insert(['email' => $gone->email, 'token' => 'x', 'created_at' => now()]);
        File::ensureDirectoryExists("{$this->uploads}/receipts/{$w->id}");
        File::put("{$this->uploads}/receipts/{$w->id}/r.jpg", 'x');

        // Only the owner can, with the sample and the owner's own account off limits.
        $this->actingAs($keep)->deleteJson("/api/owner/weddings/{$w->id}")->assertForbidden();
        $this->actingAs($owner)->deleteJson("/api/owner/weddings/{$w->id}")->assertOk();

        $this->assertNull(User::find($gone->id));
        foreach (['weddings' => 'id', 'invites' => 'wedding_id', 'rsvps' => 'wedding_id', 'payments' => 'wedding_id', 'messages' => 'wedding_id'] as $table => $column) {
            $this->assertSame(0, DB::table($table)->where($column, $w->id)->count(), "{$table} still has rows");
        }
        $this->assertSame(0, DB::table('password_reset_tokens')->where('email', $gone->email)->count());
        $this->assertDirectoryDoesNotExist("{$this->uploads}/{$w->id}");
        $this->assertDirectoryDoesNotExist("{$this->uploads}/receipts/{$w->id}");

        // The other couple is untouched.
        $this->assertNotNull($keep->fresh()->wedding);
        $this->assertFileExists("{$this->uploads}/{$keep->wedding->id}/a.jpg");
    }
}
