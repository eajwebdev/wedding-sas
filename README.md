# EventDay PH

People choose an event (wedding, debut, birthday, kiddie party, christening, anniversary, graduation, baby shower, or any other), create an account and get their own
invitation at an address like `yourdomain.com/chela-and-maria` or `yourdomain.com/sofia-debut`. Laravel 12, React and MySQL.
In the code and database an invitation of any kind is still called a `wedding`, and a customer a "couple". One account can hold several events (a wedding, then a debut): the name at the top of the dashboard switches between them and adds more. Each event has its own link, guests, chat, trial and payment.
All customers share one database; every invite and reply is stored with the `wedding_id` it belongs to.

| Address | What it is |
|---|---|
| `/` | The home page: every event, each in its own design |
| `/samples/<event>` | A sample invitation, such as `/samples/debut` |
| `/create?event=debut`, `/login`, `/forgot-password` | Accounts |
| `/dashboard` | Where a customer edits everything and sees replies |
| `/<names>` | A customer's invitation |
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

`php artisan db:seed` creates it from `OWNER_EMAIL` and `OWNER_PASSWORD` in `.env`. The owner's invitation is the wedding sample (`/samples/wedding`),
and their dashboard has an extra "All customers" tab for switching an invitation off or on.
To change the owner password, edit `.env` and run `php artisan db:seed` again.
The sample also gets demo guests (23 replies, 14 personal links) for showing the dashboard; `php artisan db:seed --class=DemoGuestsSeeder` resets them with fresh dates.

## Payments and the trial

Every kind of event has its own one-time price and its own promo. All of them start at 2,499 pesos, on promo for 799 until January 31, 2027 (`config/wedding.php`), with a 5-day trial (`TRIAL_DAYS` in `.env`).
To change them, sign in as the owner and open "Price & payments": set the regular price, promo price, last day and promo name of each event, or fill in all events at once. What is saved there is used from then on.
A price of 0 makes that kind of event free. Once an event is paid, it can't be changed to a kind that costs more.
Couples pay to the owner's Maya QR (`public/images/maya-qr.jpg`; replace the picture to change it) and attach their receipt under "Payment".
The owner approves or declines it under "All customers", and only approval opens the invitation. Receipts are kept in `storage/app/private/receipts`, outside the public folder.
PayMongo is optional: with `PAYMONGO_SECRET_KEY` in `.env`, payments are also confirmed by themselves and unpaid invitations are deleted when their trial ends.

- Guests see all of an unpaid invitation and can reply, under a red "not paid" bar and a reminder that keeps coming back.
- Until it is paid, the couple sees only how many replies came in, not who; paying shows every reply and the guest list download.
- A promo ends by itself at midnight, Philippine time, after its last day.
  The home page, the samples and the sign-up page say that it is on; the dashboard and every "not paid" message show its price, with the regular price crossed out.
- When the trial ends unpaid, that event with its guests, replies and `public/uploads/<id>` is deleted for good. The account's other events are not touched; the account goes only with its last event. An account can have 5 unpaid events at a time (`config/wedding.php`). If PayMongo can't be reached to check for a payment, deletion waits.
- In PayMongo, add a webhook for `payment.paid` to `https://yourdomain.com/api/webhooks/paymongo`.
- Deletion runs as people visit the site. For exact timing add a cron job: `* * * * * php /path/to/artisan schedule:run`
- With a test key, never scan the QR code with a real app. PayMongo warns that it moves real money.

## Sign in with Google

In Google Cloud Console create an OAuth client (Web application) with the redirect address `https://yourdomain.com/auth/google/callback`
(for your computer: `http://127.0.0.1:8100/auth/google/callback`), then fill in the `GOOGLE_` lines in `.env`.
Until then the sign-up page asks for an email and password instead.

## Kinds of events

| File | What it does |
|---|---|
| `resources/content/events.json` | Each event's label, name boxes, wording, colors, fonts and layout |
| `resources/content/events/<event>.json` | `starter`: what a new customer begins with. `sample`: the made-up host shown at `/samples/<event>` |
| `resources/content/pages.json` | What is written under each sample for people who find it by searching: the title, the text, the questions and the links to other samples. `app/Support/Seo.php` has the home page's title and description |
| `resources/content/events/_shared.json` | Starting words shared by everything except weddings |
| `public/images/events/<event>` | The AI-made sample pictures, shown until people add their own |

An invitation's text is `starter.json`, then `_shared.json`, then the event's `starter`, then what the customer typed.
To add an event, add it to `events.json` and `pages.json`, make its `<event>.json` and pictures, and give its design a name in `theme.ts` (`DESIGN_NAMES`). For its own scroll design, add a file to `resources/js/scenes/`, list it in `scenes/index.ts` and `styles.json`, and set it as the event's `scene`. `EventsTest` checks that nothing is missing.
Customers can change their event under Settings: everything they have not edited switches to the new one.

## Where things are

| File | What it does |
|---|---|
| `resources/content/starter.json` | Starting text (weddings use it as it is), and the list of everything they can edit |
| `resources/content/sample.json` | The built-in wedding sample (used until `db:seed` has run) |
| `app/Support/WeddingContent.php` | Checks and cleans everything a couple saves |
| `app/Support/Uploads.php` | Photos, logos and music, kept in `public/uploads/<wedding id>` |
| `resources/js/dash/fields.ts` | Labels for the text boxes in the dashboard |
| `resources/js/lib/theme.ts` | Palettes, fonts, the complete looks, and the shades worked out from each couple's colors |
| `resources/content/styles.json` | The design choices in the dashboard (scroll design, logo frame, photo look, falling effect and so on) |
| `resources/js/scenes/` | What each event scrolls through, one file per scene (`style.scene`): candles, record, balloon ride, stained glass, album, campus, clouds, street party. `kit.tsx` has the shared parts. Weddings use the moving photos in `CinematicCanvas.tsx` |
| `resources/js/three/shows.ts` | The 3D shows (`style.three`), one per event except weddings: chandelier, mirror ball, toy plane, doves, rings, caps, teddy bear, lanterns. `Show3D.tsx` draws them and slows down on weak phones |
| `resources/js/components/GalleryShow.tsx` | The animated photo galleries (`style.gallery`): fan, film strips, Ferris wheel, slideshow, book and so on. Each event starts with its own. To add one: draw it here and in `css/galleries.css`, list it in `styles.json`, and give it a small drawing (`.gp-<name>`) in `css/dash.css` |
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
   php artisan optimize
   php artisan weddings:check
   ```
   `db:seed` creates your owner account and the wedding sample with its demo guests. `weddings:check` lists anything still missing; fix each ✗ until it says "Ready for real couples."
7. Add the cron job `* * * * * php /path/to/artisan schedule:run` so unpaid invitations are deleted on time.
8. After every later upload run `php artisan migrate --force` and `php artisan optimize` again.
9. So people can find the site: delete any old `public/robots.txt` on the server (the site now makes `/robots.txt` and `/sitemap.xml` itself), add your domain in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and submit `https://yourdomain.com/sitemap.xml` in both. Paste your address in the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) to refresh its link preview. Only the home page and the samples can be found by searching; customers' invitations are marked `noindex`.
10. Back up the database, `public/uploads` and `storage/app/private/receipts` together. Never replace `public/uploads` when uploading a new version.
