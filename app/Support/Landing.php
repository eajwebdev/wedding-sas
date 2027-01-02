<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/**
 * What the home page needs to be drawn on the server. Most visitors open it on a phone, from Facebook and on mobile
 * data, so it is plain HTML with its styles inside: it shows at once, and still works if a script never arrives.
 */
class Landing
{
    private const WIDTHS = [480, 800];

    /** An event's colors and fonts as CSS variables: the ones the home page uses, as resources/js/lib/theme.ts works them out. */
    public static function style(array $theme): string
    {
        $warm = self::mix($theme['text'], $theme['accentLight'], 0.16);
        $vars = [
            '--bg' => $theme['background'], '--bg-rgb' => self::rgb($theme['background']),
            '--text' => $theme['text'], '--text-rgb' => self::rgb($theme['text']),
            '--text-soft' => self::mix($warm, $theme['background'], 0.06), '--text-mute' => self::mix($warm, $theme['background'], 0.17),
            '--gold' => $theme['accent'], '--gold-hi' => $theme['accentLight'], '--gold-deep' => $theme['accentDeep'], '--btn-text' => $theme['buttonText'],
            '--paper' => $theme['paper'], '--ink' => $theme['ink'],
            '--gold-ink' => self::light($theme['paper']) ? self::mix($theme['accentDeep'], '#000000', 0.14) : $theme['accentLight'],
            '--font-serif' => "'{$theme['serif']}'", '--font-sans' => "'{$theme['sans']}'", '--font-script' => "'{$theme['script']}'",
        ];

        return implode(';', array_map(fn ($name, $value) => "{$name}:{$value}", array_keys($vars), $vars));
    }

    /** The small copies of a photo made by `php artisan landing:photos`, or '' when it has none (a photo the owner uploaded). */
    public static function srcset(string $src): string
    {
        $set = [];
        foreach (self::WIDTHS as $width) {
            $small = self::small($src, $width);
            if (is_file(public_path($small))) {
                $set[] = "{$small} {$width}w";
            }
        }

        return implode(', ', $set);
    }

    /** One small Google Fonts request holding only the letters the page shows in the events' own fonts. */
    public static function fonts(array $events): string
    {
        $families = $letters = [];
        foreach ($events as $e) {
            array_push($families, $e['theme']['serif'], $e['theme']['sans'], $e['theme']['script']);
            $letters[] = "celebration{$e['link']}{$e['noun']}{$e['names']['first']}{$e['names']['second']}{$e['heroLabel']}{$e['date']}{$e['place']}&";
        }
        $letters = array_unique(mb_str_split(implode('', $letters)));
        sort($letters);
        $families = array_diff(array_unique($families), ['Manrope']); // this one is ours: public/fonts/manrope.woff2

        return 'https://fonts.googleapis.com/css2?'.implode('&', array_map(fn ($f) => 'family='.urlencode($f), $families))
            .'&text='.rawurlencode(implode('', $letters)).'&display=swap';
    }

    /** The answer to "Is it really free?". $days: the trial, or null when unpaid invitations are not deleted. $paid: it has a price. */
    public static function free(?int $days, bool $paid): string
    {
        return ($days ? "It is free to try for {$days} ".($days === 1 ? 'day' : 'days') : 'It is free to try').', with every feature on.'
            .($paid ? ' Until it is paid, guests see a "not paid" message on your invitation. A one-time payment removes it, and you will see the price inside before you decide.' : '')
            .($days && $paid ? ' If it is not paid in time, the invitation and everything in it are deleted.' : '');
    }

    /** "January 31", in Philippine time, with the year when it is not this one. The same as saleEnds() in lib/trial.ts. */
    public static function until(string $endsAt): string
    {
        $last = CarbonImmutable::parse($endsAt)->setTimezone('Asia/Manila');

        return $last->format($last->year === CarbonImmutable::now('Asia/Manila')->year ? 'F j' : 'F j, Y');
    }

    /** Writes the small copies of one photo in public/. */
    public static function shrink(string $src): void
    {
        $photo = imagecreatefromstring(file_get_contents(public_path($src)));
        foreach (self::WIDTHS as $width) {
            $file = public_path(self::small($src, $width));
            is_dir(dirname($file)) || mkdir(dirname($file), 0755, true);
            imagewebp(imagescale($photo, min($width, imagesx($photo)), -1, IMG_BICUBIC), $file, 74);
        }
    }

    /** /images/events/debut/staircase.jpg → /images/small/events-debut-staircase-480.webp */
    private static function small(string $src, int $width): string
    {
        return '/images/small/'.str_replace('/', '-', preg_replace('~^/images/|\.\w+$~', '', $src))."-{$width}.webp";
    }

    /** @return list<int> */
    private static function channels(string $hex): array
    {
        return array_map('hexdec', str_split(substr($hex, 1, 6), 2));
    }

    private static function rgb(string $hex): string
    {
        return implode(',', self::channels($hex));
    }

    /** `$amount` of $b blended into $a. */
    private static function mix(string $a, string $b, float $amount): string
    {
        return vsprintf('#%02x%02x%02x', array_map(fn ($x, $y) => (int) round($x + ($y - $x) * $amount), self::channels($a), self::channels($b)));
    }

    private static function light(string $hex): bool
    {
        [$r, $g, $b] = array_map(fn ($v) => $v / 255 <= 0.04045 ? $v / 255 / 12.92 : (($v / 255 + 0.055) / 1.055) ** 2.4, self::channels($hex));

        return 0.2126 * $r + 0.7152 * $g + 0.0722 * $b > 0.3;
    }
}
