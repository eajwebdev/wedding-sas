<?php

namespace App\Models;

use App\Support\Events;
use App\Support\WeddingContent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Wedding extends Model
{
    // Addresses the site itself uses (pages, folders in /public), so no couple can take them.
    private const RESERVED = ['admin', 'api', 'app', 'assets', 'auth', 'build', 'calendar', 'create', 'dashboard', 'events', 'forgot-password', 'help',
        'hot', 'images', 'index', 'login', 'logout', 'owner', 'payment', 'pricing', 'privacy', 'register', 'reset-password', 'sample', 'samples', 'signup',
        'storage', 'support', 'terms', 'up', 'uploads', 'vendor', 'webhooks', 'www'];

    protected $fillable = ['user_id', 'slug', 'content', 'is_sample', 'published', 'suspended', 'plan', 'trial_ends_at', 'paid_at'];

    protected $casts = ['content' => 'array', 'is_sample' => 'boolean', 'published' => 'boolean', 'suspended' => 'boolean',
        'trial_ends_at' => 'datetime', 'paid_at' => 'datetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    /** Who this event is for, as typed in it. An account can hold several events, so its own name is only a fallback. */
    public function names(?array $content = null): string
    {
        $names = ($content ?? $this->fullContent())['names'];

        return trim(Events::names($names['first'], $names['second'])) ?: (string) $this->user?->name;
    }

    /** The saved content, completed with any field added to the site since. */
    public function fullContent(): array
    {
        return WeddingContent::complete($this->content ?? []);
    }

    public static function sample(): ?self
    {
        return self::where('is_sample', true)->first();
    }

    /** Guests see published invitations; the couple can always see their own. */
    public function visibleTo(?User $user): bool
    {
        return ($this->published && ! $this->suspended) || ($user && ($user->id === $this->user_id || $user->is_owner));
    }

    public static function slugAllowed(string $slug): bool
    {
        return preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/', $slug) === 1 && strlen($slug) >= 3 && strlen($slug) <= 80 && ! in_array($slug, self::RESERVED, true);
    }

    /** "Chela" + "Maria" → chela-and-maria, or chela-and-maria-2 when that is taken. One name gets the event: sofia-debut. */
    public static function freeSlug(string $first, string $second, string $event = Events::DEFAULT): string
    {
        $spec = Events::get($event);
        $part = fn (string $name, int $max) => trim(Str::limit(Str::slug($name), $max, ''), '-');
        if ($second === '') {
            $base = $part($first, 50);
            $base = $base === '' ? '' : trim("{$base}-{$spec['slugEnd']}", '-');
        } else {
            $base = trim($part($first, 35).'-and-'.$part($second, 35), '-');
        }
        if (! self::slugAllowed($base) || $base === 'and') {
            $base = $spec['slug'];
        }
        for ($n = 1, $slug = $base; self::where('slug', $slug)->exists(); $slug = $base.'-'.(++$n));

        return $slug;
    }
}
