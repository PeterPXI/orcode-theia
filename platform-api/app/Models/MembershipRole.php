<?php

namespace App\Models;

use App\Enums\MembershipRoleCode;
use Database\Factories\MembershipRoleFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['organization_membership_id', 'role_code', 'assigned_by', 'revoked_by', 'assigned_at', 'revoked_at'])]
class MembershipRole extends Model
{
    /** @use HasFactory<MembershipRoleFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'role_code' => MembershipRoleCode::class,
            'assigned_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public function membership(): BelongsTo
    {
        return $this->belongsTo(OrganizationMembership::class, 'organization_membership_id');
    }

    public function assignedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }

    public function revokedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }
}
