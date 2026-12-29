<?php

namespace App\Support;

/**
 * How much of their invitation a couple has made their own, for the site owner: a couple who changed the photos, design
 * and wording is far more likely to pay than one who only signed up. Each step counts the same; names don't count,
 * since every couple types them at sign-up.
 */
class Interest
{
    /** @var array<string, string> step => what the owner reads */
    public const STEPS = [
        'date' => 'Event date', 'venue' => 'Venue', 'photos' => 'Own photos', 'logo' => 'Logo or initials',
        'design' => 'Design', 'music' => 'Music', 'text' => 'Wording', 'sections' => 'Sections',
        'invites' => 'Guest links', 'replies' => 'Guest replies',
    ];

    /** @return array{percent: int, done: list<string>, missing: list<string>} */
    public static function of(array $content, int $invites, int $replies): array
    {
        $s = WeddingContent::starter(Events::valid($content['event'] ?? null));
        // The number typed at sign-up (40th, 7th) sets these two, so by themselves they don't count either.
        unset($content['text']['heroLabel'], $s['text']['heroLabel']);
        $monogram = (string) ($content['monogram'] ?? '');
        $changed = fn (string ...$keys) => array_filter($keys, fn ($k) => ($content[$k] ?? null) != ($s[$k] ?? null)) !== [];
        $steps = [
            'date' => ($content['date']['local'] ?? '') !== '',
            'venue' => $changed('venue'),
            'photos' => $changed('photos'),
            'logo' => ($content['logo'] ?? '') !== '' || ($monogram !== $s['monogram'] && $monogram !== '' && ! ctype_digit($monogram)),
            'design' => $changed('theme', 'style', 'effects'),
            'music' => ($content['media']['music'] ?? null) != ($s['media']['music'] ?? null),
            'text' => $changed('text', 'chapters', 'program', 'motif', 'people', 'facts', 'gifts', 'faq', 'dressCode'),
            'sections' => $changed('sections'),
            'invites' => $invites > 0,
            'replies' => $replies > 0,
        ];
        $done = array_keys(array_filter($steps));

        return [
            'percent' => (int) round(count($done) / count($steps) * 100),
            'done' => array_map(fn ($k) => self::STEPS[$k], $done),
            'missing' => array_map(fn ($k) => self::STEPS[$k], array_keys(array_filter($steps, fn ($v) => ! $v))),
        ];
    }
}
