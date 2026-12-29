<?php

namespace App\Support;

/**
 * The kinds of events people can make an invitation for. resources/content/events.json describes each one (labels, name
 * boxes, design); resources/content/events/<id>.json holds its starting words and its sample.
 */
class Events
{
    public const DEFAULT = 'wedding'; // invitations made before there were other events have no "event" of their own

    /** @return array<string, array<string, mixed>> */
    public static function all(): array
    {
        static $events = null;

        return $events ??= json_decode(file_get_contents(resource_path('content/events.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    /** @return list<string> */
    public static function ids(): array
    {
        return array_keys(self::all());
    }

    public static function valid(mixed $id): string
    {
        return is_string($id) && isset(self::all()[$id]) ? $id : self::DEFAULT;
    }

    /** @return array<string, mixed> */
    public static function get(mixed $id): array
    {
        return self::all()[self::valid($id)];
    }

    /** "Chela & Maria", or just "Sofia" where one person (or one event name) is celebrated. */
    public static function names(string $first, string $second): string
    {
        return $second === '' ? $first : "{$first} & {$second}";
    }

    /** 1 → 1st, 22 → 22nd, 13 → 13th */
    public static function ordinal(int $n): string
    {
        $end = in_array($n % 100, [11, 12, 13], true) ? 'th' : (['th', 'st', 'nd', 'rd'][$n % 10] ?? 'th');

        return $n.$end;
    }
}
