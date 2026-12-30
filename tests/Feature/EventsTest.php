<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Events;
use App\Support\WeddingContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Everything that differs between kinds of events: sign-up, samples, designs, the host's own RSVP question. */
class EventsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['wedding.price' => 0, 'wedding.upload_path' => storage_path('framework/testing/events')]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function signUp(array $form): User
    {
        $email = uniqid('host').'@example.com';
        $this->postJson('/api/register', $form + ['email' => $email, 'password' => 'password123'])->assertCreated();

        return User::where('email', $email)->first();
    }

    private function pageData(string $url): array
    {
        preg_match('~id="wedding-data">(.*?)</script>~s', $this->get($url)->assertOk()->getContent(), $m);

        return json_decode($m[1], true, 512, JSON_THROW_ON_ERROR);
    }

    public function test_every_event_is_complete(): void
    {
        $designs = [];
        foreach (Events::all() as $id => $spec) {
            foreach (['starter' => WeddingContent::starter($id), 'sample' => WeddingContent::sample($id)] as $kind => $content) {
                $this->assertSame($id, $content['event']);
                // Everything in the files passes the same rules as what customers type, so nothing is lost on the first save.
                $this->assertEquals($content, WeddingContent::clean($content), "{$id} {$kind}");
                foreach (array_column($content['photos'], 'src') as $src) {
                    $this->assertFileExists(public_path($src));
                }
            }
            $this->assertFileExists(public_path($spec['image']));
            $this->assertCount(3, $spec['features']);
            $designs[] = json_encode([$content['theme'], $content['style']]);
            if ($id !== 'wedding') {
                $this->assertNotEmpty($content['people'], $id);
                $this->assertNotEmpty($content['facts'], $id);
                $this->assertDoesNotMatchRegularExpression('/\b(wedding|bride|groom|married)\b/i', json_encode(WeddingContent::starter($id)), $id);
            }
        }
        $this->assertSame($designs, array_unique($designs)); // each has a design of its own
    }

    public function test_each_event_scrolls_through_a_scene_of_its_own(): void
    {
        $scenes = array_map(fn ($id) => WeddingContent::starter($id)['style']['scene'], array_combine(Events::ids(), Events::ids()));
        $this->assertSame('cinema', $scenes['wedding']); // the moving photos stay as they are
        $this->assertSame($scenes, array_unique($scenes));
        $this->assertEqualsCanonicalizing(WeddingContent::styles()['scene'], array_values($scenes));
        foreach (array_diff($scenes, ['cinema']) as $scene) {
            $this->assertFileExists(resource_path("js/scenes/{$scene}.tsx"));
        }
    }

    public function test_each_event_shows_its_photos_in_a_gallery_of_its_own(): void
    {
        $galleries = array_map(fn ($id) => WeddingContent::sample($id)['style']['gallery'], array_combine(Events::ids(), Events::ids()));
        $this->assertSame('ring', $galleries['wedding']);
        $this->assertSame($galleries, array_unique($galleries));
        // Every choice is drawn on the invitation and in the dashboard's picker.
        $show = file_get_contents(resource_path('js/components/GalleryShow.tsx'));
        $picker = file_get_contents(resource_path('css/dash.css'));
        foreach (WeddingContent::styles()['gallery'] as $kind) {
            if (! in_array($kind, ['ring', 'swipe', 'grid'], true)) {
                $this->assertStringContainsString("  {$kind}: { View:", $show);
            }
            $this->assertStringContainsString(".gp-{$kind} ", $picker);
        }
    }

    public function test_each_event_except_weddings_has_a_3d_show_of_its_own(): void
    {
        $shows = array_map(fn ($id) => WeddingContent::starter($id)['style']['three'], array_combine(Events::ids(), Events::ids()));
        $this->assertSame('none', $shows['wedding']); // weddings have the moving photos
        $this->assertSame($shows, array_unique($shows));
        $this->assertEqualsCanonicalizing(WeddingContent::styles()['three'], array_values($shows));
        $drawn = file_get_contents(resource_path('js/three/shows.ts'));
        foreach (array_diff($shows, ['none']) as $show) {
            $this->assertStringContainsString("const {$show}: Build", $drawn);
        }
        // Invitations saved before there were 3D shows get the one of their event.
        $old = WeddingContent::forEvent('kids', 'Euri', '', null);
        unset($old['style']['three']);
        $this->assertSame('plane', WeddingContent::complete($old)['style']['three']);
    }

    public function test_the_home_page_shows_every_event_and_each_has_a_sample(): void
    {
        $page = $this->get('/')->assertOk();
        $home = $page->viewData('data');
        $this->assertSame(Events::ids(), array_column($home['events'], 'id'));
        foreach (Events::ids() as $id) { // plain links, so they work before (or without) any script
            $page->assertSee("href=\"/samples/{$id}\"", false)->assertSee("href=\"/create?event={$id}\"", false);
        }
        $page->assertDontSee('/build/assets', false)->assertSee('your <span id="l-noun">wedding</span>', false);
        // An ad for one event can open with it; anything else opens with weddings.
        $this->get('/?event=debut')->assertOk()->assertSee('your <span id="l-noun">debut</span>', false)->assertSee('rel="canonical" href="'.url('/').'"', false);
        $this->get('/?event=funeral')->assertOk()->assertSee('your <span id="l-noun">wedding</span>', false);
        $this->get('/?event[]=x')->assertOk();
        $this->assertFileExists(public_path('images/events/og.jpg'));
        foreach ($home['events'] as $event) { // no small copy? run `php artisan landing:photos`
            $this->assertStringContainsString('480w', $event['srcset'], $event['id']);
        }
        foreach (Events::ids() as $id) {
            $page = $this->pageData("/samples/{$id}");
            $this->assertTrue($page['sample']);
            $this->assertSame($id, $page['content']['event']);
        }
        $this->get('/samples/funeral')->assertNotFound();
        foreach (['samples', 'events'] as $slug) {
            $this->assertFalse(Wedding::slugAllowed($slug));
        }
    }

    public function test_sign_up_for_each_event(): void
    {
        Carbon::setTestNow('2026-12-29');
        $expect = [
            'wedding' => ['Lea', 'Noel', 'lea-and-noel', 'Lea &amp; Noel | Our Wedding'],
            'debut' => ['Sofia', '', 'sofia-debut', 'Sofia turns 18'],
            'birthday' => ['Marco', '', 'marco-birthday', 'Marco&#039;s Birthday'],
            'kids' => ['Liam', '', 'liam-party', 'Liam&#039;s Birthday Party'],
            'christening' => ['Amara', '', 'amara-christening', 'Amara&#039;s Christening'],
            'anniversary' => ['Ben', 'Cora', 'ben-and-cora', 'Ben &amp; Cora | Our Anniversary'],
            'graduation' => ['Gab', '', 'gab-graduation', 'Gab&#039;s Graduation'],
            'babyshower' => ['Bianca', '', 'bianca-baby-shower', 'Bianca&#039;s Baby Shower'],
            'party' => ['Santos Clan Reunion', '', 'santos-clan-reunion', 'Santos Clan Reunion'],
        ];
        $this->assertSame(Events::ids(), array_keys($expect));
        foreach ($expect as $event => [$first, $second, $slug, $title]) {
            $form = array_filter(['event' => $event, 'first' => $first, 'second' => $second, 'date' => '2027-05-15']);
            $this->getJson('/api/slug?'.http_build_query($form))->assertOk()->assertJson(['slug' => $slug]);
            $user = $this->signUp($form);
            $this->get("/{$slug}")->assertOk()->assertSee("<title>{$title}</title>", false);
            $content = $user->wedding->fullContent();
            $this->assertSame([$event, $first, $second], [$content['event'], ...array_values($content['names'])]);
            $this->assertEquals(WeddingContent::starter($event)['theme'], $content['theme']);
            $this->get("/{$slug}/calendar.ics")->assertOk();

            // A save from the dashboard changes nothing by itself.
            $this->actingAs($user)->putJson('/api/my/wedding', ['content' => $content])->assertOk();
            $this->assertEquals($content, $user->wedding->fresh()->fullContent());
            auth()->logout();
        }
    }

    public function test_names_asked_for_depend_on_the_event(): void
    {
        $form = ['first' => 'Ana', 'email' => 'a@example.com', 'password' => 'password123'];
        foreach (['wedding', 'anniversary'] as $event) {
            $this->postJson('/api/register', ['event' => $event] + $form)->assertStatus(422)->assertJsonValidationErrors('second');
        }
        $this->postJson('/api/register', ['event' => 'funeral'] + $form)->assertStatus(422)->assertJsonValidationErrors('event');
        $this->postJson('/api/register', ['event' => 'birthday', 'age' => 'old'] + $form)->assertStatus(422)->assertJsonValidationErrors('age');
        $this->postJson('/api/register', ['event' => 'debut', 'second' => 'Ignored'] + $form)->assertCreated()->assertJson(['slug' => 'ana-debut']);
    }

    public function test_the_age_becomes_the_logo(): void
    {
        $content = $this->signUp(['event' => 'birthday', 'first' => 'Marco', 'age' => '42'])->wedding->content;
        $this->assertSame(['42', 'The 42nd birthday of'], [$content['monogram'], $content['text']['heroLabel']]);
        $this->assertSame('', $this->signUp(['event' => 'birthday', 'first' => 'Lia'])->wedding->content['monogram']);
        $this->assertSame(['1st', '2nd', '3rd', '11th', '13th', '21st', '50th', '112th'], array_map(Events::ordinal(...), [1, 2, 3, 11, 13, 21, 50, 112]));
    }

    public function test_changing_the_event_keeps_what_people_typed(): void
    {
        $user = $this->signUp(['event' => 'birthday', 'first' => 'Sofia', 'age' => '18']);
        $content = $user->wedding->fullContent();
        $content['venue']['name'] = 'Casa Verde';
        $content['text']['heroQuote'] = 'My own words';
        $content['theme']['accent'] = '#123456';

        // An ordinary save can't change the event; only the setting can.
        $this->actingAs($user)->putJson('/api/my/wedding', ['content' => ['event' => 'debut'] + $content])->assertOk()->assertJsonPath('content.event', 'birthday');
        $this->actingAs($user)->putJson('/api/my/event', ['event' => 'funeral'])->assertStatus(422);
        $new = $this->actingAs($user)->putJson('/api/my/event', ['event' => 'debut'])->assertOk()->json('content');

        $debut = WeddingContent::starter('debut');
        $this->assertSame(['debut', 'Sofia', 'Casa Verde', 'My own words', '#123456'],
            [$new['event'], $new['names']['first'], $new['venue']['name'], $new['text']['heroQuote'], $new['theme']['accent']]);
        $this->assertSame($debut['text']['heroLabel'], $new['text']['heroLabel']); // not "The 18th birthday of"
        $this->assertSame($debut['theme']['background'], $new['theme']['background']);
        $this->assertEquals([$debut['people'], $debut['photos'], $debut['style']], [$new['people'], $new['photos'], $new['style']]);
        $this->app['auth']->forgetGuards();
        $this->putJson('/api/my/event', ['event' => 'debut'])->assertUnauthorized();
    }

    public function test_the_hosts_own_question(): void
    {
        $user = $this->signUp(['event' => 'babyshower', 'first' => 'Bianca']);
        auth()->logout();
        $url = "/api/w/{$user->wedding->slug}/rsvp";
        $this->postJson($url, ['guestName' => 'Juan', 'attendance' => 'yes', 'guests' => 2, 'answer' => 'Team pink'])->assertOk();
        $this->postJson($url, ['guestName' => 'Pia', 'attendance' => 'yes', 'guests' => 1])->assertOk(); // never required
        $this->postJson($url, ['guestName' => 'Leo', 'attendance' => 'yes', 'guests' => 1, 'answer' => str_repeat('x', 5000)]);
        $answers = collect($this->actingAs($user)->getJson('/api/my/guests')->assertOk()->json('rsvps'))->pluck('answer', 'guestName');
        $this->assertSame('Team pink', $answers['Juan']);
        $this->assertSame('', $answers['Pia']);
        $this->assertLessThanOrEqual(200, mb_strlen($answers['Leo'] ?? ''));
        $csv = $this->actingAs($user)->get('/api/my/export')->assertOk()->getContent();
        $this->assertStringContainsString('Team pink', $csv);
    }

    public function test_invitations_made_before_there_were_events_stay_weddings(): void
    {
        $user = User::create(['name' => 'Old', 'email' => 'old@example.com', 'password' => 'password123']);
        $content = WeddingContent::forCouple('Lea', 'Noel', '2027-06-12');
        unset($content['event'], $content['people'], $content['facts'], $content['style']['hero'], $content['style']['scene'], $content['text']['rsvpExtra']);
        $content['sections'] = array_values(array_filter($content['sections'], fn ($s) => ! in_array($s['id'], ['people', 'facts'], true)));
        $user->wedding()->create(['slug' => 'lea-and-noel', 'content' => $content]);
        $page = $this->pageData('/lea-and-noel')['content'];
        $this->assertSame(['wedding', 'centered', 'cinema', ''], [$page['event'], $page['style']['hero'], $page['style']['scene'], $page['text']['rsvpExtra']]);
        $on = array_column($page['sections'], 'on', 'id');
        $this->assertFalse($on['people'] || $on['facts']); // the new parts don't appear by themselves
    }
}
