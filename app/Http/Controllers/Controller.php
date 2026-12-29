<?php

namespace App\Http\Controllers;

use App\Models\Wedding;
use Illuminate\Http\Request;

abstract class Controller
{
    /**
     * The event the dashboard has open. The page sends its number (X-Event, or ?event= on a download link), and it is
     * only ever looked up among the signed-in account's own events: anyone else's number answers 404.
     * Without one it is the account's first event.
     */
    protected function ownEvent(Request $request): Wedding
    {
        $id = $request->header('X-Event') ?? $request->query('event');
        if ($id === null || $id === '') {
            return $request->user()->wedding ?? abort(404, 'This account has no invitation.');
        }
        $own = is_string($id) && ctype_digit($id) ? $request->user()->weddings()->whereKey((int) $id)->first() : null;

        return $own ?? abort(404, 'This event is not in your account any more. Reload the page.');
    }
}
