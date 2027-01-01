{{-- The home page (InvitationController::home). Everything works without JavaScript; resources/js/landing.js only makes it smoother. --}}
@php
    $icons = [
        'arrow' => '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
        'down' => '<path d="m6 9 6 6 6-6"/>',
        'map' => '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
        'calendar' => '<path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="M16 19h6"/><path d="M19 16v6"/>',
        'program' => '<path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/>',
        'photos' => '<path d="M18 22H4a2 2 0 0 1-2-2V6"/><path d="m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18"/><circle cx="12" cy="8" r="2"/><rect width="16" height="16" x="6" y="2" rx="2"/>',
        'shirt' => '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
        'reply' => '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M14.8 7.5a1.84 1.84 0 0 0-2.6 0l-.2.3-.3-.3a1.84 1.84 0 1 0-2.4 2.8L12 13l2.7-2.7c.9-.9.8-2.1.1-2.8"/>',
        'list' => '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
        'people' => '<path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"/>',
        'sliders' => '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
        'palette' => '<g fill="currentColor"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/></g><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
        'gift' => '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
        'link' => '<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><path d="M8 12h8"/>',
    ];
    $icon = fn (string $name, int $size = 22, float $stroke = 1.5) => new \Illuminate\Support\HtmlString(
        "<svg width=\"{$size}\" height=\"{$size}\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"{$stroke}\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">{$icons[$name]}</svg>"
    );
    // The EventDay PH symbol, the same drawing as public/favicon.svg and components/Brand.tsx
    $brand = fn (int $size) => new \Illuminate\Support\HtmlString(
        "<span class=\"brand\"><svg width=\"{$size}\" height=\"{$size}\" viewBox=\"0 0 766 766\" aria-hidden=\"true\"><path fill=\"#ff5a45\" d=\"M188 200V57a57 57 0 0 1 114 0v143zM462 200V57a57 57 0 0 1 114 0v143z\"/><rect x=\"21.5\" y=\"128\" width=\"723\" height=\"638\" rx=\"138\" fill=\"#ff5a45\"/><path fill=\"none\" stroke=\"#faf6ee\" stroke-width=\"80\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M125 371 383 593 641 371\"/><path fill=\"#faf6ee\" d=\"M383 421 313 351C272 308 290 249 340 249c20 0 36 12 43 28 7-16 23-28 43-28 50 0 68 59 27 102z\"/></svg><span>EventDay <b>PH</b></span></span>"
    );
    $guests = [
        ['map', 'The map and directions', 'One tap opens the way to your venue.'],
        ['calendar', 'Your date in their calendar', 'With a live countdown until the day.'],
        ['program', 'The program', 'What happens, and at what time.'],
        ['photos', 'Your photos and music', 'Thirteen moving galleries, from film strips to a Ferris wheel.'],
        ['shirt', 'What to wear, what to bring', 'Dress code, colors, gift ideas and questions answered.'],
        ['reply', 'A reply button', 'Coming or not, how many, and a message for you.'],
    ];
    $host = [
        ['list', 'A headcount that adds itself up', 'See who is coming and download the list for your caterer.'],
        ['people', 'Personal links', 'Set how many seats each guest or family gets.'],
        ['sliders', 'A question of your own', 'Ask about allergies, shirt sizes or song requests.'],
        ['palette', 'Designs you can change', 'Colors, fonts and layout, with a preview while you edit.'],
    ];
    $paid = collect($events)->contains(fn ($e) => (bool) $e['offer']);
    // The same offer on every event is said once, not on every card.
    $sales = collect($events)->map(fn ($e) => $e['sale'] ?? '')->unique();
    $sameSale = $sales->count() === 1 ? $sales->first() : '';
@endphp
<div class="landing" style="{{ $picked['style'] }}">
    <header class="l-head">
        <div class="l-top">
            <a class="l-brand" href="/" aria-label="EventDay PH, home">{{ $brand(28) }}</a>
            <nav aria-label="Main"><a href="#events">Samples</a><a href="/login">Sign in</a><a class="l-button" data-create href="/create?event={{ $picked['id'] }}">Create yours free</a></nav>
        </div>
    </header>
    <div class="l-hero">
        <main class="l-hero-grid">
            <div class="l-hero-text">
                <h1>One link invites everyone to your <span id="l-noun">{{ $picked['noun'] }}</span></h1>
                <p>Make an invitation website with the map, the program and a reply button. Send it by chat and watch the replies come in.</p>
                <div class="l-pick">
                    <nav class="l-chips" id="l-chips" aria-label="Choose an event to preview">
                        @foreach ($events as $e)
                            <a href="/?event={{ $e['id'] }}" data-event="{{ $e['id'] }}" data-noun="{{ $e['noun'] }}" data-label="{{ $e['label'] }}" data-sale="{{ $e['sale'] }}" data-bg="{{ $e['theme']['background'] }}" data-style="{{ $e['style'] }}" @if ($e['id'] === $picked['id']) aria-current="true" @endif>{{ $e['label'] }}</a>
                        @endforeach
                    </nav>
                    {{-- Phones only: opens the sliding row into a grid (landing.js shows it) --}}
                    <button class="l-more" type="button" aria-expanded="false" aria-controls="l-chips" aria-label="Show all {{ count($events) }} events" hidden><span>All {{ count($events) }}</span>{{ $icon('down', 15, 2.2) }}</button>
                </div>
                <div class="l-actions">
                    <a class="l-button" data-create href="/create?event={{ $picked['id'] }}">Create yours free {{ $icon('arrow', 17, 2) }}</a>
                    <a class="l-button quiet" data-sample href="/samples/{{ $picked['id'] }}">See this sample</a>
                </div>
                <p class="l-small"><span id="l-sale">{{ $picked['sale'] }}</span> No card needed.</p>
            </div>
            <div class="l-phones">
                @foreach ($events as $e)
                    {{-- The event's own first screen, small: same photo, colors, fonts and layout as its sample. Hidden ones load nothing. --}}
                    <a class="l-phone {{ $e['hero'] }}" id="l-phone-{{ $e['id'] }}" href="/samples/{{ $e['id'] }}" style="{{ $e['style'] }}" aria-label="Open the {{ $e['noun'] }} sample" @if ($e['id'] !== $picked['id']) hidden @endif>
                        <img src="{{ $e['photo']['src'] }}" @if ($e['srcset']) srcset="{{ $e['srcset'] }}" sizes="(max-width:639px) 160px, 310px" @endif alt="" style="object-position:{{ $e['photo']['x'] * 100 }}% {{ $e['photo']['y'] * 100 }}%" @if ($e['id'] === $picked['id']) fetchpriority="high" @else loading="lazy" @endif>
                        <span class="l-phone-words">
                            <small>{{ $e['heroLabel'] }}</small>
                            <strong @class(['long' => mb_strlen($e['names']['first'].$e['names']['second']) > 11])>{{ $e['names']['first'] }}@if ($e['names']['second'])<em>&amp;</em>{{ $e['names']['second'] }}@endif</strong>
                            <span>{{ $e['date'] }}</span>
                            <span>{{ $e['place'] }}</span>
                        </span>
                    </a>
                @endforeach
            </div>
        </main>
    </div>

    <section class="l-section" id="events">
        <h2>Every celebration gets its own design</h2>
        <p class="l-lead">Open any sample to see it the way a guest would.</p>
        @if ($sameSale)<p class="l-promo">{{ rtrim($sameSale, '.') }}</p>@endif
        <ul class="l-events">
            @foreach ($events as $e)
                <li style="{{ $e['style'] }}">
                    <a class="l-event-photo" href="/samples/{{ $e['id'] }}" tabindex="-1" aria-hidden="true"><img src="{{ $e['photo']['src'] }}" @if ($e['srcset']) srcset="{{ $e['srcset'] }}" sizes="(min-width:960px) 380px, (min-width:640px) 50vw, 240px" @endif alt="" loading="lazy" decoding="async" style="--x:{{ $e['photo']['x'] * 100 }}%"></a>
                    <div class="l-event-body">
                        <h3>{{ $e['label'] }}</h3>
                        @if (! $sameSale && $e['sale'])<p class="l-promo">{{ rtrim($e['sale'], '.') }}</p>@endif
                        <p>{{ $e['pitch'] }}</p>
                        <ul>@foreach ($e['features'] as $feature)<li>{{ $feature }}</li>@endforeach</ul>
                        <div class="l-event-links">
                            <a class="l-button" href="/create?event={{ $e['id'] }}" aria-label="Create a {{ $e['label'] }} invitation">Create</a>
                            <a href="/samples/{{ $e['id'] }}" aria-label="See the {{ $e['label'] }} sample"><span>See </span>sample</a>
                        </div>
                    </div>
                </li>
            @endforeach
        </ul>
    </section>

    <section class="l-section l-both">
        <div>
            <h2>What your guests open</h2>
            <ul class="l-list">@foreach ($guests as [$name, $title, $text])<li>{{ $icon($name) }}<div><h3>{{ $title }}</h3><p>{{ $text }}</p></div></li>@endforeach</ul>
        </div>
        <div class="l-host">
            <h2>What you see</h2>
            <ul class="l-list">@foreach ($host as [$name, $title, $text])<li>{{ $icon($name) }}<div><h3>{{ $title }}</h3><p>{{ $text }}</p></div></li>@endforeach</ul>
        </div>
    </section>

    <section class="l-section">
        <h2>Ready before the cake is ordered</h2>
        <ol class="l-steps">
            <li>{{ $icon('gift', 24) }}<div><h3>Pick your event</h3><p>Type a name and it goes online with words that already fit.</p></div></li>
            <li>{{ $icon('photos', 24) }}<div><h3>Make it yours</h3><p>Add your photos, date and venue. Turn off any part you do not need.</p></div></li>
            <li>{{ $icon('link', 24) }}<div><h3>Send the link</h3><p>Share it on Messenger, Viber or text. Edits show up without sending it again.</p></div></li>
        </ol>
    </section>

    <section class="l-section l-faq">
        <h2>Questions</h2>
        <div>
            <details>
                <summary>Is it really free? {{ $icon('down', 18, 2) }}</summary>
                <p>{{ $days ? "It is free to try for {$days} ".($days === 1 ? 'day' : 'days') : 'It is free to try' }}, with every feature on.@if ($paid) Until it is paid, guests see a "not paid" message on your invitation. A one-time payment removes it, and you will see the price inside before you decide.@endif @if ($days && $paid) If it is not paid in time, the invitation and everything in it are deleted.@endif</p>
            </details>
            <details><summary>My event is not on the list {{ $icon('down', 18, 2) }}</summary><p>Choose "Reunion &amp; other events" and type any name you like. Every heading and section can be renamed.</p></details>
            <details><summary>I picked the wrong event {{ $icon('down', 18, 2) }}</summary><p>Change it in Settings. Your names, date, venue and photos stay.</p></details>
            <details><summary>Do guests need an app or an account? {{ $icon('down', 18, 2) }}</summary><p>No. The link opens in any phone's browser and they reply right there.</p></details>
            <details><summary>Can I use my own photos and music? {{ $icon('down', 18, 2) }}</summary><p>Yes. The pictures in the samples were made with AI and are only there until you add yours.</p></details>
        </div>
    </section>

    <footer class="l-foot">
        {{ $brand(40) }}
        <h2>Who are we celebrating?</h2>
        <a class="l-button" data-create href="/create?event={{ $picked['id'] }}">Create yours free {{ $icon('arrow', 17, 2) }}</a>
        <p>Already have an invitation? <a href="/login">Sign in</a></p>
    </footer>

    {{-- Phones: "Create" stays under the thumb once the first buttons have scrolled away. --}}
    <aside class="l-bar" id="l-bar" aria-label="Create your invitation">
        <p><strong id="l-bar-label">{{ $picked['label'] }}</strong><span>Free to try, no card needed</span></p>
        <a class="l-button" data-create href="/create?event={{ $picked['id'] }}">Create yours</a>
    </aside>
</div>
<script>{!! file_get_contents(resource_path('js/landing.js')) !!}</script>
