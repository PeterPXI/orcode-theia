<?php

namespace App\Http\Controllers\PlatformAdmin;

use App\Http\Controllers\Controller;
use App\Models\AcademyStudentAccessCode;
use App\Models\CurriculumAdoption;
use App\Models\Organization;
use App\Services\AcademyStudentAccessCodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AcademyStudentAccessCodeAdminController extends Controller
{
    public function __construct(private readonly AcademyStudentAccessCodeService $codes) {}

    public function index(Request $request): Response
    {
        $adoptions = CurriculumAdoption::query()
            ->whereHas('organization', fn ($query) => $query->where('status', 'active'))
            ->with(['organization', 'globalCurriculum'])
            ->orderByDesc('created_at')
            ->get();

        $selectedId = $request->validate(['adoption' => ['nullable', 'integer', 'min:1']])['adoption'] ?? null;
        $selectedAdoption = $selectedId === null ? null : $adoptions->firstWhere('id', (int) $selectedId);
        abort_if($selectedId !== null && ! $selectedAdoption, 404);

        $canIssue = $selectedAdoption !== null
            && $selectedAdoption->status === 'active'
            && $selectedAdoption->revisions()
                ->where('status', 'active')
                ->whereHas('curriculumVersion', fn ($query) => $query->where('status', 'published'))
                ->whereHas('configRevisions', fn ($query) => $query->where('status', 'active'))
                ->exists();

        $studentCodes = $selectedAdoption
            ? $this->codes->list($request->user(), $selectedAdoption->organization, $selectedAdoption)
            : [];

        return response()->view('platform-admin.student-codes', [
            'adoptions' => $adoptions,
            'selectedAdoption' => $selectedAdoption,
            'canIssue' => $canIssue,
            'studentCodes' => $studentCodes,
            'actor' => $request->user(),
        ])->header('Cache-Control', 'no-store, private')
            ->header('Referrer-Policy', 'no-referrer')
            ->header('X-Content-Type-Options', 'nosniff')
            ->header('X-Frame-Options', 'DENY');
    }

    public function issue(Request $request, Organization $organization, CurriculumAdoption $curriculumAdoption): JsonResponse
    {
        $issued = $this->codes->issue($request->user(), $organization, $curriculumAdoption);

        return response()->json(['data' => $issued], 201)->header('Cache-Control', 'no-store, private');
    }

    public function revoke(Request $request, Organization $organization, CurriculumAdoption $curriculumAdoption, AcademyStudentAccessCode $studentAccessCode): JsonResponse
    {
        $this->codes->revoke($request->user(), $organization, $curriculumAdoption, $studentAccessCode);

        return response()->json([], 204)->header('Cache-Control', 'no-store, private');
    }
}
