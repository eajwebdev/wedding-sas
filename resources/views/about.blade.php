{{-- Under each sample (App\Support\Seo::about): what this kind of invitation does, in plain HTML that search engines and people without JavaScript can read. --}}
<section id="about" class="about" style="{{ $style }}" aria-labelledby="about-title">
    <div class="about-in">
        <nav class="about-path" aria-label="Breadcrumb"><a href="/">EventDay PH</a><span aria-hidden="true">/</span><span aria-current="page">{{ $info['link'] }}</span></nav>
        <div class="about-top">
            <div>
                <h1 id="about-title">{{ $info['h1'] }}</h1>
                <p class="about-intro">{{ $info['intro'] }}</p>
                <p class="about-go"><a class="about-button" href="/create?event={{ $event }}">{{ $info['create'] }}</a> <span>Free to try, no card needed</span></p>
            </div>
            <div class="about-sample">
                <h2>In this sample</h2>
                <dl>@foreach ($facts as $name => $value)<div><dt>{{ $name }}</dt> <dd>{{ $value }}</dd></div> @endforeach</dl>
            </div>
        </div>
        <div class="about-parts">
            @foreach ($info['parts'] as [$title, $text])
                <div><h2>{{ $title }}</h2><p>{{ $text }}</p></div>
            @endforeach
        </div>
        <div class="about-faq">
            <h2>Questions</h2>
            <dl>
                @foreach ([...$info['faq'], ['Is it really free?', $free]] as [$question, $answer])
                    <div><dt>{{ $question }}</dt><dd>{{ $answer }}</dd></div>
                @endforeach
            </dl>
        </div>
        <nav class="about-more" aria-label="More invitations">
            <h2>More invitations</h2>
            <ul>
                @foreach ($related as $r)
                    <li><a href="/samples/{{ $r['id'] }}">{{ $r['link'] }}</a></li>
                @endforeach
                <li><a href="/#events">All samples</a></li>
            </ul>
        </nav>
    </div>
</section>
