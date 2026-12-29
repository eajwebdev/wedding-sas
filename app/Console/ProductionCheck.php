<?php

namespace App\Console;

use App\Models\User;
use App\Models\Wedding;
use App\Support\Billing;
use App\Support\Events;
use Illuminate\Support\Facades\DB;

/**
 * Everything the live site needs before real couples pay, as [ok, what was checked, what to do when it fails].
 * `php artisan weddings:check` prints it; a failure means couples or payments would be affected.
 */
class ProductionCheck
{
    /** @return list<array{0: bool, 1: string, 2: string, 3?: bool}> the fourth value marks advice, not a failure */
    public static function run(): array
    {
        $url = (string) config('app.url');
        $mailer = (string) config('mail.default');
        $dbReady = self::databaseReady();
        // Without a database the checks below can't ask it anything; the database line says what to fix.
        $owner = $dbReady ? User::where('is_owner', true)->first() : null;
        $sample = $dbReady && Wedding::sample() !== null;
        $uploads = (string) config('wedding.upload_path');

        $checks = [
            [app()->environment('production'), 'APP_ENV is production', 'Set APP_ENV=production in .env.'],
            [! config('app.debug'), 'APP_DEBUG is off', 'Set APP_DEBUG=false: error pages would show your passwords and code.'],
            [(string) config('app.key') !== '', 'APP_KEY is set', 'Run: php artisan key:generate'],
            [str_starts_with($url, 'https://') && ! preg_match('~//(localhost|127\.|192\.168\.|(www\.)?(yourdomain|example)\.)~i', $url), "APP_URL is your https address ({$url})",
                'Set APP_URL=https://yourdomain.com: link previews, calendar files and password emails use it.'],
            [(bool) config('session.secure'), 'Sign-in cookie is https only', 'Set SESSION_SECURE_COOKIE=true.'],
            [$dbReady, 'Database is reachable and up to date', 'Check the DB_ lines, then run: php artisan migrate --force'],
            [is_file(public_path('build/manifest.json')), 'Built pages are uploaded (public/build)', 'Run npm run build and upload the public/build folder.'],
            [is_dir($uploads) && is_writable($uploads), 'Photo folder is writable', "Create {$uploads} and let PHP write to it."],
            [is_writable(storage_path('framework')) && is_writable(storage_path('logs')), 'storage/ is writable', 'Let PHP write to storage/framework and storage/logs.'],
            [! in_array($mailer, ['log', 'array'], true) && (string) config("mail.mailers.{$mailer}.host", 'x') !== '', "Email is set up ({$mailer})",
                'Fill in the MAIL_ lines, or "Forgot your password?" sends nothing.'],
            [$owner !== null && ! str_ends_with((string) $owner->email, '.local'), 'Owner account uses your real email',
                'Set OWNER_EMAIL and OWNER_PASSWORD, then run: php artisan db:seed --force'],
            [$sample, 'The wedding sample exists', 'Run: php artisan db:seed --force'],
            [Billing::mayaQr() !== null || Billing::mode() === 'live', 'Customers have a way to pay', 'Put your Maya QR picture at public/images/maya-qr.jpg, or add PAYMONGO_SECRET_KEY (sk_live_...).'],
            [Billing::mode() !== 'test', 'PayMongo is not on a test key', 'Use your sk_live_ key, or empty PAYMONGO_SECRET_KEY to take payments by Maya only.'],
        ];

        if (! $dbReady) {
            return $checks;
        }
        foreach (Events::all() as $id => $spec) {
            $sale = Billing::sale($id);
            $checks[] = [true, "Price of {$spec['label']}: ₱".number_format(Billing::price($id)).($sale
                ? " ({$sale['name']}, usually ₱".number_format(Billing::regularPrice($id)).') until '.$sale['endsAt']->format('F j, Y') : ' (no promo running)'), '', true];
        }
        $checks[] = [true, 'PayMongo webhook for payment.paid: '.rtrim($url, '/').'/api/webhooks/paymongo', '', true];
        $checks[] = [true, 'Cron job (exact deletion times): * * * * * php '.base_path('artisan').' schedule:run', '', true];

        return $checks;
    }

    private static function databaseReady(): bool
    {
        try {
            $migrator = app('migrator');
            $files = array_keys($migrator->getMigrationFiles(database_path('migrations')));

            return DB::connection()->getPdo() !== null && array_diff($files, $migrator->getRepository()->getRan()) === [];
        } catch (\Throwable) {
            return false;
        }
    }
}
