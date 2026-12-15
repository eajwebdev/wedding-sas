<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/**
 * Everything a couple can edit. resources/content/starter.json is both the starting content of a new invitation and
 * the list of what exists: clean() copies only those fields, so unknown or malformed input can never be stored.
 */
class WeddingContent
{
    public const FONTS = [
        'serif' => ['Cormorant Garamond', 'Playfair Display', 'EB Garamond', 'Cinzel', 'Lora', 'Bodoni Moda', 'Marcellus', 'Italiana', 'Cinzel Decorative', 'Prata', 'Gilda Display', 'Cormorant Upright'],
        'sans' => ['Manrope', 'Montserrat', 'Jost', 'Raleway', 'Nunito Sans', 'Josefin Sans', 'Poppins', 'Quicksand', 'DM Sans', 'Outfit'],
        'script' => ['Great Vibes', 'Parisienne', 'Alex Brush', 'Allura', 'Pinyon Script', 'Sacramento', 'Dancing Script', 'Tangerine', 'Italianno', 'Petit Formal Script', 'Monsieur La Doulaise', 'Rouge Script'],
    ];

    public const PROGRAM_ICONS = ['rings', 'car', 'mic', 'heart', 'utensils', 'cake', 'music', 'puzzle', 'message', 'trophy', 'camera', 'wine'];

    public const GIFT_ICONS = ['envelope', 'plane', 'home', 'heart'];

    // Lists: how many items they may hold, and one blank item with every field an item has.
    private const LISTS = [
        'chapters' => [10, ['eyebrow' => '', 'title' => '', 'body' => '']],
        'photos' => [40, ['src' => '', 'label' => '', 'width' => 1600, 'height' => 1067, 'x' => 0.5, 'y' => 0.5, 'backdrop' => true, 'gallery' => true]],
        'program' => [40, ['time' => '', 'title' => '', 'icon' => 'heart']],
        'motif.palette' => [12, ['name' => '', 'hex' => '#d6b26e', 'note' => '']],
        'motif.attire' => [12, ['role' => '', 'detail' => '']],
        'gifts.items' => [12, ['title' => '', 'detail' => '', 'icon' => 'heart']],
        'gifts.accounts' => [10, ['label' => '', 'name' => '', 'number' => '']],
        'faq' => [30, ['q' => '', 'a' => '']],
    ];

    private const RANGES = [
        'date.arrivalMinutes' => [0, 720], 'date.durationMinutes' => [30, 1440], 'rsvp.openMaxGuests' => [1, 20],
        'photos.width' => [1, 10000], 'photos.height' => [1, 10000], 'photos.x' => [0, 1], 'photos.y' => [0, 1],
    ];

    private static function read(string $file): array
    {
        static $cache = [];

        return $cache[$file] ??= json_decode(file_get_contents(resource_path("content/{$file}.json")), true, 512, JSON_THROW_ON_ERROR);
    }

    public static function starter(): array
    {
        return self::read('starter');
    }

    /** The design choices and what each may be set to; the dashboard builds its buttons from the same file. */
    public static function styles(): array
    {
        return array_map(fn (array $s) => array_keys($s['options']), self::read('styles'));
    }

    /** The home-page example: the starter with the sample couple's own content on top. */
    public static function sample(): array
    {
        return self::merge(self::starter(), self::read('sample'));
    }

    /** A new couple's first version: starter text with their names and date filled in. */
    public static function forCouple(string $first, string $second, ?string $date): array
    {
        $content = self::starter();
        $content['names'] = ['first' => $first, 'second' => $second];
        $content['date']['local'] = $date ? "{$date}T15:00" : '';
        $tag = preg_replace('/[^\pL\pN]+/u', '', $first).'And'.preg_replace('/[^\pL\pN]+/u', '', $second);
        $content['hashtag'] = "#{$tag}";

        return self::clean($content);
    }

    /** Stored content plus any fields added to the starter since it was saved. Lists are replaced, never mixed. */
    public static function merge(array $base, array $over): array
    {
        foreach ($over as $key => $value) {
            $base[$key] = is_array($value) && is_array($base[$key] ?? null) && ! array_is_list($base[$key])
                ? self::merge($base[$key], $value) : $value;
        }

        return $base;
    }

    /** Keeps only known fields with the right type, length and format. `$weddingId` limits uploads to the couple's own folder. */
    public static function clean(array $input, ?int $weddingId = null): array
    {
        $out = self::walk(self::starter(), $input, '', $weddingId);

        // Sections: the couple's order first, then any they didn't send; each once.
        $sections = [];
        $known = array_column(self::starter()['sections'], 'on', 'id');
        foreach (is_array($input['sections'] ?? null) ? $input['sections'] : [] as $s) {
            $id = is_array($s) && is_string($s['id'] ?? null) ? $s['id'] : '';
            if (isset($known[$id]) && ! isset($sections[$id])) {
                $sections[$id] = ['id' => $id, 'on' => (bool) ($s['on'] ?? true)];
            }
        }
        foreach ($known as $id => $on) {
            $sections[$id] ??= ['id' => $id, 'on' => $on];
        }
        $out['sections'] = array_values($sections);

        return $out;
    }

    private static function walk(array $template, array $input, string $path, ?int $weddingId): array
    {
        $out = [];
        foreach ($template as $key => $default) {
            $at = $path === '' ? $key : "{$path}.{$key}";
            $value = $input[$key] ?? null;
            if ($at === 'sections') {
                continue;
            }
            if (isset(self::LISTS[$at])) {
                [$max, $blank] = self::LISTS[$at];
                $items = [];
                foreach (array_slice(is_array($value) ? array_values($value) : $default, 0, $max) as $item) {
                    if (! is_array($item)) {
                        continue;
                    }
                    $item = self::walk($blank, $item, $at, $weddingId);
                    if ($at !== 'photos' || $item['src'] !== '') {
                        $items[] = $item;
                    }
                }
                $out[$key] = $items;
            } elseif (is_array($default)) {
                $out[$key] = self::walk($default, is_array($value) ? $value : [], $at, $weddingId);
            } else {
                $out[$key] = self::scalar($at, $value, $default, $weddingId);
            }
        }

        return $out;
    }

    private static function scalar(string $at, mixed $value, mixed $default, ?int $weddingId): mixed
    {
        if (is_bool($default)) {
            return is_bool($value) ? $value : $default;
        }
        if (is_int($default) || is_float($default)) {
            if (! is_int($value) && ! is_float($value)) {
                return $default;
            }
            [$min, $max] = self::RANGES[$at];
            $value = max($min, min($max, $value));

            return is_int($default) ? (int) $value : round((float) $value, 4);
        }
        if (! is_string($value)) {
            return $default;
        }
        $value = trim(str_replace("\r\n", "\n", mb_scrub($value)));
        [$group, $field] = array_pad(explode('.', $at, 2), 2, '');

        return match (true) {
            $group === 'theme' && isset(self::FONTS[$field]) => in_array($value, self::FONTS[$field], true) ? $value : $default,
            $group === 'style' => in_array($value, self::styles()[$field], true) ? $value : $default,
            $group === 'theme', $at === 'motif.palette.hex' => preg_match('/^#[0-9a-f]{6}$/i', $value) ? strtolower($value) : $default,
            $at === 'program.icon' => in_array($value, self::PROGRAM_ICONS, true) ? $value : $default,
            $at === 'gifts.items.icon' => in_array($value, self::GIFT_ICONS, true) ? $value : $default,
            $at === 'date.local' => self::isLocalDate($value) ? $value : '',
            $at === 'date.timezone' => in_array($value, timezone_identifiers_list(), true) ? $value : $default,
            $group === 'media', $at === 'logo', $at === 'photos.src' => self::isOwnFile($value, $weddingId) ? $value : '',
            $at === 'text.footerCreditUrl' => preg_match('~^https?://[^\s"<>]+$~i', $value) ? mb_substr($value, 0, 300) : '',
            $group === 'names' => $value === '' ? $default : mb_substr($value, 0, 60),
            default => mb_substr($value, 0, self::maxLength($at)),
        };
    }

    private static function maxLength(string $at): int
    {
        return match (true) {
            $at === 'monogram' => 12,
            in_array($at, ['faq.a', 'chapters.body', 'motif.intro', 'gifts.intro'], true) => 1500,
            default => 400,
        };
    }

    private static function isLocalDate(string $value): bool
    {
        $date = \DateTime::createFromFormat('!Y-m-d\TH:i', $value);

        return $date !== false && $date->format('Y-m-d\TH:i') === $value;
    }

    /** Built-in artwork, or a file in this wedding's own upload folder. */
    private static function isOwnFile(string $path, ?int $weddingId): bool
    {
        if (preg_match('~^/(images/(starter/)?[a-z0-9-]+\.(jpg|png)|opengraph-image\.jpg)$~', $path)) {
            return true;
        }

        return $weddingId !== null && preg_match("~^/uploads/{$weddingId}/[a-z0-9]+\.(jpg|png|mp3)$~", $path) === 1;
    }

    /** The ceremony start with its time zone, or null while the date is undecided. */
    public static function startsAt(array $content): ?CarbonImmutable
    {
        $local = $content['date']['local'];

        return $local === '' ? null : CarbonImmutable::parse($local, $content['date']['timezone']);
    }

    public static function title(array $content): string
    {
        return $content['names']['first'].' & '.$content['names']['second'];
    }

    public static function dateDisplay(array $content): string
    {
        return $content['date']['display'] ?: (self::startsAt($content)?->format('l, F j, Y') ?? '');
    }
}
