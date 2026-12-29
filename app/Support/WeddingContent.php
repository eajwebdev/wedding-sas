<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/**
 * Everything a customer can edit. resources/content/starter.json is both the starting content of a new wedding and
 * the list of what exists: clean() copies only those fields, so unknown or malformed input can never be stored.
 * Other events start from it too, with their own words, pictures and design on top (see Events).
 */
class WeddingContent
{
    public const FONTS = [
        'serif' => ['Cormorant Garamond', 'Playfair Display', 'EB Garamond', 'Cinzel', 'Lora', 'Bodoni Moda', 'Marcellus', 'Italiana', 'Cinzel Decorative', 'Prata', 'Gilda Display', 'Cormorant Upright', 'Fredoka'],
        'sans' => ['Manrope', 'Montserrat', 'Jost', 'Raleway', 'Nunito Sans', 'Josefin Sans', 'Poppins', 'Quicksand', 'DM Sans', 'Outfit'],
        'script' => ['Great Vibes', 'Parisienne', 'Alex Brush', 'Allura', 'Pinyon Script', 'Sacramento', 'Dancing Script', 'Tangerine', 'Italianno', 'Petit Formal Script', 'Monsieur La Doulaise', 'Rouge Script', 'Pacifico'],
    ];

    public const PROGRAM_ICONS = ['rings', 'car', 'mic', 'heart', 'utensils', 'cake', 'music', 'puzzle', 'message', 'trophy', 'camera', 'wine',
        'crown', 'flower', 'candle', 'gift', 'church', 'party', 'baby', 'cap', 'book', 'star', 'wand'];

    public const GIFT_ICONS = ['envelope', 'plane', 'home', 'heart', 'gift', 'book', 'baby', 'toy'];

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
        'people' => [12, ['title' => '', 'note' => '', 'icon' => 'heart', 'names' => '']],
        'facts' => [12, ['value' => '', 'label' => '']],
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

    /** The starting content for one kind of event. */
    public static function starter(string $event = Events::DEFAULT): array
    {
        static $cache = [];
        $event = Events::valid($event);

        return $cache[$event] ??= $event === Events::DEFAULT ? self::read('starter') : array_replace(
            self::merge(self::merge(self::read('starter'), self::read('events/_shared')), self::read("events/{$event}")['starter'] + [
                'theme' => Events::get($event)['theme'], 'style' => Events::get($event)['style'],
            ]),
            ['event' => $event],
        );
    }

    /** The design choices and what each may be set to; the dashboard builds its buttons from the same file. */
    public static function styles(): array
    {
        return array_map(fn (array $s) => array_keys($s['options']), self::read('styles'));
    }

    /** The example of one kind of event: its starter with a made-up host's own content on top. */
    public static function sample(string $event = Events::DEFAULT): array
    {
        $event = Events::valid($event);

        return self::merge(self::starter($event), $event === Events::DEFAULT ? self::read('sample') : self::read("events/{$event}")['sample']);
    }

    public static function forCouple(string $first, string $second, ?string $date): array
    {
        return self::forEvent(Events::DEFAULT, $first, $second, $date);
    }

    /** A new customer's first version: starter text with their names, date and (birthdays, anniversaries) number filled in. */
    public static function forEvent(string $event, string $first, string $second, ?string $date, ?int $age = null): array
    {
        $content = self::starter($event);
        $content['names'] = ['first' => $first, 'second' => $second];
        $content['date']['local'] = $date ? "{$date}T15:00" : '';
        $bare = fn (string $name) => preg_replace('/[^\pL\pN]+/u', '', $name);
        $content['hashtag'] = '#'.$bare($first).($second === '' ? '' : 'And'.$bare($second));

        return self::clean(self::withAge($content, $event, $age));
    }

    /** The number a birthday or anniversary is about becomes the logo and the line above the name; without one the logo is their initial. */
    private static function withAge(array $content, string $event, ?int $age): array
    {
        $spec = Events::get($event)['age'];
        if ($spec) {
            $content['monogram'] = $age ? (string) $age : '';
            if ($age) {
                $content['text']['heroLabel'] = str_replace('{ordinal}', Events::ordinal($age), $spec['hero']);
            }
        }

        return $content;
    }

    /** Moves content to another kind of event: fields nobody changed take the new event's starting value. */
    public static function switchEvent(array $content, string $event): array
    {
        $swap = function (array $now, array $from, array $to) use (&$swap): array {
            foreach ($to as $key => $value) {
                $same = ($now[$key] ?? null) == ($from[$key] ?? null);
                if (is_array($value) && ! array_is_list($value)) {
                    $now[$key] = $swap($now[$key] ?? [], $from[$key] ?? [], $value);
                } elseif ($same) {
                    $now[$key] = $value;
                }
            }

            return $now;
        };
        $names = $content['names']; // always typed by them
        $from = self::starter($content['event']);
        $to = self::starter($event);
        if (ctype_digit($content['monogram']) && Events::get($content['event'])['age']) { // "The 40th birthday of" is not their own wording
            $from = self::withAge($from, $content['event'], (int) $content['monogram']);
            $to = self::withAge($to, $event, (int) $content['monogram']);
        }
        $content = $swap($content, $from, $to);

        return ['event' => $event, 'names' => $names] + $content;
    }

    /** Stored content completed with every field and section added to the site since it was saved. */
    public static function complete(array $stored): array
    {
        $starter = self::starter(Events::valid($stored['event'] ?? null));
        $content = self::merge($starter, $stored);
        $content['sections'] = self::sections($content['sections'], $starter);

        return $content;
    }

    /** The saved order first, then any section it doesn't have yet; each once. */
    private static function sections(mixed $sent, array $starter): array
    {
        $sections = [];
        $known = array_column($starter['sections'], 'on', 'id');
        foreach (is_array($sent) ? $sent : [] as $s) {
            $id = is_array($s) && is_string($s['id'] ?? null) ? $s['id'] : '';
            if (isset($known[$id]) && ! isset($sections[$id])) {
                $sections[$id] = ['id' => $id, 'on' => (bool) ($s['on'] ?? true)];
            }
        }
        foreach ($known as $id => $on) {
            $sections[$id] ??= ['id' => $id, 'on' => $on];
        }

        return array_values($sections);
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
        $starter = self::starter(Events::valid($input['event'] ?? null));
        $out = self::walk($starter, $input, '', $weddingId);
        $out['sections'] = self::sections($input['sections'] ?? null, $starter);

        return $out;
    }

    private static function walk(array $template, array $input, string $path, ?int $weddingId): array
    {
        $out = [];
        foreach ($template as $key => $default) {
            $at = $path === '' ? $key : "{$path}.{$key}";
            $value = $input[$key] ?? null;
            if ($value === null && is_string($default) && array_key_exists($key, $input)) {
                $value = ''; // Laravel turns an emptied box into null: it was cleared on purpose, not left out
            }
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
            $at === 'event' => $default, // the starter was already picked by it
            $group === 'theme' && isset(self::FONTS[$field]) => in_array($value, self::FONTS[$field], true) ? $value : $default,
            $group === 'style' => in_array($value, self::styles()[$field], true) ? $value : $default,
            $group === 'theme', $at === 'motif.palette.hex' => preg_match('/^#[0-9a-f]{6}$/i', $value) ? strtolower($value) : $default,
            $at === 'program.icon', $at === 'people.icon' => in_array($value, self::PROGRAM_ICONS, true) ? $value : $default,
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
            in_array($at, ['faq.a', 'chapters.body', 'motif.intro', 'gifts.intro', 'people.names'], true) => 1500,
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
        if (preg_match('~^/(images/(starter/|events/[a-z]+/)?[a-z0-9-]+\.(jpg|png)|opengraph-image\.jpg)$~', $path)) {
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
        return Events::names($content['names']['first'], $content['names']['second']);
    }

    /** What the event is called: `$kind` is "title" (link previews) or "calendar". */
    public static function heading(array $content, string $kind): string
    {
        return str_replace('{names}', self::title($content), Events::get($content['event'] ?? null)[$kind]);
    }

    public static function dateDisplay(array $content): string
    {
        return $content['date']['display'] ?: (self::startsAt($content)?->format('l, F j, Y') ?? '');
    }
}
