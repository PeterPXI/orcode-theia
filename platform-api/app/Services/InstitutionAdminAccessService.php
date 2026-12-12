<?php

namespace App\Services;

use App\Enums\MembershipRoleCode;
use App\Enums\MembershipStatus;
use App\Enums\OrganizationStatus;
use App\Models\Capability;
use App\Models\MembershipRole;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class InstitutionAdminAccessService
{
    /** @param list<string> $capabilityCodes
     * @return Collection<int, Capability>
     */
    public function capabilitiesFor(array $capabilityCodes): Collection
    {
        $capabilities = Capability::query()
            ->whereIn('code', $capabilityCodes)
            ->where('scope', 'institution')
            ->get()
            ->keyBy('code');

        if ($capabilities->count() !== count(array_unique($capabilityCodes))) {
            throw ValidationException::withMessages(['capabilities' => 'Every assigned capability must be a valid institution-scoped capability.']);
        }

        return $capabilities;
    }

    /**
     * Synchronize an approved admin role/grant set inside the caller's database transaction.
     * The caller must lock and validate the organization before invoking this method.
     *
     * @param  list<string>  $capabilityCodes
     */
    public function synchronizeWithinTransaction(Organization $organization, User $targetUser, array $capabilityCodes, ?int $actorId): OrganizationMembership
    {
        if ($organization->status !== OrganizationStatus::Active) {
            throw new ConflictHttpException('Administrators can only be assigned to an active institution.');
        }

        $capabilities = $this->capabilitiesFor($capabilityCodes);
        $membership = OrganizationMembership::query()
            ->where('organization_id', $organization->getKey())
            ->where('user_id', $targetUser->getKey())
            ->lockForUpdate()
            ->first();

        if (! $membership) {
            $membership = OrganizationMembership::query()->create([
                'organization_id' => $organization->getKey(),
                'user_id' => $targetUser->getKey(),
                'status' => MembershipStatus::Active,
                'added_by' => $actorId,
                'joined_at' => now(),
            ]);
        } elseif ($membership->status === MembershipStatus::Suspended) {
            throw new ConflictHttpException('A suspended membership cannot be reactivated through administrator assignment.');
        } elseif ($membership->status !== MembershipStatus::Active) {
            $membership->forceFill([
                'status' => MembershipStatus::Active,
                'added_by' => $actorId,
                'joined_at' => now(),
            ])->save();
        }

        $activeRole = $membership->roles()
            ->where('role_code', MembershipRoleCode::InstitutionAdmin->value)
            ->whereNull('revoked_at')
            ->lockForUpdate()
            ->first();

        if (! $activeRole) {
            MembershipRole::query()->create([
                'organization_membership_id' => $membership->getKey(),
                'role_code' => MembershipRoleCode::InstitutionAdmin,
                'assigned_by' => $actorId,
                'assigned_at' => now(),
            ]);
        }

        $desiredIds = $capabilities->pluck('id')->all();
        $activeGrants = $membership->capabilityGrants()->whereNull('revoked_at')->lockForUpdate()->get();
        $retainedIds = [];

        foreach ($activeGrants as $grant) {
            if (in_array($grant->capability_id, $desiredIds, true) && ! in_array($grant->capability_id, $retainedIds, true)) {
                $retainedIds[] = $grant->capability_id;

                continue;
            }

            $grant->forceFill(['revoked_at' => now(), 'revoked_by' => $actorId])->save();
        }

        foreach ($capabilities as $capability) {
            if (! in_array($capability->getKey(), $retainedIds, true)) {
                $membership->capabilityGrants()->create([
                    'capability_id' => $capability->getKey(),
                    'granted_by' => $actorId,
                    'granted_at' => now(),
                ]);
            }
        }

        return $membership->load([
            'user',
            'roles' => fn ($query) => $query->whereNull('revoked_at'),
            'capabilityGrants' => fn ($query) => $query->whereNull('revoked_at')->with('capability'),
        ]);
    }
}
