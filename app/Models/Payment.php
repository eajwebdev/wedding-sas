<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $fillable = ['wedding_id', 'intent_id', 'amount', 'status', 'qr_image', 'test_url', 'expires_at', 'paid_at', 'receipt', 'reference', 'note'];

    protected $casts = ['amount' => 'integer', 'expires_at' => 'datetime', 'paid_at' => 'datetime'];

    public function wedding(): BelongsTo
    {
        return $this->belongsTo(Wedding::class);
    }
}
