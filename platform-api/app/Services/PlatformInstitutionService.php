<?php

namespace App\Services;

use App\Enums\MembershipRoleCode;
use App\Enums\MembershipStatus;
use App\Enums\OrganizationStatus;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class PlatformInstitutionService
{
    public function __construct(
        private readonly PlatformAuthorizationService $authorization,
        private readonly InstitutionAdminAccessService $adminAccess,
    ) {}

    /** @return Collection<int, Organization> */
    public function organizations(User $actor): Collection
    {
        $this->authorization->requireSuperAdmin($actor);

        return Organization::query()->orderBy('name')->get();
    }

    /** @param array<string, mixed> $data */
    public function createOrganization(User $actor, array $data): Organization
    {
        $this->authorization->requireSuperAdmin($actor);

        return Organization::query()->create([
            'name' => $data['name'],
            'slug' => $data['slug'],
            'status' => OrganizationStatus::Active,
            'settings' => $data['settings'] ?? [],
            'created_by' => $actor->getKey(),
        ]);
    }

    /** @return Collection<int, OrganizationMembership> */
    public function administrators(User $actor, Organization $organization): Collection
    {
        $this->authorization->requireSuperAdmin($actor);

        return $organization->memberships()
            ->where('status', MembershipStatus::Active->value)
            ->whereHas('roles', fn ($query) => $query
                ->where('role_code', MembershipRoleCode::InstitutionAdmin->value)
                ->whereNull('revoked_at'))
            ->with([
                'user',
                'roles' => fn ($query) => $query->whereNull('revoked_at'),
                'capabilityGrants' => fn ($query) => $query->whereNull('revoked_at')->with('capability'),
            ])
            ->orderBy('id')
            ->get();
    }

    /** @param list<string> $capabilityCodes */
    public function syncAdministrator(User $actor, Organization $organization, User $targetUser, array $capabilityCodes): OrganizationMembership
    {
        $this->authorization->requireSuperAdmin($actor);

        return DB::transaction(function () use ($actor, $organization, $targetUser, $capabilityCodes): OrganizationMembership {
            $lockedOrganization = Organization::query()->whereKey($organization->getKey())->lockForUpdate()->firstOrFail();

            if ($lockedOrganization->status !== OrganizationStatus::Active) {
                throw new ConflictHttpException('Administrators can only be assigned to an active institution.');
            }

            return $this->adminAccess->synchronizeWithinTransaction(
                $lockedOrganization,
                $targetUser,
                $capabilityCodes,
                $actor->getKey(),
            );
        });
    }

    public function revokeAdministrator(User $actor, Organization $organization, User $targetUser): void
    {
        $this->authorization->requireSuperAdmin($actor);

        DB::transaction(function () use ($actor, $organization, $targetUser): void {
            $membership = OrganizationMembership::query()
                ->where('organization_id', $organization->getKey())
                ->where('user_id', $targetUser->getKey())
                ->lockForUpdate()
                ->first();

            if (! $membership) {
                throw (new ModelNotFoundException)->setModel(OrganizationMembership::class);
            }

            $revokedAt = now();
            $membership->roles()
                ->where('role_code', MembershipRoleCode::InstitutionAdmin->value)
                ->whereNull('revoked_at')
                ->update(['revoked_at' => $revokedAt, 'revoked_by' => $actor->getKey(), 'updated_at' => $revokedAt]);

            $membership->capabilityGrants()
                ->whereNull('revoked_at')
                ->update(['revoked_at' => $revokedAt, 'revoked_by' => $actor->getKey(), 'updated_at' => $revokedAt]);
        });
    }
}
