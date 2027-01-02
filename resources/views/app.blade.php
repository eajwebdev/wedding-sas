<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
    <title>{{ $title }}</title>
    @if (in_array($page, ['home', 'landing'], true))
        <meta name="theme-color" content="{{ $background }}">
        <style>:root{--bg:{{ $background }}}</style>
        @unless ($index)
            <meta name="robots" content="noindex">
        @endunless
        <meta name="description" content="{{ $description }}">
        <link rel="canonical" href="{{ $url }}">
        <meta property="og:type" content="website">
        <meta property="og:site_name" content="EventDay PH">
        <meta property="og:title" content="{{ $title }}">
        <meta property="og:description" content="{{ $description }}">
        <meta property="og:url" content="{{ $url }}">
        <meta property="og:image" content="{{ $image }}">
        @isset($imageSize)
            <meta property="og:image:width" content="{{ $imageSize[0] }}">
            <meta property="og:image:height" content="{{ $imageSize[1] }}">
        @endisset
        <meta property="og:image:alt" content="{{ $title }}">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="{{ $title }}">
        <meta name="twitter:description" content="{{ $description }}">
        <meta name="twitter:image" content="{{ $image }}">
        @isset($schema)
            <script type="application/ld+json">{!! json_encode($schema, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) !!}</script>
        @endisset
        @if ($page === 'home')
            <script type="application/json" id="wedding-data">{!! json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) !!}</script>
        @endif
    @else
        <meta name="theme-color" content="#ffffff">
        <meta name="robots" content="noindex,nofollow">
    @endif
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    @if ($page === 'landing')
        {{-- Everything the first screen needs is in the page itself; the events' own fonts follow without holding it up. --}}
        <link rel="preload" href="/fonts/manrope.woff2" as="font" type="font/woff2" crossorigin>
        <style>{!! file_get_contents(resource_path('css/landing.css')) !!}</style>
        <link rel="stylesheet" href="{{ $data['fonts'] }}" media="print" onload="this.media='all'">
    @endif
    @isset($about)
        <style>{!! file_get_contents(resource_path('css/about.css')) !!}</style>
        <noscript><style>#app{display:none}</style></noscript>
    @endisset
    {{-- Meta Pixel: the home page, the samples and the sign-up pages only, never a customer's invitation. --}}
    @php($pixel = \App\Support\MetaPixel::id())
    @if ($pixel && (in_array($page, ['landing', 'create', 'login'], true) || ($page === 'home' && ($data['sample'] ?? false))))
        <script>
            !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', @json($pixel));
            fbq('track', 'PageView');
        </script>
    @endif
    @if ($page !== 'landing')
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @endif
</head>
<body>
    @if ($page === 'landing')
        @include('landing', $data)
    @else
        @empty($about)
            <noscript><p>Please turn on JavaScript to open this page.</p></noscript>
        @endempty
        <div id="app" data-page="{{ $page }}"></div>
        @isset($about)
            @include('about', $about)
        @endisset
    @endif
</body>
</html>
