<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\WeddingContent;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class WeddingSaasTest extends TestCase
{
    use RefreshDatabase;

    private string $uploads;

    protected function setUp(): void
    {
        parent::setUp();
        config(['wedding.price' => 0]); // free, so nothing is locked; BillingTest covers the price
        $this->uploads = storage_path('framework/testing/uploads');
        config(['wedding.upload_path' => $this->uploads, 'wedding.owner_email' => 'owner@example.com', 'wedding.owner_password' => 'owner password']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->uploads);
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function couple(string $first = 'Chela', string $second = 'Maria', string $email = 'chela@example.com'): User
    {
        $user = User::create(['name' => "{$first} & {$second}", 'email' => $email, 'password' => 'password123']);
        $user->wedding()->create(['slug' => Wedding::freeSlug($first, $second), 'content' => WeddingContent::forCouple($first, $second, '2027-06-12')]);

        return $user->fresh();
    }

    private function inviteCode(User $user, string $name = 'Santos Family', int $seats = 3): string
    {
        $this->actingAs($user)->postJson('/api/my/invites', ['name' => $name, 'seats' => $seats])->assertCreated();

        return DB::table('invites')->where('wedding_id', $user->wedding->id)->latest('id')->value('code');
    }

    public function test_signing_up_creates_the_invitation_at_its_own_address(): void
    {
        Carbon::setTestNow('2026-12-16');
        $form = ['first' => 'Chela', 'second' => 'Maria', 'date' => '2027-06-12', 'email' => 'Chela@Example.com', 'password' => 'password123', 'phone' => '0917 123 4567', 'address' => 'Dumaguete City'];
        $this->postJson('/api/register', $form)->assertCreated()->assertJson(['slug' => 'chela-and-maria']);
        $this->getJson('/api/session')->assertJsonPath('user.email', 'chela@example.com')->assertJsonPath('user.isOwner', false);
        $this->get('/chela-and-maria')->assertOk()->assertSee('Chela &amp; Maria | Our Wedding', false)->assertSee('Saturday, June 12, 2027');

        $this->postJson('/api/logout')->assertOk();
        $this->postJson('/api/register', $form)->assertStatus(422)->assertJsonValidationErrors('email');
        $this->postJson('/api/register', ['email' => 'two@example.com', 'is_owner' => true] + $form)->assertCreated()->assertJson(['slug' => 'chela-and-maria-2']);
        $this->assertFalse(User::where('email', 'two@example.com')->first()->is_owner);
    }

    public function test_site_pages_can_never_be_taken_as_an_address(): void
    {
        $user = $this->couple();
        foreach (['dashboard', 'login', 'api', 'uploads', 'sample', 'ab', 'Chela', 'a--b', '-ab', '../x'] as $slug) {
            $this->actingAs($user)->putJson('/api/my/settings', ['slug' => $slug])->assertStatus(422);
        }
        $this->couple('Ana', 'Ben', 'ana@example.com');
        $this->actingAs($user)->putJson('/api/my/settings', ['slug' => 'ana-and-ben'])->assertStatus(422);
        $this->actingAs($user)->putJson('/api/my/settings', ['slug' => 'chela-maria-2027'])->assertOk();
        $this->get('/chela-maria-2027')->assertOk();
        $this->get('/chela-and-maria')->assertNotFound();
        $this->assertSame('our-wedding', Wedding::freeSlug('💛', '💛'));
    }

    public function test_dashboard_needs_sign_in(): void
    {
        foreach (['wedding', 'guests', 'export'] as $path) {
            $this->get("/api/my/{$path}")->assertUnauthorized();
        }
        $this->putJson('/api/my/wedding', ['content' => []])->assertUnauthorized();
        $this->postJson('/api/my/upload')->assertUnauthorized();
        $this->getJson('/api/owner/weddings')->assertUnauthorized();
    }

    public function test_couples_cannot_see_or_change_each_others_data(): void
    {
        $chela = $this->couple();
        $ana = $this->couple('Ana', 'Ben', 'ana@example.com');
        $code = $this->inviteCode($chela);
        $this->postJson('/api/w/chela-and-maria/rsvp', ['invite' => $code, 'attendance' => 'yes', 'guests' => 2])->assertOk();
        $invite = DB::table('invites')->value('id');
        $rsvp = DB::table('rsvps')->value('id');

        $this->actingAs($ana)->getJson('/api/my/guests')->assertOk()->assertJsonCount(0, 'rsvps')->assertJsonCount(0, 'invites');
        $this->assertStringNotContainsString('Santos', $this->actingAs($ana)->get('/api/my/export')->getContent());
        $this->actingAs($ana)->deleteJson("/api/my/invites/{$invite}")->assertNotFound();
        $this->actingAs($ana)->deleteJson("/api/my/rsvps/{$rsvp}")->assertNotFound();
        $this->assertDatabaseCount('invites', 1);
        $this->assertDatabaseCount('rsvps', 1);

        // A link only works on the invitation it was made for.
        $this->getJson("/api/w/ana-and-ben/invite?code={$code}")->assertNotFound();
        $this->postJson('/api/w/ana-and-ben/rsvp', ['invite' => $code, 'attendance' => 'yes', 'guests' => 1])->assertStatus(400);

        // Extra fields in a request can't point it at another wedding.
        $content = $ana->wedding->fullContent();
        $content['names']['first'] = 'Anna';
        $this->actingAs($ana)->putJson('/api/my/wedding', ['content' => $content, 'id' => $chela->wedding->id, 'user_id' => $chela->id])->assertOk();
        $this->assertSame('Chela', $chela->wedding->fresh()->content['names']['first']);
        $this->assertSame('Anna', $ana->wedding->fresh()->content['names']['first']);

        $this->actingAs($chela)->deleteJson("/api/my/rsvps/{$rsvp}")->assertOk();
        $this->assertDatabaseCount('rsvps', 0);
    }

    public function test_every_editable_field_survives_a_save(): void
    {
        $user = $this->couple();
        $content = WeddingContent::sample();
        $content['theme'] = ['background' => '#eef2ea', 'text' => '#24352a', 'accent' => '#7f9a78', 'accentLight' => '#4c6a4c', 'accentDeep' => '#46634a',
            'paper' => '#fdfefb', 'ink' => '#24352b', 'buttonText' => '#fffffe', 'serif' => 'Lora', 'sans' => 'Jost', 'script' => 'Allura'];
        $content['style'] = array_map(fn (array $options) => end($options), WeddingContent::styles());
        $content['effects'] = ['dust' => false, 'tilt' => false, 'gate' => false];
        foreach ($content['text'] as $key => $value) {
            $content['text'][$key] = $key === 'footerCreditUrl' ? 'https://example.com/me' : "Edited {$key}\n*now*";
        }
        $content['sections'] = array_reverse($content['sections']);
        $content['sections'][0]['on'] = false;
        $content['gifts']['accounts'] = [['label' => 'GCash', 'name' => 'Chela', 'number' => '0917']];
        $content['motif']['palette'] = [['name' => 'Sage', 'hex' => '#7f9a78', 'note' => 'Ours']];
        $content['chapters'] = [];
        $content['rsvp'] = ['openMaxGuests' => 2, 'allowOpen' => false];

        $this->actingAs($user)->putJson('/api/my/wedding', ['content' => $content])->assertOk();
        $this->assertEquals($content, $this->actingAs($user)->getJson('/api/my/wedding')->json('content'));
    }

    public function test_bad_content_is_cleaned(): void
    {
        $user = $this->couple();
        $content = $user->wedding->fullContent();
        $content['theme']['background'] = 'red;}</style><script>alert(1)</script>';
        $content['theme']['serif'] = 'Comic Sans';
        $content['style'] = ['look' => '"><script>', 'frame' => ['x'], 'hack' => 'x'];
        $content['text']['footerCreditUrl'] = 'javascript:alert(1)';
        $content['text']['heroQuote'] = '</script><script>alert(1)</script>';
        $content['text']['unknown'] = 'x';
        $content['text']['heroLabel'] = ['not', 'text'];
        $content['media']['music'] = 'https://evil.example/a.mp3';
        $content['photos'] = [['src' => '/uploads/999/abc.jpg'], ['src' => '/uploads/'.$user->wedding->id.'/abc.jpg', 'x' => 5], 'junk'];
        $content['program'] = array_fill(0, 100, ['title' => str_repeat('a', 900), 'icon' => 'nope']);
        $content['sections'] = [['id' => 'rsvp', 'on' => true], ['id' => 'rsvp', 'on' => true], ['id' => 'hack']];
        $content['date']['local'] = '2027-02-31T10:00';

        $saved = $this->actingAs($user)->putJson('/api/my/wedding', ['content' => $content])->assertOk()->json('content');
        $this->assertSame('#070d12', $saved['theme']['background']);
        $this->assertSame('Cormorant Garamond', $saved['theme']['serif']);
        $this->assertSame(WeddingContent::starter()['style'], $saved['style']);
        $this->assertSame('', $saved['text']['footerCreditUrl']);
        $this->assertArrayNotHasKey('unknown', $saved['text']);
        $this->assertSame('The wedding of', $saved['text']['heroLabel']);
        $this->assertSame('', $saved['media']['music']);
        $this->assertCount(1, $saved['photos']);
        $this->assertEquals(1, $saved['photos'][0]['x']);
        $this->assertCount(40, $saved['program']);
        $this->assertSame(400, strlen($saved['program'][0]['title']));
        $this->assertSame('rsvp', $saved['sections'][0]['id']);
        $this->assertCount(12, $saved['sections']);
        $this->assertSame('', $saved['date']['local']);
        $this->get('/chela-and-maria')->assertOk()->assertDontSee('<script>alert(1)', false);
        $this->get('/chela-and-maria/calendar.ics')->assertNotFound(); // no date yet
    }

    public function test_photos_are_resaved_in_the_couples_own_folder(): void
    {
        $user = $this->couple();
        $id = $user->wedding->id;
        $photo = $this->actingAs($user)->post('/api/my/upload', ['kind' => 'photo', 'file' => UploadedFile::fake()->image('us.png', 3000, 1500)])->assertCreated()
            ->assertJson(['width' => 2048, 'height' => 1024])->json('src');
        $this->assertMatchesRegularExpression("~^/uploads/{$id}/[a-z0-9]{24}\.jpg$~", $photo);
        $this->assertFileExists($this->uploads.str_replace('/uploads', '', $photo));

        $script = UploadedFile::fake()->createWithContent('x.php', '<?php echo 1;');
        foreach (['photo', 'logo', 'music'] as $kind) {
            $this->actingAs($user)->post('/api/my/upload', ['kind' => $kind, 'file' => $script], ['Accept' => 'application/json'])->assertStatus(422);
        }
        $this->assertCount(1, File::files("{$this->uploads}/{$id}"));

        // Old files that the saved invitation doesn't use are tidied away; used ones stay.
        $content = $user->wedding->fullContent();
        $content['photos'] = [['src' => $photo]];
        touch($this->uploads.str_replace('/uploads', '', $photo), time() - 90000);
        $this->actingAs($user)->putJson('/api/my/wedding', ['content' => $content])->assertOk();
        $this->assertCount(1, File::files("{$this->uploads}/{$id}"));
        $content['photos'] = [];
        $this->actingAs($user)->putJson('/api/my/wedding', ['content' => $content])->assertOk();
        $this->assertCount(0, File::files("{$this->uploads}/{$id}"));
    }

    public function test_guest_replies(): void
    {
        $user = $this->couple();
        $code = $this->inviteCode($user);
        $url = '/api/w/chela-and-maria/rsvp';
        $this->postJson($url, ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 6])->assertStatus(400); // over the open limit
        $this->postJson($url, ['guestName' => 'Juan', 'attendance' => 'maybe', 'guests' => 1])->assertStatus(400);
        $this->postJson($url, ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1, 'phone' => 'call me'])->assertStatus(400);
        $this->postJson($url, ['guestName' => 'Bot', 'attendance' => 'yes', 'guests' => 1, 'website' => 'spam'])->assertOk();
        $this->assertDatabaseCount('rsvps', 0);
        $this->postJson($url, ['guestName' => 'Ñoño Reyes', 'attendance' => 'yes', 'guests' => 2, 'message' => '=1+1'])->assertOk();

        $this->postJson($url, ['invite' => $code, 'attendance' => 'yes', 'guests' => 4])->assertStatus(400); // over their seats
        $this->postJson($url, ['invite' => $code, 'guestName' => 'Someone', 'attendance' => 'yes', 'guests' => 3])->assertOk();
        $this->postJson($url, ['invite' => $code, 'attendance' => 'no', 'guests' => 0])->assertOk(); // replaces the first answer
        $this->assertDatabaseCount('rsvps', 2);
        $this->getJson("/api/w/chela-and-maria/invite?code={$code}")->assertJsonPath('name', 'Santos Family')->assertJsonPath('reply.attendance', 'no');
        $this->assertStringContainsString('"Ñoño Reyes","Attending","2","","","\'=1+1"', $this->actingAs($user)->get('/api/my/export')->getContent());

        $content = $user->wedding->fullContent();
        $content['rsvp']['allowOpen'] = false;
        $this->actingAs($user)->putJson('/api/my/wedding', ['content' => $content])->assertOk();
        $this->postJson($url, ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1])->assertStatus(422);

        Carbon::setTestNow('2027-06-14');
        $this->postJson($url, ['invite' => $code, 'attendance' => 'yes', 'guests' => 1])->assertForbidden();
    }

    public function test_calendar_file(): void
    {
        $this->couple();
        $this->get('/chela-and-maria/calendar.ics')->assertOk()->assertHeader('content-type', 'text/calendar; charset=utf-8')
            ->assertSee('DTSTART:20270612T060000Z', false)->assertSee('DTEND:20270612T100000Z', false)->assertSee("SUMMARY:Chela & Maria's Wedding", false);
    }

    public function test_hidden_and_suspended_invitations(): void
    {
        $user = $this->couple();
        $this->seed(DatabaseSeeder::class);
        $owner = User::where('is_owner', true)->first();
        $this->actingAs($user)->putJson('/api/my/settings', ['published' => false])->assertOk();
        $this->get('/chela-and-maria')->assertOk(); // the couple still see it
        auth()->logout();
        $this->get('/chela-and-maria')->assertNotFound();
        $this->postJson('/api/w/chela-and-maria/rsvp', ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 1])->assertNotFound();

        $this->actingAs($user)->putJson('/api/my/settings', ['published' => true, 'suspended' => false, 'is_sample' => true])->assertOk();
        $this->actingAs($user)->getJson('/api/owner/weddings')->assertForbidden();
        $this->actingAs($user)->putJson("/api/owner/weddings/{$user->wedding->id}", ['suspended' => false])->assertForbidden();
        $this->actingAs($owner)->getJson('/api/owner/weddings')->assertOk()->assertJsonCount(2, 'weddings');
        $this->actingAs($owner)->putJson("/api/owner/weddings/{$user->wedding->id}", ['suspended' => true])->assertOk();
        auth()->logout();
        $this->get('/chela-and-maria')->assertNotFound();
        $this->assertFalse($user->wedding->fresh()->is_sample);
    }

    public function test_the_wedding_sample_has_its_own_page_and_keeps_no_replies(): void
    {
        $this->get('/samples/wedding')->assertOk()->assertSee('Edwin &amp; Jochel | Our Wedding', false); // works before seeding too
        $this->seed(DatabaseSeeder::class);
        $this->get('/samples/wedding')->assertOk()->assertSee('"sample":true', false)->assertSee('"slug":"sample"', false);
        $demo = DB::table('rsvps')->count(); // the demo guests
        $this->postJson('/api/w/sample/rsvp', ['guestName' => 'Visitor', 'attendance' => 'yes', 'guests' => 1])->assertOk();
        $this->assertDatabaseCount('rsvps', $demo);
        $this->seed(DatabaseSeeder::class);
        $this->assertDatabaseCount('weddings', 1);
        $this->assertDatabaseCount('rsvps', $demo); // not added twice
        foreach (['create', 'login', 'forgot-password', 'dashboard', 'reset-password/abc'] as $page) {
            $this->get("/{$page}")->assertOk();
        }
        $this->get('/no-such-couple')->assertNotFound();
    }

    public function test_the_sample_has_demo_guests_for_its_dashboard(): void
    {
        $this->seed(DatabaseSeeder::class);
        $owner = User::where('email', 'owner@example.com')->first();
        $data = $this->actingAs($owner)->getJson('/api/my/guests')->assertOk()->json();
        $this->assertGreaterThanOrEqual(20, count($data['rsvps']));
        $this->assertContains('no', array_column($data['rsvps'], 'attendance'));
        $this->assertNotEmpty(array_filter($data['invites'], fn ($i) => $i['reply'] === null)); // some still waiting
        foreach ($data['rsvps'] as $r) {
            $this->assertLessThanOrEqual(now()->getTimestamp(), strtotime($r['createdAt']));
            $this->assertSame($r['attendance'] === 'no', $r['guestCount'] === 0);
        }
        $this->actingAs($owner)->get('/api/my/export')->assertOk()->assertSee('Santos Family');
        $code = $data['invites'][0]['code'];
        $this->getJson("/api/w/sample/invite?code={$code}")->assertOk();
    }

    public function test_production_check(): void
    {
        $this->artisan('weddings:check')->assertExitCode(1); // a test setup is not a live site

        $this->seed(DatabaseSeeder::class);
        File::ensureDirectoryExists($this->uploads);
        $this->app['env'] = 'production';
        config(['app.debug' => false, 'app.url' => 'https://weddings.example.com', 'session.secure' => true, 'mail.default' => 'smtp',
            'mail.mailers.smtp.host' => 'smtp.example.com', 'services.paymongo.secret' => 'sk_live_x']);
        $build = public_path('build/manifest.json');
        $hadBuild = is_file($build);
        if (! $hadBuild) {
            File::ensureDirectoryExists(dirname($build));
            File::put($build, '{}');
        }
        try {
            $this->artisan('weddings:check')->expectsOutputToContain('Ready for real couples.')->assertExitCode(0);
        } finally {
            if (! $hadBuild) {
                File::delete($build);
            }
        }
    }

    public function test_the_sample_wedding_is_on_december_26_2027(): void
    {
        $this->get('/samples/wedding')->assertOk()->assertSee('Sunday, December 26, 2027');

        // A sample seeded with the old date moves; one the owner changed by hand stays.
        $this->seed(DatabaseSeeder::class);
        $sample = Wedding::sample();
        $old = $sample->content;
        $old['date']['local'] = '2026-12-26T15:00';
        $old['text']['rsvpDeadline'] = 'Kindly reply by November 15';
        $sample->update(['content' => $old]);
        (require database_path('migrations/2026_12_18_000000_move_sample_wedding_to_2027.php'))->up();
        $content = $sample->fresh()->content;
        $this->assertSame('2027-12-26T15:00', $content['date']['local']);
        $this->assertSame('Kindly reply by November 15', $content['text']['rsvpDeadline']);
    }

    public function test_sign_in_locks_after_five_wrong_passwords(): void
    {
        $this->couple();
        $this->postJson('/api/login', ['email' => 'CHELA@example.com ', 'password' => 'password123'])->assertOk();
        $this->postJson('/api/logout');
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/login', ['email' => 'chela@example.com', 'password' => 'wrong'])->assertStatus(422);
        }
        $this->postJson('/api/login', ['email' => 'chela@example.com', 'password' => 'password123'])->assertStatus(429);
    }

    public function test_password_reset_and_change(): void
    {
        Notification::fake();
        $user = $this->couple();
        $unknown = $this->postJson('/api/forgot', ['email' => 'nobody@example.com'])->assertOk()->json();
        $this->assertSame($unknown, $this->postJson('/api/forgot', ['email' => 'chela@example.com'])->assertOk()->json());
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $mail) use ($user) {
            $this->assertStringContainsString('/reset-password/'.$mail->token, $mail->toMail($user)->actionUrl);
            $this->postJson('/api/reset', ['email' => $user->email, 'token' => 'wrong', 'password' => 'new password'])->assertStatus(422);
            $this->postJson('/api/reset', ['email' => $user->email, 'token' => $mail->token, 'password' => 'new password'])->assertOk();

            return true;
        });
        $this->postJson('/api/login', ['email' => $user->email, 'password' => 'new password'])->assertOk();
        $this->putJson('/api/my/password', ['current' => 'wrong', 'password' => 'another one'])->assertStatus(422);
        $this->putJson('/api/my/password', ['current' => 'new password', 'password' => 'another one'])->assertOk();
    }
}
