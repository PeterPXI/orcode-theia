<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\InviteInstitutionAdminRequest;
use App\Http\Requests\StoreOrganizationRequest;
use App\Http\Requests\SyncInstitutionAdminRequest;
use App\Mail\InstitutionAdminInvitationMail;
use App\Models\InstitutionAdminInvitation;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\User;
use App\Services\InstitutionAdminInvitationService;
use App\Services\PlatformInstitutionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class InstitutionAdministrationController extends Controller
{
    public function __construct(
        private readonly PlatformInstitutionService $institutions,
        private readonly InstitutionAdminInvitationService $invitationsService,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->institutions->organizations(request()->user())->map(fn ($organization) => $this->organizationData($organization))->values()]);
    }

    public function store(StoreOrganizationRequest $request): JsonResponse
    {
        $organization = $this->institutions->createOrganization($request->user(), $request->validated());

        return response()->json(['data' => $this->organizationData($organization)], 201);
    }

    public function administrators(Organization $organization): JsonResponse
    {
        $administrators = $this->institutions->administrators(request()->user(), $organization);

        return response()->json(['data' => $administrators->map(fn ($membership) => $this->administratorData($membership))->values()]);
    }

    public function syncAdministrator(SyncInstitutionAdminRequest $request, Organization $organization, User $user): JsonResponse
    {
        $membership = $this->institutions->syncAdministrator(
            $request->user(),
            $organization,
            $user,
            $request->validated()['capabilities'],
        );

        return response()->json(['data' => $this->administratorData($membership)]);
    }

    public function revokeAdministrator(Organization $organization, User $user): JsonResponse
    {
        $this->institutions->revokeAdministrator(request()->user(), $organization, $user);

        return response()->json(status: 204);
    }

    public function invitations(Organization $organization): JsonResponse
    {
        $invitations = $this->invitationsService->invitations(request()->user(), $organization);

        return response()->json(['data' => $invitations->map(fn ($invitation) => $this->invitationData($invitation))->values()]);
    }

    public function inviteAdministrator(InviteInstitutionAdminRequest $request, Organization $organization): JsonResponse
    {
        $created = $this->invitationsService->invite(
            $request->user(),
            $organization,
            $request->validated('email'),
            $request->validated('capabilities'),
        );

        return $this->deliverInvitation($created['invitation'], $created['token'], 201);
    }

    public function resendAdministratorInvitation(Organization $organization, InstitutionAdminInvitation $invitation): JsonResponse
    {
        $resent = $this->invitationsService->resend(request()->user(), $organization, $invitation);

        return $this->deliverInvitation($resent['invitation'], $resent['token'], 200);
    }

    public function revokeAdministratorInvitation(Organization $organization, InstitutionAdminInvitation $invitation): JsonResponse
    {
        $this->invitationsService->revoke(request()->user(), $organization, $invitation);

        return response()->json(status: 204);
    }

    private function deliverInvitation(InstitutionAdminInvitation $invitation, string $token, int $successStatus): JsonResponse
    {
        $acceptUrl = rtrim((string) config('app.url'), '/').'/accept-invitation#token='.rawurlencode($token);

        try {
            Mail::to($invitation->email)->send(new InstitutionAdminInvitationMail(
                $invitation->organization->name,
                $acceptUrl,
                $invitation->expires_at->copy()->utc()->format('Y-m-d H:i:s'),
            ));
        } catch (Throwable $exception) {
            report($exception);
            Log::warning('Institution administrator invitation delivery failed.', [
                'invitation_id' => $invitation->getKey(),
                'organization_id' => $invitation->organization_id,
            ]);

            return response()->json([
                'error' => [
                    'code' => 'email_delivery_failed',
                    'message' => 'The invitation was saved but email delivery failed. Resend it to issue a fresh secure link.',
                    'details' => ['invitation' => $this->invitationData($invitation)],
                ],
                'meta' => ['request_id' => request()->attributes->get('orcode.request_id')],
            ], 503);
        }

        return response()->json(['data' => $this->invitationData($invitation)], $successStatus);
    }

    /** @return array<string, mixed> */
    private function invitationData(InstitutionAdminInvitation $invitation): array
    {
        $status = match (true) {
            $invitation->accepted_at !== null => 'accepted',
            $invitation->revoked_at !== null => 'revoked',
            $invitation->expires_at->isPast() => 'expired',
            default => 'pending',
        };

        return [
            'id' => $invitation->getKey(),
            'organization_id' => $invitation->organization_id,
            'email' => $invitation->email,
            'capabilities' => $invitation->capabilities,
            'status' => $status,
            'expires_at' => $invitation->expires_at->toISOString(),
            'accepted_at' => $invitation->accepted_at?->toISOString(),
            'accepted_user' => $invitation->acceptedUser ? [
                'id' => $invitation->acceptedUser->getKey(),
                'name' => $invitation->acceptedUser->name,
                'email' => $invitation->acceptedUser->email,
            ] : null,
        ];
    }

    /** @return array<string, mixed> */
    private function organizationData(Organization $organization): array
    {
        return [
            'id' => $organization->getKey(),
            'name' => $organization->name,
            'slug' => $organization->slug,
            'status' => $organization->status->value,
            'settings' => $organization->settings,
        ];
    }

    /** @return array<string, mixed> */
    private function administratorData(OrganizationMembership $membership): array
    {
        return [
            'membership_id' => $membership->getKey(),
            'organization_id' => $membership->organization_id,
            'status' => $membership->status->value,
            'user' => [
                'id' => $membership->user->getKey(),
                'name' => $membership->user->name,
                'email' => $membership->user->email,
            ],
            'roles' => $membership->roles->map(fn ($role) => $role->role_code->value)->values(),
            'capabilities' => $membership->capabilityGrants->map(fn ($grant) => $grant->capability->code)->values(),
        ];
    }
}
