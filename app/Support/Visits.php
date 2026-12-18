<?php

namespace App\Support;

use App\Models\Wedding;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Unique visitors for the owner: each browser counts once in any period, however many pages or days it visited. */
class Visits
{
    public const ZONE = 'Asia/Manila';

    public const DAYS = 30;

    public static function today(): string
    {
        return CarbonImmutable::now(self::ZONE)->toDateString();
    }

    private static function unique(?string $from = null, ?string $to = null, ?string $page = null): int
    {
        return (int) DB::table('visits')
            ->when($from, fn ($q) => $q->where('day', '>=', $from))
            ->when($to, fn ($q) => $q->where('day', '<=', $to))
            ->when($page, fn ($q) => $q->where('page', $page))
            ->distinct()->count('visitor');
    }

    public static function report(): array
    {
        $today = CarbonImmutable::now(self::ZONE)->startOfDay();
        $day = fn (int $ago) => $today->subDays($ago)->toDateString();
        $from = $day(self::DAYS - 1);

        $perDay = DB::table('visits')->where('day', '>=', $from)->groupBy('day')
            ->selectRaw('day, count(distinct visitor) as total')->pluck('total', 'day')
            ->mapWithKeys(fn ($total, $d) => [substr((string) $d, 0, 10) => (int) $total]);
        $daily = [];
        for ($ago = self::DAYS - 1; $ago >= 0; $ago--) {
            $daily[] = ['day' => $day($ago), 'visitors' => $perDay[$day($ago)] ?? 0];
        }

        $by = fn (string $column) => DB::table('visits')->where('day', '>=', $from)->groupBy($column)
            ->selectRaw("{$column} as name, count(distinct visitor) as total")->orderByDesc('total')->get()
            ->map(fn ($r) => ['name' => $r->name, 'visitors' => (int) $r->total])->values();

        $signups = Wedding::where('is_sample', false)
            ->where('created_at', '>=', $today->subDays(self::DAYS - 1)->utc())->count();

        return [
            'today' => self::unique($day(0), $day(0)),
            'yesterday' => self::unique($day(1), $day(1)),
            'week' => self::unique($day(6)),
            'month' => self::unique($from),
            'allTime' => self::unique(),
            'since' => DB::table('visits')->min('day') ? substr((string) DB::table('visits')->min('day'), 0, 10) : null,
            'days' => self::DAYS,
            'daily' => $daily,
            'pages' => $by('page'),
            'sources' => $by('source'),
            // The path to a sale, last 30 days: visited at all, opened the create page, signed up.
            'funnel' => ['visitors' => self::unique($from), 'create' => self::unique($from, null, 'create'), 'signups' => $signups],
        ];
    }
}
