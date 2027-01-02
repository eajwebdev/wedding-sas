<?php

namespace App\Support;

/** What search engines are told about the home page and the samples. The words about each event are in resources/content/pages.json. */
class Seo
{
    public const HOME_TITLE = 'Digital Invitations for Weddings, Debuts & Birthdays in the Philippines | EventDay PH';

    // "Free to try", never just "free": an unpaid invitation shows guests a "not paid" message.
    public const HOME_DESCRIPTION = 'Create an online invitation for weddings, debuts, birthdays, christenings and more. Add your map, program, photos and RSVP in one shareable link. Free to try.';

    /** @return array<string, mixed> */
    public static function page(string $event): array
    {
        static $pages = null;
        $pages ??= json_decode(file_get_contents(resource_path('content/pages.json')), true, 512, JSON_THROW_ON_ERROR);

        return $pages[$event];
    }

    /** What views/about.blade.php prints under a sample: about this kind of invitation, and the sample's own details as text. */
    public static function about(string $event, array $content): array
    {
        $venue = $content['venue'];
        $places = array_unique(array_filter([$venue['ceremony'], $venue['reception'], $venue['name']]));

        return [
            'event' => $event,
            'info' => self::page($event),
            'related' => array_map(fn (string $id) => ['id' => $id] + self::page($id), self::page($event)['related']),
            'facts' => array_filter([
                'Invitation' => WeddingContent::heading($content, 'calendar'),
                'Date' => WeddingContent::dateDisplay($content),
                'Time' => $content['date']['timeDisplay'],
                'Venue' => implode(', ', array_filter([implode(' and ', $places), $venue['address']])),
                'Dress code' => $content['dressCode'],
                'Program' => implode(', ', array_column($content['program'], 'title')),
            ]),
            'free' => Landing::free(Billing::mode() !== '' ? Billing::trialDays() : null, Billing::offer($event) !== null),
            'style' => Landing::style($content['theme']),
        ];
    }

    public static function homeSchema(): array
    {
        return ['@context' => 'https://schema.org', '@graph' => [
            ['@type' => 'Organization', '@id' => url('/').'#organization', 'name' => 'EventDay PH', 'url' => url('/'), 'logo' => url('/apple-touch-icon.png')],
            ['@type' => 'WebSite', '@id' => url('/').'#website', 'name' => 'EventDay PH', 'url' => url('/'), 'inLanguage' => 'en',
                'description' => self::HOME_DESCRIPTION, 'publisher' => ['@id' => url('/').'#organization']],
        ]];
    }

    /** No Event here: the samples are made-up parties, and search engines would list them as real ones. `$view`: the page's title and so on. */
    public static function sampleSchema(string $event, array $view): array
    {
        return ['@context' => 'https://schema.org', '@graph' => [
            ['@type' => 'WebPage', '@id' => $view['url'], 'url' => $view['url'], 'name' => $view['title'], 'description' => $view['description'], 'inLanguage' => 'en',
                'primaryImageOfPage' => ['@type' => 'ImageObject', 'url' => $view['image']], 'isPartOf' => ['@id' => url('/').'#website'], 'breadcrumb' => ['@id' => $view['url'].'#breadcrumb']],
            ['@type' => 'BreadcrumbList', '@id' => $view['url'].'#breadcrumb', 'itemListElement' => [
                ['@type' => 'ListItem', 'position' => 1, 'name' => 'EventDay PH', 'item' => url('/')],
                ['@type' => 'ListItem', 'position' => 2, 'name' => self::page($event)['link'], 'item' => $view['url']],
            ]],
        ]];
    }
}
