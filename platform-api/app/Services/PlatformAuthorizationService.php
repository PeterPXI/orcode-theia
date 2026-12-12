<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;

class PlatformAuthorizationService
{
    public function requireSuperAdmin(User $user): void
    {
        if (! $user->platformSuperAdminAppointments()->whereNull('revoked_at')->exists()) {
            throw new AuthorizationException;
        }
    }
}
