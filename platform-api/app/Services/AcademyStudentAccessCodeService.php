<?php

namespace App\Services;

use App\Enums\CurriculumAdoptionRevisionStatus;
use App\Enums\CurriculumVersionStatus;
use App\Enums\InstitutionConfigRevisionStatus;
use App\Enums\OrganizationStatus;
use App\Models\AcademyStudentAccessCode;
use App\Models\CurriculumActivityVersion;
use App\Models\CurriculumAdoption;
use App\Models\CurriculumVersion;
use App\Models\InstitutionConfigRevision;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class AcademyStudentAccessCodeService
{
    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function __construct(private readonly PlatformAuthorizationService $platformAuthorization) {}

    /** @return array<string, mixed> */
    public function issue(User $actor, Organization $requestedOrganization, CurriculumAdoption $requestedAdoption): array
    {
        $this->platformAuthorization->requireSuperAdmin($actor);

        return DB::transaction(function () use ($actor, $requestedOrganization, $requestedAdoption): array {
            $organization = Organization::query()
                ->whereKey($requestedOrganization->getKey())
                ->where('status', OrganizationStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();

            $adoption = CurriculumAdoption::query()
                ->whereKey($requestedAdoption->getKey())
                ->where('organization_id', $organization->getKey())
                ->where('status', 'active')
                ->lockForUpdate()
                ->first();

            if (! $adoption) {
                throw (new ModelNotFoundException)->setModel(CurriculumAdoption::class, [$requestedAdoption->getKey()]);
            }

            $adoptionRevision = $adoption->revisions()
                ->where('status', CurriculumAdoptionRevisionStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();
            $version = CurriculumVersion::query()
                ->whereKey($adoptionRevision->curriculum_version_id)
                ->where('global_curriculum_id', $adoption->global_curriculum_id)
                ->where('status', CurriculumVersionStatus::Published->value)
                ->lockForUpdate()
                ->firstOrFail();
            $configuration = $adoptionRevision->configRevisions()
                ->where('status', InstitutionConfigRevisionStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();

            $root = $version->activityVersions()->with('activity')
                ->whereNull('parent_activity_id')
                ->orderBy('position')
                ->first();
            if (! $root || $root->kind->value !== 'program' || ! $this->isActivityEnabled($root, $configuration)
                || ! $this->hasEnabledWorkshopTask($version, $root->curriculum_activity_id, $configuration)) {
                throw new ConflictHttpException('The active curriculum configuration does not contain a supported enabled program, workshop, and task.');
            }

            $plainCode = $this->generateCode();
            $code = AcademyStudentAccessCode::query()->create([
                'public_id' => (string) Str::uuid(),
                'organization_id' => $organization->getKey(),
                'curriculum_adoption_id' => $adoption->getKey(),
                'curriculum_adoption_revision_id' => $adoptionRevision->getKey(),
                'curriculum_version_id' => $version->getKey(),
                'institution_config_revision_id' => $configuration->getKey(),
                'code_hash' => hash('sha256', $plainCode),
                'created_by' => $actor->getKey(),
            ]);

            return [
                'id' => $code->getKey(),
                'student_code_id' => $code->public_id,
                'code' => $plainCode,
                'organization_id' => $organization->getKey(),
                'curriculum_adoption_id' => $adoption->getKey(),
                'adoption_revision_id' => $adoptionRevision->getKey(),
                'curriculum_version_id' => $version->getKey(),
                'configuration_revision_id' => $configuration->getKey(),
                'created_at' => $code->created_at?->toISOString(),
            ];
        });
    }

    /** @return list<array<string, mixed>> */
    public function list(User $actor, Organization $organization, CurriculumAdoption $adoption): array
    {
        $this->platformAuthorization->requireSuperAdmin($actor);
        $scopedAdoption = CurriculumAdoption::query()
            ->whereKey($adoption->getKey())
            ->where('organization_id', $organization->getKey())
            ->first();

        if (! $scopedAdoption) {
            throw (new ModelNotFoundException)->setModel(CurriculumAdoption::class, [$adoption->getKey()]);
        }

        return AcademyStudentAccessCode::query()
            ->where('organization_id', $organization->getKey())
            ->where('curriculum_adoption_id', $scopedAdoption->getKey())
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (AcademyStudentAccessCode $code): array => [
                'id' => $code->getKey(),
                'student_code_id' => $code->public_id,
                'curriculum_version_id' => $code->curriculum_version_id,
                'adoption_revision_id' => $code->curriculum_adoption_revision_id,
                'configuration_revision_id' => $code->institution_config_revision_id,
                'created_at' => $code->created_at?->toISOString(),
                'revoked_at' => $code->revoked_at?->toISOString(),
            ])->all();
    }

    public function revoke(User $actor, Organization $requestedOrganization, CurriculumAdoption $requestedAdoption, AcademyStudentAccessCode $requestedCode): void
    {
        $this->platformAuthorization->requireSuperAdmin($actor);

        DB::transaction(function () use ($actor, $requestedOrganization, $requestedAdoption, $requestedCode): void {
            $code = AcademyStudentAccessCode::query()
                ->whereKey($requestedCode->getKey())
                ->where('organization_id', $requestedOrganization->getKey())
                ->where('curriculum_adoption_id', $requestedAdoption->getKey())
                ->lockForUpdate()
                ->first();

            if (! $code) {
                throw (new ModelNotFoundException)->setModel(AcademyStudentAccessCode::class, [$requestedCode->getKey()]);
            }

            if ($code->revoked_at !== null) {
                throw new ConflictHttpException('This student access code has already been revoked.');
            }

            $code->forceFill(['revoked_by' => $actor->getKey(), 'revoked_at' => now()])->save();
        });
    }

    /** @return array<string, mixed> */
    public function redeem(string $plainCode): array
    {
        $normalizedCode = strtoupper(trim($plainCode));

        return DB::transaction(function () use ($normalizedCode): array {
            $code = AcademyStudentAccessCode::query()
                ->with([
                    'organization',
                    'adoption.globalCurriculum',
                    'adoptionRevision',
                    'curriculumVersion.globalCurriculum',
                    'configurationRevision.overrides.activity',
                    'configurationRevision.localActivities',
                ])
                ->where('code_hash', hash('sha256', $normalizedCode))
                ->whereNull('revoked_at')
                ->lockForUpdate()
                ->first();

            if (! $code || $code->organization->status !== OrganizationStatus::Active) {
                throw new NotFoundHttpException('The student access code is invalid or unavailable.');
            }

            $adoption = $code->adoption;
            $adoptionRevision = $code->adoptionRevision;
            $version = $code->curriculumVersion;
            $configuration = $code->configurationRevision;

            if (! $adoption || ! $adoptionRevision || ! $version || ! $configuration
                || (int) $adoptionRevision->curriculum_adoption_id !== (int) $adoption->getKey()
                || (int) $adoptionRevision->curriculum_version_id !== (int) $version->getKey()
                || (int) $configuration->curriculum_adoption_revision_id !== (int) $adoptionRevision->getKey()
                || (int) $adoption->organization_id !== (int) $code->organization_id
                || (int) $adoption->global_curriculum_id !== (int) $version->global_curriculum_id) {
                throw new NotFoundHttpException('The student access code is invalid or unavailable.');
            }

            $curriculum = $this->studentCurriculum($code);

            return [
                'student_code_id' => $code->public_id,
                'organization' => [
                    'id' => $code->organization->getKey(),
                    'name' => $code->organization->name,
                    'slug' => $code->organization->slug,
                ],
                'curriculum_adoption_id' => $adoption->getKey(),
                'adoption_revision_id' => $adoptionRevision->getKey(),
                'configuration_revision_id' => $configuration->getKey(),
                'global_curriculum_id' => $version->global_curriculum_id,
                'curriculum_version_id' => $version->getKey(),
                'curriculum' => $curriculum,
            ];
        });
    }

    /** @return array<string, mixed> */
    private function studentCurriculum(AcademyStudentAccessCode $code): array
    {
        $version = $code->curriculumVersion;
        $configuration = $code->configurationRevision;
        $version->loadMissing(['activityVersions.activity']);
        $activities = $version->activityVersions->sortBy('position')->values();
        $overrides = $configuration->overrides->keyBy(fn ($item): string => $item->curriculum_activity_id.':'.$item->field_code);
        $nodes = $activities->map(function (CurriculumActivityVersion $item) use ($overrides): array {
            $id = (string) $item->activity?->getKey();
            $content = is_array($item->content) ? $item->content : [];
            $translated = is_array($content['translations']['en'] ?? null) ? $content['translations']['en'] : [];
            $content = array_merge($content, $translated);
            unset($content['translations']);

            $value = fn (string $field, mixed $fallback): mixed => $overrides->get($id.':'.$field)?->value['value'] ?? $fallback;

            return [
                'activity_id' => (int) $item->activity?->getKey(),
                'stable_key' => $item->activity?->stable_key,
                'parent_id' => $item->parent_activity_id,
                'kind' => $item->kind->value,
                'position' => (int) $value('position', $item->position),
                'title' => (string) $value('title', $item->title),
                'description' => $value('description', $content['description'] ?? null),
                'enabled' => (bool) $value('enabled', true),
                'content' => $content,
            ];
        });
        $byParent = $nodes->groupBy(fn (array $item): string => (string) ($item['parent_id'] ?? 'root'));
        $root = $nodes->first(fn (array $item): bool => $item['parent_id'] === null);

        if (! $root || ! $root['enabled']) {
            throw new NotFoundHttpException('The student access code is invalid or unavailable.');
        }

        $workshops = ($byParent[(string) $root['activity_id']] ?? collect())
            ->filter(fn (array $item): bool => $item['kind'] === 'workshop' && $item['enabled'])
            ->sortBy('position')
            ->values()
            ->map(function (array $workshop, int $workshopIndex) use ($byParent): array {
                $content = $workshop['content'];
                $tasks = ($byParent[(string) $workshop['activity_id']] ?? collect())
                    ->filter(fn (array $item): bool => $item['kind'] === 'task' && $item['enabled'])
                    ->sortBy('position')
                    ->values()
                    ->map(fn (array $task, int $taskIndex): array => [
                        'id' => $task['stable_key'],
                        'stable_key' => $task['stable_key'],
                        'number' => $taskIndex + 1,
                        'title' => $task['title'],
                        'required' => (string) ($task['content']['required'] ?? ''),
                        'explanation' => (string) ($task['content']['explanation'] ?? ''),
                        'snippets' => array_values(is_array($task['content']['snippets'] ?? null) ? $task['content']['snippets'] : []),
                    ])->all();

                return [
                    'id' => $workshop['stable_key'],
                    'stable_key' => $workshop['stable_key'],
                    'number' => $workshopIndex + 1,
                    'title' => $workshop['title'],
                    'sessionTitle' => (string) ($content['session_title'] ?? $workshop['title']),
                    'duration' => (string) ($content['duration'] ?? ''),
                    'skills' => array_values(is_array($content['skills'] ?? null) ? $content['skills'] : []),
                    'tasks' => $tasks,
                ];
            })->all();

        if ($workshops === []) {
            throw new NotFoundHttpException('The student access code is invalid or unavailable.');
        }

        $version->loadMissing('globalCurriculum');
        $rootContent = $root['content'];

        return [
            'id' => $version->globalCurriculum->code,
            'number' => 1,
            'version_id' => $version->getKey(),
            'version_label' => $version->version_label,
            'title' => $root['title'],
            'language' => $version->subject,
            'description' => (string) ($root['description'] ?? ''),
            'safetyNotes' => array_values(is_array($rootContent['safety_notes'] ?? null) ? $rootContent['safety_notes'] : []),
            'workshops' => $workshops,
        ];
    }

    private function isActivityEnabled(CurriculumActivityVersion $activity, InstitutionConfigRevision $configuration): bool
    {
        $override = $configuration->overrides()
            ->where('curriculum_activity_id', $activity->curriculum_activity_id)
            ->where('field_code', 'enabled')
            ->first();

        return (bool) ($override?->value['value'] ?? true);
    }

    private function hasEnabledWorkshopTask(CurriculumVersion $version, int $programActivityId, InstitutionConfigRevision $configuration): bool
    {
        $workshops = $version->activityVersions()
            ->where('parent_activity_id', $programActivityId)
            ->where('kind', 'workshop')
            ->orderBy('position')
            ->get();

        foreach ($workshops as $workshop) {
            if (! $this->isActivityEnabled($workshop, $configuration)) {
                continue;
            }

            $tasks = $version->activityVersions()
                ->where('parent_activity_id', $workshop->curriculum_activity_id)
                ->where('kind', 'task')
                ->get();

            if ($tasks->contains(fn (CurriculumActivityVersion $task): bool => $this->isActivityEnabled($task, $configuration))) {
                return true;
            }
        }

        return false;
    }

    private function generateCode(): string
    {
        $characters = '';
        for ($index = 0; $index < 24; $index++) {
            $characters .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
        }

        return 'ORC-'.$characters;
    }
}
