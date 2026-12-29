<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use Notifiable;

    // is_owner and google_id are left out on purpose: a form must never set them.
    protected $fillable = ['name', 'email', 'password', 'phone', 'address'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'is_owner' => 'boolean'];
    }

    /** Every event of this account: a wedding, then a debut, and so on. Each has its own link, guests and payment. */
    public function weddings(): HasMany
    {
        return $this->hasMany(Wedding::class)->orderBy('id')->chaperone('user');
    }

    /** Their first event: the one used when a request does not say which. */
    public function wedding(): HasOne
    {
        return $this->hasOne(Wedding::class)->orderBy('id');
    }
}
