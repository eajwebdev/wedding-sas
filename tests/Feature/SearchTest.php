<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Events;
use App\Support\Seo;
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
        $this->get('/')->assertSee('href="/samples/debut"', false);
    }

    public function test_samples_can_be_read_without_javascript(): void
    {
        $intros = $headings = [];
        foreach (Events::ids() as $id) {
            $info = Seo::page($id);
            $html = $this->get("/samples/{$id}")->assertOk()->assertDontSee('turn on JavaScript')->getContent();
            $this->assertSame(1, substr_count($html, '<h1'), $id);
            $this->assertSame(1, preg_match('~<section id="about".*?</section>~s', $html, $about), $id);
            $text = html_entity_decode(strip_tags($about[0]), ENT_QUOTES);
            $this->assertGreaterThanOrEqual(300, str_word_count($text), $id);
            $content = $this->get("/samples/{$id}")->viewData('data')['content'];
            foreach ([$info['h1'], $info['intro'], $info['create'], $content['venue']['address'], $content['program'][0]['title']] as $words) {
                $this->assertStringContainsString($words, $text, $id);
            }
            $this->assertStringContainsString("href=\"/create?event={$id}\"", $about[0]);
            $this->assertCount(3, $info['parts'], $id);
            $this->assertCount(3, array_unique(array_diff($info['related'], [$id])), $id);
            foreach ($info['related'] as $other) {
                $this->assertStringContainsString("href=\"/samples/{$other}\"", $about[0]);
            }
            $this->get('/')->assertSee("<a href=\"/samples/{$id}\">{$info['link']}</a>", false);
            $intros[] = $info['intro'];
            $headings[] = $info['h1'];
        }
        $this->assertSame([$intros, $headings], [array_unique($intros), array_unique($headings)]);
    }

    public function test_structured_data_describes_the_site_and_never_a_made_up_event(): void
    {
        $types = function (string $url): array {
            $this->assertSame(1, preg_match('~<script type="application/ld\+json">(.*?)</script>~s', $this->get($url)->assertOk()->getContent(), $m), $url);
            $graph = json_decode($m[1], true, 512, JSON_THROW_ON_ERROR)['@graph'];

            return array_column($graph, null, '@type');
        };
        $this->assertSame(['Organization', 'WebSite'], array_keys($types('/')));
        $this->assertFileExists(public_path('apple-touch-icon.png'));
        foreach (Events::ids() as $id) {
            $sample = $types("/samples/{$id}");
            $this->assertSame(['WebPage', 'BreadcrumbList'], array_keys($sample));
            $this->assertSame([url('/'), url("/samples/{$id}")], array_column($sample['BreadcrumbList']['itemListElement'], 'item'));
        }
        $this->invitation();
        $this->get('/liam-party')->assertOk()->assertDontSee('ld+json', false)->assertDontSee('id="about"', false);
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
