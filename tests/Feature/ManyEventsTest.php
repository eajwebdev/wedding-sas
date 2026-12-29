<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\WeddingContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Tests\TestCase;

/** One account with several events, such as a wedding and a debut: each separate, each paid for on its own. */
class ManyEventsTest extends TestCase
{
    use RefreshDatabase;

    private string $uploads;

    protected function setUp(): void
    {
        parent::setUp();
        $this->uploads = storage_path('framework/testing/many');
        config(['wedding.upload_path' => $this->uploads, 'wedding.receipt_path' => "{$this->uploads}/receipts", 'services.paymongo.secret' => 'sk_test_x', 'services.google.client_id' => null]);
        $this->priceAll(499);
        Http::preventStrayRequests();
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->uploads);
        parent::tearDown();
    }

    /** Signs up with a wedding, then adds a debut. @return array{User, Wedding, Wedding} */
    private function weddingAndDebut(string $email = 'chela@example.com', string $first = 'Chela'): array
    {
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/register', ['event' => 'wedding', 'first' => $first, 'second' => 'Maria', 'email' => $email, 'password' => 'password123'])->assertCreated();
        $user = User::where('email', $email)->first();
        $id = $this->actingAs($user)->postJson('/api/my/events', ['event' => 'debut', 'first' => 'Sofia', 'age' => 18])->assertCreated()->json('id');

        return [$user->fresh(), $user->wedding, Wedding::find($id)];
    }

    private function in(Wedding $event): static
    {
        return $this->withHeader('X-Event', (string) $event->id);
    }

    private function owner(): User
    {
        $owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'password123']);
        $owner->forceFill(['is_owner' => true])->save();

        return $owner;
    }

    private function sendReceipt(Wedding $event): void
    {
        $this->in($event)->post('/api/my/payment/receipt', ['file' => UploadedFile::fake()->image('r.jpg', 300, 600)], ['Accept' => 'application/json'])->assertCreated();
    }

    public function test_one_account_adds_a_debut_next_to_its_wedding(): void
    {
        [$user, $wedding, $debut] = $this->weddingAndDebut();
        $this->assertDatabaseCount('users', 1);
        $this->assertSame(['chela-and-maria', 'sofia-debut'], $user->weddings->pluck('slug')->all());
        $this->assertNotNull($debut->trial_ends_at); // a trial of its own

        $this->getJson('/api/session')->assertJsonCount(2, 'events')
            ->assertJsonPath('events.0', ['id' => $wedding->id, 'slug' => 'chela-and-maria', 'event' => 'wedding', 'names' => 'Chela & Maria', 'paid' => false, 'unpaid' => true])
            ->assertJsonPath('events.1.names', 'Sofia')->assertJsonPath('events.1.event', 'debut');
        $this->getJson('/api/my/wedding')->assertJsonPath('id', $wedding->id); // nothing said: the first event
        $this->in($debut)->getJson('/api/my/wedding')->assertJsonPath('id', $debut->id)->assertJsonPath('content.event', 'debut');
        $this->get('/chela-and-maria')->assertOk();
        $this->get('/sofia-debut')->assertOk();
    }

    public function test_the_two_events_never_mix(): void
    {
        [, $wedding, $debut] = $this->weddingAndDebut();
        $before = $wedding->fresh()->content;

        $content = $debut->fullContent();
        $content['names']['first'] = 'Sofia Isabel';
        $this->in($debut)->putJson('/api/my/wedding', ['content' => $content])->assertOk();
        $this->in($debut)->putJson('/api/my/settings', ['published' => false])->assertOk();
        $this->in($debut)->postJson('/api/my/invites', ['name' => 'Santos', 'seats' => 2])->assertCreated();
        $src = $this->in($debut)->post('/api/my/upload', ['file' => UploadedFile::fake()->image('a.jpg', 200, 200), 'kind' => 'photo'], ['Accept' => 'application/json'])->assertCreated()->json('src');
        $this->assertStringContainsString("/{$debut->id}/", $src);

        $this->assertSame($before, $wedding->fresh()->content);
        $this->assertTrue($wedding->fresh()->published);
        $this->assertSame('Sofia Isabel', $debut->fresh()->content['names']['first']);
        $this->in($wedding)->getJson('/api/my/guests')->assertJsonCount(0, 'invites');
        $this->in($debut)->getJson('/api/my/guests')->assertJsonCount(1, 'invites');
        $invite = DB::table('invites')->value('id');
        $this->in($wedding)->deleteJson("/api/my/invites/{$invite}")->assertNotFound(); // not in the event that is open

        $this->flushHeaders(); // a download link can't send the header
        $this->assertStringContainsString('Santos', $this->get("/api/my/export?event={$debut->id}")->assertOk()->getContent());
        $this->assertStringNotContainsString('Santos', $this->get("/api/my/export?event={$wedding->id}")->assertOk()->getContent());
    }

    public function test_someone_elses_event_can_never_be_opened(): void
    {
        [, , $sofia] = $this->weddingAndDebut();
        [$ana] = $this->weddingAndDebut('ana@example.com', 'Ana');
        $this->actingAs($ana);
        foreach (['my/wedding', 'my/guests', 'my/export', 'my/messages', 'my/payment', 'my/payment/maya', 'messages/unread'] as $path) {
            $this->in($sofia)->getJson("/api/{$path}")->assertNotFound();
        }
        $this->in($sofia)->putJson('/api/my/wedding', ['content' => $sofia->content])->assertNotFound();
        $this->in($sofia)->putJson('/api/my/settings', ['slug' => 'mine-now'])->assertNotFound();
        $this->in($sofia)->postJson('/api/my/payment')->assertNotFound();
        foreach (["{$sofia->id}abc", "0{$sofia->id}", '-1', '0', 'sofia-debut', '1 or 1=1'] as $bad) {
            $this->withHeader('X-Event', $bad)->getJson('/api/my/wedding')->assertNotFound();
        }
        $this->flushHeaders();
        $this->getJson("/api/my/export?event={$sofia->id}")->assertNotFound();
        $this->getJson('/api/my/wedding?event[]=1')->assertNotFound();
        $this->assertSame('sofia-debut', $sofia->fresh()->slug);
    }

    public function test_each_event_is_paid_for_on_its_own(): void
    {
        [$user, $wedding, $debut] = $this->weddingAndDebut();
        $this->sendReceipt($debut);
        $this->in($wedding)->getJson('/api/my/wedding')->assertJsonPath('receipt', null);

        $owner = $this->owner();
        $payment = DB::table('payments')->value('id');
        $this->actingAs($owner)->flushHeaders();
        $list = $this->getJson('/api/owner/weddings')->assertOk();
        $list->assertJsonPath('weddings.0.names', 'Sofia')->assertJsonPath('weddings.0.account', 'Chela & Maria')->assertJsonPath('weddings.0.accountEvents', 2)
            ->assertJsonPath('weddings.0.receipt.id', $payment)->assertJsonPath('weddings.1.receipt', null);
        $this->postJson("/api/owner/payments/{$payment}/review", ['approve' => true])->assertOk();

        $this->assertNotNull($debut->fresh()->paid_at);
        $this->assertNull($wedding->fresh()->paid_at);
        $this->actingAs($user);
        $this->in($debut)->getJson('/api/my/wedding')->assertJsonPath('paid', true)->assertJsonPath('trial', null);
        $this->in($wedding)->getJson('/api/my/wedding')->assertJsonPath('paid', false)->assertJsonPath('trial.price', 499);

        $this->sendReceipt($wedding); // and then the wedding too
        $this->actingAs($owner)->postJson('/api/owner/payments/'.DB::table('payments')->max('id').'/review', ['approve' => true])->assertOk();
        $this->assertNotNull($wedding->fresh()->paid_at);
        $this->assertSame(2, DB::table('payments')->where('status', 'paid')->count());
    }

    public function test_an_unpaid_event_is_deleted_without_touching_the_paid_one(): void
    {
        [$user, $wedding, $debut] = $this->weddingAndDebut();
        foreach ([$wedding, $debut] as $event) {
            $this->in($event)->postJson('/api/my/invites', ['name' => 'Santos', 'seats' => 2])->assertCreated();
            File::ensureDirectoryExists("{$this->uploads}/{$event->id}");
            File::put("{$this->uploads}/{$event->id}/a.jpg", 'x');
        }
        $wedding->update(['paid_at' => now(), 'plan' => 'paid']);
        DB::table('password_reset_tokens')->insert(['email' => $user->email, 'token' => 'x', 'created_at' => now()]);

        $this->travel(6)->days();
        $this->assertSame(1, Billing::purgeUnpaid());
        $this->assertNotNull($user->fresh());
        $this->assertSame(['chela-and-maria'], Wedding::pluck('slug')->all());
        $this->assertSame([$wedding->id], DB::table('invites')->pluck('wedding_id')->all());
        $this->assertDirectoryExists("{$this->uploads}/{$wedding->id}");
        $this->assertDirectoryDoesNotExist("{$this->uploads}/{$debut->id}");
        $this->assertDatabaseCount('password_reset_tokens', 1);
        $this->in($debut)->getJson('/api/my/wedding')->assertNotFound(); // a page still open on it can't write into the other one
        $this->in($debut)->putJson('/api/my/wedding', ['content' => $debut->content])->assertNotFound();
        $this->in($wedding)->getJson('/api/my/wedding')->assertOk();
    }

    public function test_the_account_goes_with_its_last_event(): void
    {
        [$user, $wedding, $debut] = $this->weddingAndDebut();
        $owner = $this->owner();
        $this->actingAs($owner)->deleteJson("/api/owner/weddings/{$wedding->id}")->assertOk();
        $this->assertNotNull($user->fresh());
        $this->assertSame([$debut->id], $user->weddings()->pluck('id')->all());
        $this->deleteJson("/api/owner/weddings/{$debut->id}")->assertOk();
        $this->assertNull($user->fresh());
        $this->assertNotNull($owner->fresh());

        [$ana] = $this->weddingAndDebut('ana@example.com', 'Ana'); // both unpaid when their trials end
        $this->travel(6)->days();
        $this->assertSame(2, Billing::purgeUnpaid());
        $this->assertNull($ana->fresh());
        $this->assertDatabaseCount('weddings', 0);
    }

    public function test_each_event_has_its_own_chat(): void
    {
        [$user, $wedding, $debut] = $this->weddingAndDebut();
        $this->in($debut)->postJson('/api/my/messages', ['body' => 'About the debut'])->assertCreated();
        $this->in($wedding)->getJson('/api/my/messages')->assertJsonCount(0, 'messages');

        $this->actingAs($this->owner());
        $this->getJson('/api/owner/chats')->assertJsonCount(1, 'chats')->assertJsonPath('chats.0.names', 'Sofia')->assertJsonPath('chats.0.event', 'debut');
        $this->postJson("/api/owner/chats/{$debut->id}", ['body' => 'Hello'])->assertCreated();

        $this->actingAs($user);
        $this->in($wedding)->getJson('/api/messages/unread')->assertJsonPath('unread', 0)->assertJsonPath('elsewhere', 1);
        $this->in($debut)->getJson('/api/messages/unread')->assertJsonPath('unread', 1)->assertJsonPath('elsewhere', 0);
    }

    public function test_adding_an_event_has_limits(): void
    {
        $this->postJson('/api/my/events', ['event' => 'debut', 'first' => 'Sofia'])->assertUnauthorized();
        [$user, $wedding] = $this->weddingAndDebut();
        $this->postJson('/api/my/events', ['event' => 'wedding', 'first' => 'Ana'])->assertUnprocessable(); // a wedding needs two names
        $this->postJson('/api/my/events', ['event' => 'nope', 'first' => 'Ana'])->assertUnprocessable();
        foreach (['kids', 'christening', 'graduation'] as $event) {
            $this->postJson('/api/my/events', ['event' => $event, 'first' => 'Ana'])->assertCreated();
        }
        $this->postJson('/api/my/events', ['event' => 'birthday', 'first' => 'Ana'])->assertUnprocessable()->assertJsonPath('message', 'You have 5 unpaid events. Pay for one of them first, then add another.');
        $wedding->update(['paid_at' => now()]);
        $this->postJson('/api/my/events', ['event' => 'birthday', 'first' => 'Ana'])->assertCreated();
        $this->assertSame(6, $user->weddings()->count());

        $this->actingAs($this->owner())->postJson('/api/my/events', ['event' => 'birthday', 'first' => 'Ana'])->assertUnprocessable();
    }

    public function test_google_brings_an_existing_customer_back_to_add_the_event(): void
    {
        [$user] = $this->weddingAndDebut('chela@gmail.com');
        $this->postJson('/api/logout')->assertOk();
        config(['services.google.client_id' => 'id', 'services.google.client_secret' => 'secret']);
        $google = (new GoogleUser)->setRaw(['email_verified' => true, 'given_name' => 'Chela'])->map(['id' => 'g1', 'email' => 'chela@gmail.com', 'name' => 'Chela']);
        Socialite::shouldReceive('driver->with->redirect')->andReturn(redirect('https://accounts.google.com'));
        Socialite::shouldReceive('driver->user')->andReturn($google);

        $this->get('/auth/google?from=create');
        $this->get('/auth/google/callback')->assertRedirect('/create');
        $this->assertAuthenticatedAs($user);
        $this->get('/auth/google');
        $this->get('/auth/google/callback')->assertRedirect('/dashboard'); // plain sign-in
    }

    public function test_opening_any_of_your_own_events_is_not_a_visit(): void
    {
        [, , $debut] = $this->weddingAndDebut();
        $phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';
        $this->withHeader('User-Agent', $phone)->get("/{$debut->slug}")->assertOk();
        $this->assertDatabaseCount('visits', 0);
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->withHeader('User-Agent', $phone)->get("/{$debut->slug}")->assertOk();
        $this->assertDatabaseCount('visits', 1);
    }

    public function test_the_migration_refuses_to_go_back_when_it_would_lose_events(): void
    {
        $user = User::create(['name' => 'Chela', 'email' => 'chela@example.com', 'password' => 'password123']);
        $user->wedding()->create(['slug' => 'one-one', 'content' => WeddingContent::forCouple('Chela', 'Maria', null)]);
        $migration = require database_path('migrations/2026_12_30_000000_allow_many_events_per_account.php');
        $migration->down();
        $migration->up();
        $user->weddings()->create(['slug' => 'two-two', 'content' => WeddingContent::forCouple('Chela', 'Maria', null)]);
        $this->expectException(\RuntimeException::class);
        $migration->down();
    }
}
