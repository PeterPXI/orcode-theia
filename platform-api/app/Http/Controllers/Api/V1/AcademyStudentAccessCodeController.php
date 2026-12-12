<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RedeemAcademyStudentAccessCodeRequest;
use App\Models\AcademyStudentAccessCode;
use App\Models\CurriculumAdoption;
use App\Models\Organization;
use App\Services\AcademyStudentAccessCodeService;
use Illuminate\Http\JsonResponse;

class AcademyStudentAccessCodeController extends Controller
{
    public function __construct(private readonly AcademyStudentAccessCodeService $codes) {}

    public function issue(Organization $organization, CurriculumAdoption $curriculumAdoption): JsonResponse
    {
        $issued = $this->codes->issue(request()->user(), $organization, $curriculumAdoption);

        return response()->json(['data' => $issued], 201)->header('Cache-Control', 'no-store, private');
    }

    public function index(Organization $organization, CurriculumAdoption $curriculumAdoption): JsonResponse
    {
        $data = $this->codes->list(request()->user(), $organization, $curriculumAdoption);

        return response()->json(['data' => $data]);
    }

    public function revoke(Organization $organization, CurriculumAdoption $curriculumAdoption, AcademyStudentAccessCode $studentAccessCode): JsonResponse
    {
        $this->codes->revoke(request()->user(), $organization, $curriculumAdoption, $studentAccessCode);

        return response()->json([], 204);
    }

    public function redeem(RedeemAcademyStudentAccessCodeRequest $request): JsonResponse
    {
        $data = $this->codes->redeem($request->validated('code'));

        return response()->json(['data' => $data])->header('Cache-Control', 'no-store, private');
    }
}
