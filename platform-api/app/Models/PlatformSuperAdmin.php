<?php

namespace App\Models;

use Database\Factories\PlatformSuperAdminFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['user_id', 'appointed_by', 'revoked_by', 'appointed_at', 'revoked_at'])]
class PlatformSuperAdmin extends Model
{
    /** @use HasFactory<PlatformSuperAdminFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'appointed_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function appointedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'appointed_by');
    }

    public function revokedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }
}
