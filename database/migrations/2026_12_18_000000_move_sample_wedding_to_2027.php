<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The home-page sample moves from December 26, 2026 to December 26, 2027. Only values still at the old defaults
 * change, so a date or deadline the site owner already edited by hand is kept.
 */
return new class extends Migration
{
    private const MOVES = [
        ['date', 'local', '2026-12-26T15:00', '2027-12-26T15:00'],
        ['text', 'rsvpDeadline', 'Kindly reply by December 1, 2026', 'Kindly reply by December 1, 2027'],
    ];

    public function up(): void
    {
        $this->move(fn (array $m) => [$m[2], $m[3]]);
    }

    public function down(): void
    {
        $this->move(fn (array $m) => [$m[3], $m[2]]);
    }

    private function move(callable $direction): void
    {
        foreach (DB::table('weddings')->where('is_sample', true)->get(['id', 'content']) as $row) {
            $content = json_decode((string) $row->content, true);
            if (! is_array($content)) {
                continue;
            }
            $changed = false;
            foreach (self::MOVES as $m) {
                [$from, $to] = $direction($m);
                if (($content[$m[0]][$m[1]] ?? null) === $from) {
                    $content[$m[0]][$m[1]] = $to;
                    $changed = true;
                }
            }
            if ($changed) {
                DB::table('weddings')->where('id', $row->id)->update(['content' => json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            }
        }
    }
};
