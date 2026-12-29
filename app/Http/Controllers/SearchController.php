<?php

namespace App\Http\Controllers;

use App\Support\Events;
use Illuminate\Http\Response;

/** What search engines read first. Both need the site's full address, so they are made here and not kept as files in public/. */
class SearchController extends Controller
{
    /**
     * Invitations are never named here: this file is public. They carry a "noindex" tag, which robots can only see if they
     * may open the page, and Facebook and Messenger must open it too to show its link preview.
     */
    public function robots(): Response
    {
        $lines = ['User-agent: *', 'Disallow: /api/', 'Disallow: /auth/', '', 'Sitemap: '.url('/sitemap.xml')];

        return response(implode("\n", $lines)."\n", 200, ['Content-Type' => 'text/plain; charset=utf-8']);
    }

    /** The home page and the samples: the only pages meant to be found by searching. */
    public function sitemap(): Response
    {
        $pages = [url('/'), ...array_map(fn (string $id): string => url("/samples/{$id}"), Events::ids())];
        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n";
        foreach ($pages as $page) {
            $xml .= '  <url><loc>'.e($page)."</loc></url>\n";
        }

        return response($xml."</urlset>\n", 200, ['Content-Type' => 'application/xml; charset=utf-8']);
    }
}
