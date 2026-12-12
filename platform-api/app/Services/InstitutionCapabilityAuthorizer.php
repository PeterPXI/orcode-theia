<?php

namespace App\Services;

use App\Enums\MembershipRoleCode;
use App\Enums\MembershipStatus;
use App\Enums\OrganizationStatus;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;

class InstitutionCapabilityAuthorizer
{
    public function require(User $user, Organization $organization, string $capabilityCode): OrganizationMembership
    {
        if ($organization->status !== OrganizationStatus::Active) {
            throw new AuthorizationException;
        }

        $membership = OrganizationMembership::query()
            ->where('organization_id', $organization->getKey())
            ->where('user_id', $user->getKey())
            ->where('status', MembershipStatus::Active->value)
            ->whereHas('roles', fn ($query) => $query
                ->where('role_code', MembershipRoleCode::InstitutionAdmin->value)
                ->whereNull('revoked_at'))
            ->whereHas('capabilityGrants', fn ($query) => $query
                ->whereNull('revoked_at')
                ->whereHas('capability', fn ($capabilityQuery) => $capabilityQuery
                    ->where('code', $capabilityCode)
                    ->where('scope', 'institution')))
            ->first();

        if (! $membership) {
            throw new AuthorizationException;
        }

        return $membership;
    }
}
