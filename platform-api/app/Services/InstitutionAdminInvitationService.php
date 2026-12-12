<?php

namespace App\Services;

use App\Enums\OrganizationStatus;
use App\Models\InstitutionAdminInvitation;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\GoneHttpException;

class InstitutionAdminInvitationService
{
    public function __construct(
        private readonly PlatformAuthorizationService $authorization,
        private readonly InstitutionAdminAccessService $adminAccess,
    ) {}

    /** @param list<string> $capabilityCodes
     * @return array{invitation: InstitutionAdminInvitation, token: string}
     */
    public function invite(User $actor, Organization $organization, string $email, array $capabilityCodes): array
    {
        $this->authorization->requireSuperAdmin($actor);
        $email = mb_strtolower(trim($email));

        return DB::transaction(function () use ($actor, $organization, $email, $capabilityCodes): array {
            $lockedOrganization = Organization::query()->whereKey($organization->getKey())->lockForUpdate()->firstOrFail();

            if ($lockedOrganization->status !== OrganizationStatus::Active) {
                throw new ConflictHttpException('Administrators can only be invited to an active institution.');
            }

            if (User::query()->whereRaw('LOWER(email) = ?', [$email])->exists()) {
                throw new ConflictHttpException('This email already has an ORCODE account. Assign the existing user instead.');
            }

            $hasPendingInvite = InstitutionAdminInvitation::query()
                ->where('organization_id', $lockedOrganization->getKey())
                ->whereRaw('LOWER(email) = ?', [$email])
                ->whereNull('accepted_at')
                ->whereNull('revoked_at')
                ->where('expires_at', '>', now())
                ->exists();

            if ($hasPendingInvite) {
                throw new ConflictHttpException('An active invitation already exists for this email and institution.');
            }

            $capabilities = $this->adminAccess->capabilitiesFor($capabilityCodes);
            $token = Str::random(64);
            $invitation = InstitutionAdminInvitation::query()->create([
                'organization_id' => $lockedOrganization->getKey(),
                'email' => $email,
                'token_hash' => hash('sha256', $token),
                'capabilities' => array_values($capabilities->pluck('code')->all()),
                'invited_by' => $actor->getKey(),
                'expires_at' => now()->addDays(7),
            ]);

            return ['invitation' => $invitation->load('organization'), 'token' => $token];
        });
    }

    /** @return Collection<int, InstitutionAdminInvitation> */
    public function invitations(User $actor, Organization $organization): Collection
    {
        $this->authorization->requireSuperAdmin($actor);

        return InstitutionAdminInvitation::query()
            ->where('organization_id', $organization->getKey())
            ->with('acceptedUser:id,name,email')
            ->orderByDesc('id')
            ->get();
    }

    /** @return array{invitation: InstitutionAdminInvitation, token: string} */
    public function resend(User $actor, Organization $organization, InstitutionAdminInvitation $invitation): array
    {
        $this->authorization->requireSuperAdmin($actor);

        if ($invitation->organization_id !== $organization->getKey()) {
            abort(404);
        }

        return DB::transaction(function () use ($organization, $invitation): array {
            $lockedOrganization = Organization::query()->whereKey($organization->getKey())->lockForUpdate()->firstOrFail();
            $lockedInvitation = InstitutionAdminInvitation::query()
                ->whereKey($invitation->getKey())
                ->where('organization_id', $lockedOrganization->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedInvitation->accepted_at || $lockedInvitation->revoked_at) {
                throw new ConflictHttpException('Only an unaccepted, unrevoked invitation can be resent.');
            }

            if ($lockedOrganization->status !== OrganizationStatus::Active) {
                throw new ConflictHttpException('Administrators can only be invited to an active institution.');
            }

            $token = Str::random(64);
            $lockedInvitation->forceFill([
                'token_hash' => hash('sha256', $token),
                'expires_at' => now()->addDays(7),
            ])->save();

            return ['invitation' => $lockedInvitation->load('organization'), 'token' => $token];
        });
    }

    public function revoke(User $actor, Organization $organization, InstitutionAdminInvitation $invitation): void
    {
        $this->authorization->requireSuperAdmin($actor);

        if ($invitation->organization_id !== $organization->getKey()) {
            abort(404);
        }

        DB::transaction(function () use ($actor, $invitation): void {
            $lockedInvitation = InstitutionAdminInvitation::query()->whereKey($invitation->getKey())->lockForUpdate()->firstOrFail();

            if ($lockedInvitation->accepted_at) {
                throw new ConflictHttpException('An accepted invitation cannot be revoked. Revoke the administrator role instead.');
            }

            if (! $lockedInvitation->revoked_at) {
                $lockedInvitation->forceFill(['revoked_at' => now(), 'revoked_by' => $actor->getKey()])->save();
            }
        });
    }

    /** @return array{user: User} */
    public function accept(string $plainToken, string $name, string $password): array
    {
        return DB::transaction(function () use ($plainToken, $name, $password): array {
            $invitation = InstitutionAdminInvitation::query()
                ->where('token_hash', hash('sha256', $plainToken))
                ->lockForUpdate()
                ->firstOrFail();

            if ($invitation->accepted_at || $invitation->revoked_at) {
                throw new ConflictHttpException('This invitation has already been used or revoked.');
            }

            if ($invitation->expires_at->isPast()) {
                throw new GoneHttpException('This invitation has expired. Ask the institution administrator to resend it.');
            }

            if (User::query()->whereRaw('LOWER(email) = ?', [mb_strtolower($invitation->email)])->exists()) {
                throw new ConflictHttpException('This email already has an ORCODE account. Ask ORCODE to assign the existing account.');
            }

            $organization = Organization::query()->whereKey($invitation->organization_id)->lockForUpdate()->firstOrFail();

            if ($organization->status !== OrganizationStatus::Active) {
                throw new ConflictHttpException('This institution is not accepting administrator accounts.');
            }

            $user = User::query()->create([
                'name' => trim($name),
                'email' => $invitation->email,
                'password' => $password,
            ]);
            $user->forceFill(['email_verified_at' => now()])->save();

            $this->adminAccess->synchronizeWithinTransaction(
                $organization,
                $user,
                $invitation->capabilities ?? [],
                $invitation->invited_by,
            );

            $invitation->forceFill([
                'accepted_at' => now(),
                'accepted_user_id' => $user->getKey(),
            ])->save();

            return ['user' => $user];
        });
    }
}
