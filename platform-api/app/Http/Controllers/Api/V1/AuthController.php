<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\AcceptInstitutionAdminInvitationRequest;
use App\Http\Requests\IssueDesktopTokenRequest;
use App\Models\User;
use App\Services\InstitutionAdminInvitationService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function acceptInstitutionAdminInvitation(
        AcceptInstitutionAdminInvitationRequest $request,
        InstitutionAdminInvitationService $invitations,
    ): JsonResponse {
        $accepted = $invitations->accept(
            $request->validated('token'),
            $request->validated('name'),
            $request->validated('password'),
        );

        return response()->json([
            'data' => [
                'user' => [
                    'id' => $accepted['user']->getKey(),
                    'name' => $accepted['user']->name,
                    'email' => $accepted['user']->email,
                ],
                'next_action' => 'Sign in to ORCODE Desktop with the account you just created.',
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function issueToken(IssueDesktopTokenRequest $request): JsonResponse
    {
        $user = User::query()->where('email', $request->validated('email'))->first();

        if (! $user || ! Hash::check($request->validated('password'), $user->password)) {
            throw new AuthenticationException('The provided credentials are invalid.');
        }

        $token = $user->createToken(
            $request->validated('device_name'),
            ['desktop'],
            now()->addDays(30),
        );

        return response()->json([
            'data' => [
                'token' => $token->plainTextToken,
                'expires_at' => $token->accessToken->expires_at?->toISOString(),
                'user' => [
                    'id' => $user->getKey(),
                    'name' => $user->name,
                    'email' => $user->email,
                ],
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    public function currentUser(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json(['data' => [
            'id' => $user->getKey(),
            'name' => $user->name,
            'email' => $user->email,
        ]]);
    }

    public function revokeCurrentToken(Request $request): JsonResponse
    {
        $token = $request->user()->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }

        return response()->json(status: 204);
    }
}
