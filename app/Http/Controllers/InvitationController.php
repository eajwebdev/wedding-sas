<?php

namespace App\Http\Controllers;

use App\Models\Wedding;
use App\Support\Billing;
use App\Support\WeddingContent;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

/** The pages guests open: the sample at / and each couple's invitation at /<slug>. */
class InvitationController extends Controller
{
    /** The sample the site owner edits, or the built-in one before `php artisan db:seed` has run. */
    public function sample(): View
    {
        Billing::purgeSoon();
        $wedding = Wedding::sample();

        return $this->page($wedding?->fullContent() ?? WeddingContent::sample(), $wedding->slug ?? '', true, url('/'), offer: Billing::offer());
    }

    public function show(Request $request, string $slug): View
    {
        $wedding = self::find($request, $slug);

        Billing::purgeSoon();
        $content = $wedding->fullContent();
        // Unpaid: guests see everything, under a bar and reminders to pay. The couple's dashboard preview has neither.
        $editing = $request->has('preview') && $request->user()?->id === $wedding->user_id;
        $trial = $editing ? null : Billing::trial($wedding);

        return $this->page($content, $slug, $wedding->is_sample, url($slug), $trial);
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
        $title = WeddingContent::title($content);
        $when = WeddingContent::dateDisplay($content);
        $place = $content['venue']['name'] ?: $content['venue']['ceremony'];
        $image = $content['media']['shareImage'] ?: ($content['photos'][0]['src'] ?? '/images/starter/hand-in-hand.jpg');

        return view('app', [
            'page' => 'home',
            'title' => $content['text']['shareTitle'] ?: "{$title} | Our Wedding",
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
        $names = WeddingContent::title($content);

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Wedding Invitations//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            "UID:{$slug}@".$request->getHost(),
            'DTSTAMP:'.$stamp(CarbonImmutable::now('UTC')),
            'DTSTART:'.$stamp($start),
            'DTEND:'.$stamp($end),
            'SUMMARY:'.$escape("{$names}'s Wedding"),
            'DESCRIPTION:'.$escape("Celebrate {$names}'s wedding with us. ".url($slug)),
            'LOCATION:'.$escape($place),
            'STATUS:CONFIRMED',
            'END:VEVENT',
            'END:VCALENDAR',
        ];

        // iPhone Safari shows Calendar's "Add" screen for an inline file; as an attachment it can stop at a download prompt.
        $disposition = preg_match('/iPhone|iPad|iPod/i', (string) $request->userAgent()) ? 'inline' : 'attachment';

        return response(implode("\r\n", $lines)."\r\n", 200, [
            'Content-Type' => 'text/calendar; charset=utf-8',
            'Content-Disposition' => "{$disposition}; filename=\"{$slug}-wedding.ics\"",
            'Cache-Control' => 'no-cache',
            'Vary' => 'User-Agent',
        ]);
    }
}
