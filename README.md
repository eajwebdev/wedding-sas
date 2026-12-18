# Wedding invitations

Couples create an account and get their own invitation at `yourdomain.com/chela-and-maria`. Laravel 12, React and MySQL.
All couples share one database; every invite and reply is stored with the `wedding_id` it belongs to.

| Address | What it is |
|---|---|
| `/` | The sample invitation, with the "Create your own invitation" pill |
| `/create`, `/login`, `/forgot-password` | Accounts |
| `/dashboard` | Where a couple edits everything and sees replies |
| `/<names>` | A couple's invitation |
| `/<names>?invite=CODE` | A guest's personal link |

## Run it on your computer

```
composer install
npm install
copy .env.example .env        (then fill in the database and OWNER_ lines)
php artisan key:generate
php artisan migrate
php artisan db:seed
npm run build
php artisan serve --port=8100
```

While changing the design, run `npm run dev` in a second terminal. Run the tests with `php artisan test`; they use a temporary database.

## The owner account

`php artisan db:seed` creates it from `OWNER_EMAIL` and `OWNER_PASSWORD` in `.env`. The owner's invitation is the sample on the home page,
and their dashboard has an extra "All couples" tab for switching an invitation off or on.
To change the owner password, edit `.env` and run `php artisan db:seed` again.
The sample also gets demo guests (23 replies, 14 personal links) for showing the dashboard; `php artisan db:seed --class=DemoGuestsSeeder` resets them with fresh dates.

## Payments and the trial

The regular one-time price is 3,499 pesos with a 5-day trial (`INVITATION_PRICE` and `TRIAL_DAYS` in `.env`).
To change them later, sign in as the owner and open "Price & payments". Numbers saved there are used instead of the ones in `.env`.
A price of 0 makes invitations free.
Couples pay to the owner's Maya QR (`public/images/maya-qr.jpg`; replace the picture to change it) and attach their receipt under "Payment".
The owner approves or declines it under "All couples", and only approval opens the invitation. Receipts are kept in `storage/app/private/receipts`, outside the public folder.
PayMongo is optional: with `PAYMONGO_SECRET_KEY` in `.env`, payments are also confirmed by themselves and unpaid invitations are deleted when their trial ends.

- Guests see all of an unpaid invitation and can reply, under a red "not paid" bar and a reminder that keeps coming back.
- Until it is paid, the couple sees only how many replies came in, not who; paying shows every reply and the guest list download.
- A sale (price, name, last day) is set under "Price & payments" and ends by itself at midnight, Philippine time, after its last day.
  It shows on the home page, the sign-up page, the dashboard and every "not paid" message, with the regular price crossed out.
  `php artisan db:seed --class=DecemberSaleSeeder --force` starts the December Sale: 1,999 instead of 3,499 until December 31, 2026.
- When the trial ends unpaid, the account, guests, replies and `public/uploads/<id>` are deleted for good. If PayMongo can't be reached to check for a payment, deletion waits.
- In PayMongo, add a webhook for `payment.paid` to `https://yourdomain.com/api/webhooks/paymongo`.
- Deletion runs as people visit the site. For exact timing add a cron job: `* * * * * php /path/to/artisan schedule:run`
- With a test key, never scan the QR code with a real app. PayMongo warns that it moves real money.

## Sign in with Google

In Google Cloud Console create an OAuth client (Web application) with the redirect address `https://yourdomain.com/auth/google/callback`
(for your computer: `http://127.0.0.1:8100/auth/google/callback`), then fill in the `GOOGLE_` lines in `.env`.
Until then the sign-up page asks for an email and password instead.

## Where things are

| File | What it does |
|---|---|
| `resources/content/starter.json` | Starting text for new couples, and the list of everything they can edit |
| `resources/content/sample.json` | The built-in sample (used until `db:seed` has run) |
| `app/Support/WeddingContent.php` | Checks and cleans everything a couple saves |
| `app/Support/Uploads.php` | Photos, logos and music, kept in `public/uploads/<wedding id>` |
| `resources/js/dash/fields.ts` | Labels for the text boxes in the dashboard |
| `resources/js/lib/theme.ts` | Palettes, fonts, the complete looks, and the shades worked out from each couple's colors |
| `resources/content/styles.json` | The design choices in the dashboard (logo frame, photo look, falling effect and so on) |
| `public/images/starter` | The AI-made cartoon couple shown until a couple adds photos, and the gold logo frame |

To add a new piece of editable text: add it to `starter.json`, add its label in `fields.ts`, and use it in `resources/js/Home.tsx`.
Invitations that already exist pick up the starter text for it.

## Chat with couples

Couples write to you under **Chat** (on a phone, in the bottom menu). You answer under **Messages**, which shows each couple's unread count. The chat is text only. Open screens ask for new messages every 3 seconds, and the menu badges and browser tab title every 5 seconds (the same check tells a couple's dashboard when you mark them as paid or switch them off, so their screen updates by itself), so it works on ordinary hosting with nothing extra to run. A couple only ever sees their own conversation, and it is deleted with their invitation.

## Going live

The server needs PHP 8.2 or newer.
1. Copy `.env.production.example` to `.env` on the server and fill it in. `APP_URL` must be the real `https://` address, because link previews and password emails use it.
2. Fill in the `MAIL_` lines. Until then, "Forgot your password?" cannot send emails.
3. Check that `public/images/maya-qr.jpg` is your own QR. To use PayMongo as well, fill in `PAYMONGO_SECRET_KEY` with your `sk_live_` key, and in PayMongo add a `payment.paid` webhook to `https://yourdomain.com/api/webhooks/paymongo`.
4. Point the domain at the `public` folder. If your host only lets you point it at the project root, keep the root `.htaccess` in place and enable Apache `mod_rewrite`. It serves `/build` from `public/build` and keeps `/public` out of the URL.
5. On your computer run `npm run build`, then upload the project including `public/build` (it is not in git), but never `.env`, `node_modules` or `public/uploads`.
6. On the server run:
   ```
   composer install --no-dev --optimize-autoloader
   php artisan migrate --force
   php artisan db:seed --force
   php artisan db:seed --class=DecemberSaleSeeder --force
   php artisan optimize
   php artisan weddings:check
   ```
   `db:seed` creates your owner account and the home-page sample with its demo guests. `weddings:check` lists anything still missing; fix each ✗ until it says "Ready for real couples."
7. Add the cron job `* * * * * php /path/to/artisan schedule:run` so unpaid invitations are deleted on time.
8. After every later upload run `php artisan migrate --force` and `php artisan optimize` again.
9. Back up the database, `public/uploads` and `storage/app/private/receipts` together. Never replace `public/uploads` when uploading a new version.
