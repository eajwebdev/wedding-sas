<?php

namespace Database\Seeders;

use App\Models\Wedding;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Demo guests for the home-page sample, so its dashboard has something to show: personal links (some still waiting),
 * replies through those links, and replies from the open form. Phone numbers are partly hidden, so none reaches a real person.
 *
 * DatabaseSeeder adds them once. To reset them, with fresh dates relative to today:
 *   php artisan db:seed --class=DemoGuestsSeeder
 */
class DemoGuestsSeeder extends Seeder
{
    /** Personal links: name, seats, and the reply [attendance, guests, phone, message, days ago], or null while waiting. */
    private const INVITES = [
        ['Santos Family', 4, ['yes', 4, '0917 ••• 4821', 'We would not miss it for the world! Congratulations, Edwin and Jochel. God bless your union.', 34]],
        ['Lola Remedios & Lolo Ben', 2, ['yes', 2, '', 'Our prayers are with you both, apo. See you on your big day!', 31]],
        ['Villanueva Family', 5, ['yes', 5, '0928 ••• 1174', 'The whole family is coming, kids included. Excited na kaayo!', 29]],
        ['Ninong Ramon & Ninang Lorna', 2, ['yes', 2, '0919 ••• 3307', 'Honored to stand as your sponsors. Mabuhay ang bagong kasal!', 27]],
        ['Dela Peña Family', 4, ['yes', 3, '0915 ••• 6620', 'Three of us can make it. Our eldest has a board exam that week, but she sends her love.', 24]],
        ['Tita Grace', 1, ['yes', 1, '', 'I will bring tissues. Lots of them.', 22]],
        ['Mendoza Family', 3, ['no', 0, '0917 ••• 9052', 'We are so sorry, we will be abroad that week. Sending all our love and a gift ahead of time!', 20]],
        ['Ate Joy & Kuya Mark', 2, ['yes', 2, '0927 ••• 2218', 'Finally!!! We have been waiting for this day. See you there!', 17]],
        ['Ramirez Family', 4, ['yes', 4, '0918 ••• 7743', 'Congratulations! Looking forward to celebrating with you.', 13]],
        ['Engr. Paolo Lim', 1, ['no', 0, '', 'I have a site turnover that weekend. Wishing you both a lifetime of happiness.', 9]],
        ['Bautista Family', 3, ['yes', 3, '0916 ••• 5581', 'Blue outfits ready! Congratulations to the lovely couple.', 6]],
        ['Garcia Family', 4, null],
        ['Tito Nonoy & Tita Bebs', 2, null],
        ['Officemates of Jochel', 6, null],
    ];

    /** Replies from the open form: name, attendance, guests, phone, message, days ago. */
    private const OPEN = [
        ['Kristine Abad', 'yes', 1, '0917 ••• 6034', 'So happy for you, Jochel! Your college barkada will be complete.', 33],
        ['Miguel & Anna Torres', 'yes', 2, '0920 ••• 8812', 'Congratulations, pare! See you in Mabinay.', 30],
        ['Rhea Cabrera', 'yes', 1, '', 'Can\'t wait to see you walk down the aisle. Love you, friend!', 26],
        ['Dennis Uy', 'yes', 2, '0922 ••• 4519', 'Count us in. Congrats, bro!', 23],
        ['Pastor Elmer & Sis. Ruth', 'yes', 2, '0918 ••• 0276', 'We will be praying for you as you start this new journey together.', 21],
        ['Liza Fernandez', 'no', 0, '', 'I\'m due to give birth around that time, but I\'ll be watching your photos. Congratulations!', 19],
        ['Carlo Navarro', 'yes', 1, '0929 ••• 3360', 'Wouldn\'t miss it. Congratulations to you both!', 15],
        ['The Ocampo Sisters', 'yes', 3, '0917 ••• 7195', 'All three of us are coming. Already bought our blue dresses!', 12],
        ['Jun & Maricel Sy', 'yes', 2, '', 'Congratulations, Edwin and Jochel! God bless.', 8],
        ['Arnel Domingo', 'no', 0, '0915 ••• 2287', 'Working abroad that month, but my heart will be there. Congrats!', 5],
        ['Hannah Gomez', 'yes', 1, '0926 ••• 9940', 'Yay! See you on the 26th!', 3],
        ['Patrick & Bea Reyes', 'yes', 2, '0917 ••• 1658', 'Congratulations! Thank you for the beautiful invitation.', 1],
    ];

    private const CODE_CHARS = '23456789abcdefghjkmnpqrstuvwxyz'; // the same letters GuestList uses

    public function run(): void
    {
        $wedding = Wedding::sample();
        if (! $wedding) {
            $this->command?->warn('There is no sample invitation yet, so no demo guests were added.');

            return;
        }

        DB::transaction(function () use ($wedding) {
            DB::table('rsvps')->where('wedding_id', $wedding->id)->delete();
            DB::table('invites')->where('wedding_id', $wedding->id)->delete();

            $now = CarbonImmutable::now('UTC');
            // Spread over the day, so replies don't all arrive at the same minute.
            $at = fn (int $daysAgo, int $i) => $now->subDays($daysAgo)->setTime(8 + ($i * 5) % 13, ($i * 17) % 60)->min($now)->format('Y-m-d H:i:s.v');

            foreach (self::INVITES as $i => [$name, $seats, $reply]) {
                $id = DB::table('invites')->insertGetId([
                    'wedding_id' => $wedding->id, 'code' => $this->code(), 'name' => $name, 'seats' => $seats,
                    'created_at' => $at(40 - $i, $i),
                ]);
                if ($reply) {
                    [$attendance, $guests, $phone, $message, $daysAgo] = $reply;
                    DB::table('rsvps')->insert([
                        'wedding_id' => $wedding->id, 'invite_id' => $id, 'guest_name' => $name, 'attendance' => $attendance,
                        'guest_count' => $guests, 'phone' => $phone, 'message' => $message, 'created_at' => $at($daysAgo, $i),
                    ]);
                }
            }
            foreach (self::OPEN as $i => [$name, $attendance, $guests, $phone, $message, $daysAgo]) {
                DB::table('rsvps')->insert([
                    'wedding_id' => $wedding->id, 'invite_id' => null, 'guest_name' => $name, 'attendance' => $attendance,
                    'guest_count' => $guests, 'phone' => $phone, 'message' => $message, 'created_at' => $at($daysAgo, $i + 3),
                ]);
            }
        });

        $replies = DB::table('rsvps')->where('wedding_id', $wedding->id)->count();
        $coming = DB::table('rsvps')->where('wedding_id', $wedding->id)->where('attendance', 'yes')->sum('guest_count');
        $this->command?->info("Demo guests added to /{$wedding->slug}: {$replies} replies, {$coming} attending.");
    }

    private function code(): string
    {
        do {
            $code = '';
            for ($i = 0; $i < 8; $i++) {
                $code .= self::CODE_CHARS[random_int(0, strlen(self::CODE_CHARS) - 1)];
            }
        } while (DB::table('invites')->where('code', $code)->exists());

        return $code;
    }
}
