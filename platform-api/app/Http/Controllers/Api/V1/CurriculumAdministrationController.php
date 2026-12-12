<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdoptCurriculumVersionRequest;
use App\Http\Requests\ReviseInstitutionCurriculumRequest;
use App\Http\Requests\StoreCurriculumVersionRequest;
use App\Http\Requests\StoreGlobalCurriculumRequest;
use App\Models\CurriculumAdoption;
use App\Models\CurriculumVersion;
use App\Models\GlobalCurriculum;
use App\Models\InstitutionConfigRevision;
use App\Models\Organization;
use App\Services\CurriculumAdministrationService;
use Illuminate\Http\JsonResponse;

class CurriculumAdministrationController extends Controller
{
    public function __construct(private readonly CurriculumAdministrationService $curricula) {}

    public function storeGlobal(StoreGlobalCurriculumRequest $request): JsonResponse
    {
        $curriculum = $this->curricula->createGlobalDraft($request->user(), $request->validated());
        $version = $curriculum->versions->first();

        return response()->json(['data' => [
            'id' => $curriculum->getKey(),
            'code' => $curriculum->code,
            'status' => $curriculum->status->value,
            'version' => $this->versionData($version),
        ]], 201);
    }

    public function publish(CurriculumVersion $curriculumVersion): JsonResponse
    {
        $version = $this->curricula->publishVersion(request()->user(), $curriculumVersion);

        return response()->json(['data' => $this->versionData($version->load('globalCurriculum'))]);
    }

    public function storeVersion(StoreCurriculumVersionRequest $request, GlobalCurriculum $globalCurriculum): JsonResponse
    {
        $version = $this->curricula->createGlobalVersionDraft($request->user(), $globalCurriculum, $request->validated());

        return response()->json(['data' => $this->versionData($version)], 201);
    }

    public function available(Organization $organization): JsonResponse
    {
        $curricula = $this->curricula->availableCurricula(request()->user(), $organization);

        return response()->json(['data' => collect($curricula)->map(fn ($curriculum) => [
            'id' => $curriculum->getKey(),
            'code' => $curriculum->code,
            'title' => $curriculum->title,
            'subject' => $curriculum->subject,
            'language' => $curriculum->language,
            'versions' => $curriculum->versions->map(fn ($version) => $this->versionData($version))->values(),
        ])->values()]);
    }

    public function adopt(AdoptCurriculumVersionRequest $request, Organization $organization): JsonResponse
    {
        $adoption = $this->curricula->adoptPublishedVersion($request->user(), $organization, $request->validated());
        $revision = $adoption->revisions->first();
        $config = $revision?->configRevisions->first();

        return response()->json(['data' => [
            'id' => $adoption->getKey(),
            'organization_id' => $organization->getKey(),
            'global_curriculum_id' => $adoption->global_curriculum_id,
            'label' => $adoption->label,
            'status' => $adoption->status,
            'adoption_revision' => [
                'id' => $revision?->getKey(),
                'revision_number' => $revision?->revision_number,
                'status' => $revision?->status->value,
                'curriculum_version' => $revision?->curriculumVersion ? $this->versionData($revision->curriculumVersion) : null,
            ],
            'configuration_revision' => $config ? $this->configurationData($config) : null,
        ]], 201);
    }

    public function createConfigurationRevision(
        ReviseInstitutionCurriculumRequest $request,
        Organization $organization,
        CurriculumAdoption $curriculumAdoption,
    ): JsonResponse {
        $revision = $this->curricula->reviseInstitutionConfiguration(
            $request->user(),
            $organization,
            $curriculumAdoption,
            $request->validated()['overrides'] ?? [],
        );

        return response()->json(['data' => $this->configurationData($revision)], 201);
    }

    public function activateConfigurationRevision(
        Organization $organization,
        CurriculumAdoption $curriculumAdoption,
        InstitutionConfigRevision $configurationRevision,
    ): JsonResponse {
        $revision = $this->curricula->activateInstitutionConfigurationRevision(
            request()->user(),
            $organization,
            $curriculumAdoption,
            $configurationRevision,
        );

        return response()->json(['data' => $this->configurationData($revision)]);
    }

    /** @return array<string, mixed> */
    private function versionData(CurriculumVersion $version): array
    {
        return [
            'id' => $version->getKey(),
            'curriculum_id' => $version->global_curriculum_id,
            'version_label' => $version->version_label,
            'title' => $version->title,
            'subject' => $version->subject,
            'language' => $version->language,
            'status' => $version->status->value,
            'published_at' => $version->published_at?->toISOString(),
            'activities' => $version->relationLoaded('activityVersions')
                ? $version->activityVersions->map(fn ($item) => [
                    'id' => $item->activity?->getKey(),
                    'stable_key' => $item->activity?->stable_key,
                    'parent_id' => $item->parent_activity_id,
                    'kind' => $item->kind->value,
                    'position' => $item->position,
                    'title' => $item->title,
                    'content' => $item->content,
                ])->values()
                : [],
        ];
    }

    /** @return array<string, mixed> */
    private function configurationData(InstitutionConfigRevision $revision): array
    {
        return [
            'id' => $revision->getKey(),
            'adoption_revision_id' => $revision->curriculum_adoption_revision_id,
            'curriculum_version_id' => $revision->adoptionRevision?->curriculum_version_id,
            'parent_revision_id' => $revision->parent_revision_id,
            'revision_number' => $revision->revision_number,
            'status' => $revision->status->value,
            'settings' => $revision->settings,
            'overrides' => $revision->overrides->map(fn ($override) => [
                'activity_id' => $override->curriculum_activity_id,
                'stable_key' => $override->activity?->stable_key,
                'field' => $override->field_code,
                'value' => $override->value['value'] ?? null,
            ])->values(),
        ];
    }
}
