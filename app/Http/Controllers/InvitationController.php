<?php

namespace App\Http\Controllers;

use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Events;
use App\Support\Landing;
use App\Support\Seo;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

/** The home page, a sample of every kind of event at /samples/<event>, and each customer's invitation at /<slug>. */
class InvitationController extends Controller
{
    /** Every kind of event, each shown in the colors, fonts and words of its own sample. /?event=debut opens with that one (for ads). */
    public function home(Request $request): View
    {
        Billing::purgeSoon();
        $events = [];
        foreach (Events::all() as $id => $spec) {
            $sample = $this->sampleContent($id);
            $photo = array_intersect_key($sample['photos'][0] ?? ['src' => $spec['image'], 'x' => 0.5, 'y' => 0.5], ['src' => 1, 'x' => 1, 'y' => 1]);
            $offer = Billing::offer($id);
            $sale = $offer['sale'] ?? null;
            $events[$id] = [
                'id' => $id, 'label' => $spec['label'], 'link' => Seo::page($id)['link'], 'create' => Seo::page($id)['create'], 'noun' => $spec['noun'], 'pitch' => $spec['pitch'], 'features' => $spec['features'],
                'theme' => $sample['theme'], 'hero' => $sample['style']['hero'], 'names' => $sample['names'], 'heroLabel' => $sample['text']['heroLabel'],
                'date' => WeddingContent::dateDisplay($sample), 'place' => $sample['venue']['name'],
                'offer' => $offer, 'sale' => $sale ? "{$sale['name']} until ".Landing::until($sale['endsAt']).'.' : '',
                'photo' => $photo, 'srcset' => Landing::srcset($photo['src']), 'style' => Landing::style($sample['theme']),
            ];
        }

        $picked = $events[Events::valid($request->query('event'))];

        return view('app', [
            'page' => 'landing',
            'title' => Seo::HOME_TITLE,
            'description' => Seo::HOME_DESCRIPTION,
            'schema' => Seo::homeSchema(),
            'image' => url('/images/events/og.jpg?v=2'), 'imageSize' => [1200, 630], 'url' => url('/'), // raise v when the picture changes, or Facebook keeps the old one
            'background' => $picked['theme']['background'], 'index' => true,
            'data' => ['events' => $events, 'picked' => $picked, 'fonts' => Landing::fonts($events), 'days' => Billing::mode() !== '' ? Billing::trialDays() : null],
        ]);
    }

    public function sample(string $event): View
    {
        abort_unless(in_array($event, Events::ids(), true), 404);
        $wedding = $event === Events::DEFAULT ? Wedding::sample() : null;

        $spec = Events::get($event);
        $content = $this->sampleContent($event);
        $view = $this->page($content, $wedding->slug ?? '', true, url("/samples/{$event}"), offer: Billing::offer($event));

        // People search for "debut invitation", not for the name on the sample.
        $view->with([
            'title' => "{$spec['label']} invitation website sample | {$view->getData()['title']}",
            'description' => "Online {$spec['noun']} invitation with the map, the program and RSVP in one link. {$view->getData()['description']}",
        ]);

        return $view->with([
            'schema' => Seo::sampleSchema($event, $view->getData()),
            'about' => Seo::about($event, $content), // printed under the invitation, so the page can be read without JavaScript
        ]);
    }

    /** The site owner edits the wedding sample in their dashboard; the others, and a site not seeded yet, use the built-in ones. */
    private function sampleContent(string $event): array
    {
        return ($event === Events::DEFAULT ? Wedding::sample()?->fullContent() : null) ?? WeddingContent::sample($event);
    }

    public function show(Request $request, string $slug): View
    {
        $wedding = self::find($request, $slug);

        Billing::purgeSoon();
        $content = $wedding->fullContent();
        // Unpaid: guests see everything, under a bar and reminders to pay. The couple's dashboard preview has neither.
        $editing = $request->has('preview') && $request->user()?->id === $wedding->user_id;
        $trial = $editing ? null : Billing::trial($wedding);

        return $this->page($content, $slug, $wedding->is_sample, url($wedding->is_sample ? '/samples/'.Events::DEFAULT : $slug), $trial);
    }

    public static function find(Request $request, string $slug): Wedding
    {
        $wedding = Wedding::where('slug', $slug)->first();
        abort_unless($wedding && $wedding->visibleTo($request->user()), 404);

        return $wedding;
    }

    /** `$offer`: the price and any sale, shown to visitors of the sample so they know what their own will cost. */
    private function page(array $content, string $slug, bool $sample, string $url, ?array $trial = null, ?array $offer = null): View
    {
        $when = WeddingContent::dateDisplay($content);
        $place = $content['venue']['name'] ?: $content['venue']['ceremony'];
        $image = $content['media']['shareImage'] ?: ($content['photos'][0]['src'] ?? Events::get($content['event'])['image']);

        return view('app', [
            'page' => 'home',
            'title' => $content['text']['shareTitle'] ?: WeddingContent::heading($content, 'title'),
            'description' => $content['text']['shareDescription']
                ?: "You're invited to celebrate with us".($when ? " on {$when}" : '').($place ? " at {$place}" : '').'.',
            'image' => url($image),
            'url' => $url,
            'background' => $content['theme']['background'],
            'index' => $sample, // couples' invitations are for their guests, not for search engines
            'data' => ['content' => $content, 'slug' => $slug, 'sample' => $sample, 'trial' => $trial, 'offer' => $offer],
        ]);
    }

    /** A real .ics response opens the native add-event screen on Apple devices. */
    public function calendar(Request $request, string $slug): Response
    {
        $content = self::find($request, $slug)->fullContent();
        $ceremony = WeddingContent::startsAt($content) ?? abort(404);
        $start = $ceremony->utc()->subMinutes($content['date']['arrivalMinutes']);
        $end = $start->addMinutes($content['date']['durationMinutes']);
        $stamp = fn (CarbonImmutable $date): string => $date->format('Ymd\\THis\\Z');
        $escape = fn (string $value): string => str_replace(
            ['\\', ';', ',', "\r\n", "\r", "\n"],
            ['\\\\', '\\;', '\\,', '\\n', '\\n', '\\n'],
            $value,
        );
        $place = implode(', ', array_filter([$content['venue']['name'] ?: $content['venue']['ceremony'], $content['venue']['address']]));
        $name = WeddingContent::heading($content, 'calendar');

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//EventDay PH//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            "UID:{$slug}@".$request->getHost(),
            'DTSTAMP:'.$stamp(CarbonImmutable::now('UTC')),
            'DTSTART:'.$stamp($start),
            'DTEND:'.$stamp($end),
            'SUMMARY:'.$escape($name),
            'DESCRIPTION:'.$escape("You're invited: {$name}. ".url($slug)),
            'LOCATION:'.$escape($place),
            'STATUS:CONFIRMED',
            'END:VEVENT',
            'END:VCALENDAR',
        ];

        // iPhone Safari shows Calendar's "Add" screen for an inline file; as an attachment it can stop at a download prompt.
        $disposition = preg_match('/iPhone|iPad|iPod/i', (string) $request->userAgent()) ? 'inline' : 'attachment';

        return response(implode("\r\n", $lines)."\r\n", 200, [
            'Content-Type' => 'text/calendar; charset=utf-8',
            'Content-Disposition' => "{$disposition}; filename=\"{$slug}.ics\"",
            'Cache-Control' => 'no-cache',
            'Vary' => 'User-Agent',
        ]);
    }
}
