<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Message extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['wedding_id', 'from_owner', 'body', 'read_at', 'client_id'];

    protected $casts = ['from_owner' => 'boolean', 'read_at' => 'datetime'];

    public function wedding(): BelongsTo
    {
        return $this->belongsTo(Wedding::class);
    }

    /** What the chat screen needs; `mine` is from the point of view of whoever is asking. */
    public function toChat(bool $asOwner): array
    {
        return [
            'id' => $this->id,
            'clientId' => $this->client_id,
            'body' => $this->body,
            'mine' => $this->from_owner === $asOwner,
            'at' => $this->created_at->toIso8601String(),
            'read' => $this->read_at !== null,
        ];
    }
}
