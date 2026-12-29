<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Events;
use App\Support\WeddingContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** What Google, Bing and Facebook can find, and what they must not. */
class SearchTest extends TestCase
{
    use RefreshDatabase;

    public function test_robots_points_to_the_sitemap(): void
    {
        $this->assertFileDoesNotExist(public_path('robots.txt')); // a file there would be served instead
        $robots = $this->get('/robots.txt')->assertOk()->assertHeader('Content-Type', 'text/plain; charset=utf-8')->getContent();
        $this->assertStringContainsString('Sitemap: '.url('/sitemap.xml'), $robots);
        $this->assertDoesNotMatchRegularExpression('~^Disallow: /?$~m', $robots);
    }

    public function test_the_sitemap_lists_only_pages_that_may_be_indexed(): void
    {
        $this->invitation();
        $xml = simplexml_load_string($this->get('/sitemap.xml')->assertOk()->getContent());
        $pages = [];
        foreach ($xml->url as $page) {
            $pages[] = (string) $page->loc;
        }
        $this->assertSame([url('/'), ...array_map(fn ($id) => url("/samples/{$id}"), Events::ids())], $pages);
        $titles = [];
        foreach ($pages as $page) {
            $html = $this->get($page)->assertOk()->assertDontSee('noindex')->assertSee('rel="canonical" href="'.$page.'"', false)->getContent();
            preg_match('~<title>(.*?)</title>~', $html, $title);
            $titles[] = $title[1];
        }
        $this->assertSame($titles, array_unique($titles));
        $this->get('/samples/debut')->assertSee('Debut invitation website sample');
        $this->get('/')->assertSee('<a href="/samples/debut">', false);
    }

    public function test_customers_invitations_stay_out_of_search_but_keep_their_preview(): void
    {
        $this->invitation();
        $this->get('/liam-party', ['User-Agent' => 'facebookexternalhit/1.1'])->assertOk()
            ->assertSee('<meta name="robots" content="noindex">', false)->assertSee('og:image', false);
    }

    private function invitation(): void
    {
        $user = User::forceCreate(['name' => 'Host', 'email' => 'host@example.com', 'password' => 'password123']);
        Wedding::create(['user_id' => $user->id, 'slug' => 'liam-party', 'published' => true, 'content' => WeddingContent::forEvent('kids', 'Liam', '', null)]);
    }
}
