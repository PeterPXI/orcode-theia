<?php

namespace App\Services;

use App\Enums\CurriculumAdoptionRevisionStatus;
use App\Enums\CurriculumVersionStatus;
use App\Enums\GlobalCurriculumStatus;
use App\Enums\InstitutionConfigRevisionStatus;
use App\Enums\OrganizationStatus;
use App\Models\CurriculumAdoption;
use App\Models\CurriculumVersion;
use App\Models\GlobalCurriculum;
use App\Models\InstitutionActivity;
use App\Models\InstitutionConfigRevision;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class CurriculumAdministrationService
{
    public function __construct(
        private readonly PlatformAuthorizationService $platformAuthorization,
    ) {}

    public function requirePlatformSuperAdmin(User $user): void
    {
        $this->platformAuthorization->requireSuperAdmin($user);
    }

    public function requireManagedInstitution(User $user, Organization $organization): void
    {
        $this->requirePlatformSuperAdmin($user);

        if ($organization->status !== OrganizationStatus::Active) {
            throw new AuthorizationException;
        }
    }

    /** @param array<string, mixed> $data */
    public function createGlobalDraft(User $actor, array $data): GlobalCurriculum
    {
        $this->requirePlatformSuperAdmin($actor);
        $this->assertActivityTree($data['activities']);

        return DB::transaction(function () use ($actor, $data): GlobalCurriculum {
            $curriculum = GlobalCurriculum::query()->create([
                'code' => $data['code'],
                'title' => $data['title'],
                'subject' => $data['subject'],
                'language' => $data['language'],
                'status' => GlobalCurriculumStatus::Draft,
                'metadata' => $data['metadata'] ?? null,
                'created_by' => $actor->getKey(),
            ]);

            $version = $curriculum->versions()->create([
                'version_label' => $data['version_label'],
                'title' => $data['title'],
                'subject' => $data['subject'],
                'language' => $data['language'],
                'status' => CurriculumVersionStatus::Draft,
                'source_checksum' => $data['source_checksum'] ?? null,
                'change_summary' => $data['change_summary'] ?? null,
                'created_by' => $actor->getKey(),
            ]);

            $activityIds = [];

            foreach ($data['activities'] as $activityData) {
                $activity = $curriculum->activities()->create([
                    'stable_key' => $activityData['stable_key'],
                    'created_by' => $actor->getKey(),
                ]);

                $activityIds[$activityData['stable_key']] = $activity->getKey();
            }

            foreach ($data['activities'] as $activityData) {
                $version->activityVersions()->create([
                    'curriculum_activity_id' => $activityIds[$activityData['stable_key']],
                    'parent_activity_id' => isset($activityData['parent_stable_key'])
                        ? $activityIds[$activityData['parent_stable_key']]
                        : null,
                    'kind' => $activityData['kind'],
                    'position' => $activityData['position'] ?? 0,
                    'title' => $activityData['title'],
                    'content' => $activityData['content'] ?? null,
                ]);
            }

            return $curriculum->load('versions.activityVersions.activity');
        });
    }

    public function publishVersion(User $actor, CurriculumVersion $requestedVersion): CurriculumVersion
    {
        $this->requirePlatformSuperAdmin($actor);

        return DB::transaction(function () use ($actor, $requestedVersion): CurriculumVersion {
            $version = CurriculumVersion::query()
                ->whereKey($requestedVersion->getKey())
                ->lockForUpdate()
                ->with(['globalCurriculum', 'activityVersions.activity'])
                ->firstOrFail();

            if ($version->status !== CurriculumVersionStatus::Draft && $version->status !== CurriculumVersionStatus::Review) {
                throw new ConflictHttpException('Only a draft or reviewed curriculum version can be published.');
            }

            if ($version->globalCurriculum->status === GlobalCurriculumStatus::Archived) {
                throw new ConflictHttpException('An archived curriculum cannot publish new versions.');
            }

            $this->assertPersistedActivityTree($version);

            if ($version->activityVersions->isEmpty()) {
                throw ValidationException::withMessages(['activities' => 'A curriculum release must contain at least one activity.']);
            }

            $version->forceFill([
                'status' => CurriculumVersionStatus::Published,
                'published_by' => $actor->getKey(),
                'published_at' => now(),
            ])->save();

            if ($version->globalCurriculum->status === GlobalCurriculumStatus::Draft) {
                $version->globalCurriculum->forceFill(['status' => GlobalCurriculumStatus::Active])->save();
            }

            return $version->refresh()->load('globalCurriculum', 'activityVersions.activity');
        });
    }

    /** @param array<string, mixed> $data */
    public function createGlobalVersionDraft(User $actor, GlobalCurriculum $requestedCurriculum, array $data): CurriculumVersion
    {
        $this->requirePlatformSuperAdmin($actor);
        $this->assertActivityTree($data['activities']);

        return DB::transaction(function () use ($actor, $requestedCurriculum, $data): CurriculumVersion {
            $curriculum = GlobalCurriculum::query()
                ->whereKey($requestedCurriculum->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($curriculum->status === GlobalCurriculumStatus::Archived) {
                throw new ConflictHttpException('An archived curriculum cannot create new versions.');
            }

            $version = $curriculum->versions()->create([
                'version_label' => $data['version_label'],
                'title' => $data['title'],
                'subject' => $data['subject'],
                'language' => $data['language'],
                'status' => CurriculumVersionStatus::Draft,
                'source_checksum' => $data['source_checksum'] ?? null,
                'change_summary' => $data['change_summary'] ?? null,
                'created_by' => $actor->getKey(),
            ]);

            $activityIds = [];

            foreach ($data['activities'] as $activityData) {
                $activity = $curriculum->activities()->firstOrCreate(
                    ['stable_key' => $activityData['stable_key']],
                    ['created_by' => $actor->getKey()],
                );

                $activityIds[$activityData['stable_key']] = $activity->getKey();
            }

            foreach ($data['activities'] as $activityData) {
                $version->activityVersions()->create([
                    'curriculum_activity_id' => $activityIds[$activityData['stable_key']],
                    'parent_activity_id' => isset($activityData['parent_stable_key'])
                        ? $activityIds[$activityData['parent_stable_key']]
                        : null,
                    'kind' => $activityData['kind'],
                    'position' => $activityData['position'] ?? 0,
                    'title' => $activityData['title'],
                    'content' => $activityData['content'] ?? null,
                ]);
            }

            return $version->load('globalCurriculum', 'activityVersions.activity');
        });
    }

    /** @return list<GlobalCurriculum> */
    public function availableCurricula(User $user, Organization $organization): array
    {
        $this->requireManagedInstitution($user, $organization);

        return GlobalCurriculum::query()
            ->where('status', GlobalCurriculumStatus::Active->value)
            ->whereHas('versions', fn ($query) => $query->where('status', CurriculumVersionStatus::Published->value))
            ->with(['versions' => fn ($query) => $query
                ->where('status', CurriculumVersionStatus::Published->value)
                ->orderByDesc('published_at')])
            ->orderBy('title')
            ->get()
            ->all();
    }

    /** @param array{curriculum_version_id: int, label: string} $data */
    public function adoptPublishedVersion(User $actor, Organization $organization, array $data): CurriculumAdoption
    {
        $this->requireManagedInstitution($actor, $organization);

        return DB::transaction(function () use ($actor, $organization, $data): CurriculumAdoption {
            $version = CurriculumVersion::query()
                ->whereKey($data['curriculum_version_id'])
                ->where('status', CurriculumVersionStatus::Published->value)
                ->with('globalCurriculum')
                ->first();

            if (! $version || $version->globalCurriculum->status !== GlobalCurriculumStatus::Active) {
                throw ValidationException::withMessages(['curriculum_version_id' => 'Select a published curriculum version that is available to institutions.']);
            }

            $adoption = CurriculumAdoption::query()->create([
                'organization_id' => $organization->getKey(),
                'global_curriculum_id' => $version->global_curriculum_id,
                'label' => $data['label'],
                'status' => 'active',
                'created_by' => $actor->getKey(),
            ]);

            $adoptionRevision = $adoption->revisions()->create([
                'curriculum_version_id' => $version->getKey(),
                'revision_number' => 1,
                'status' => CurriculumAdoptionRevisionStatus::Active,
                'created_by' => $actor->getKey(),
                'activated_by' => $actor->getKey(),
                'activated_at' => now(),
            ]);

            $configRevision = $adoptionRevision->configRevisions()->create([
                'revision_number' => 1,
                'status' => InstitutionConfigRevisionStatus::Active,
                'settings' => [],
                'created_by' => $actor->getKey(),
                'activated_by' => $actor->getKey(),
                'activated_at' => now(),
            ]);

            return $adoption->load([
                'globalCurriculum',
                'revisions.curriculumVersion',
                'revisions.configRevisions',
            ])->setRelation('initial_config_revision', $configRevision);
        });
    }

    /** @param list<array{stable_key: string, field: string, value: mixed}> $changes */
    public function reviseInstitutionConfiguration(
        User $actor,
        Organization $organization,
        CurriculumAdoption $requestedAdoption,
        array $changes,
    ): InstitutionConfigRevision {
        $this->requireManagedInstitution($actor, $organization);

        return DB::transaction(function () use ($actor, $organization, $requestedAdoption, $changes): InstitutionConfigRevision {
            $adoption = CurriculumAdoption::query()
                ->whereKey($requestedAdoption->getKey())
                ->where('organization_id', $organization->getKey())
                ->where('status', 'active')
                ->lockForUpdate()
                ->first();

            if (! $adoption) {
                throw (new ModelNotFoundException)->setModel(CurriculumAdoption::class, [$requestedAdoption->getKey()]);
            }

            $activeAdoptionRevision = $adoption->revisions()
                ->where('status', CurriculumAdoptionRevisionStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();

            $version = CurriculumVersion::query()
                ->whereKey($activeAdoptionRevision->curriculum_version_id)
                ->where('status', CurriculumVersionStatus::Published->value)
                ->firstOrFail();

            $activeConfig = $activeAdoptionRevision->configRevisions()
                ->where('status', InstitutionConfigRevisionStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();

            $activityIdsByKey = $version->activityVersions()
                ->with('activity')
                ->get()
                ->mapWithKeys(fn ($activityVersion) => [$activityVersion->activity->stable_key => $activityVersion->activity->getKey()]);

            foreach ($changes as $index => $change) {
                if (! $activityIdsByKey->has($change['stable_key'])) {
                    throw ValidationException::withMessages(["overrides.$index.stable_key" => 'This activity is not part of the adopted curriculum version.']);
                }

                $this->validateOverrideValue($change['field'], $change['value'], $index);
            }

            $revision = $activeAdoptionRevision->configRevisions()->create([
                'parent_revision_id' => $activeConfig->getKey(),
                'revision_number' => ((int) $activeAdoptionRevision->configRevisions()->max('revision_number')) + 1,
                'status' => InstitutionConfigRevisionStatus::Draft,
                'settings' => $activeConfig->settings ?? [],
                'created_by' => $actor->getKey(),
            ]);

            foreach ($activeConfig->overrides as $override) {
                $revision->overrides()->create([
                    'curriculum_activity_id' => $override->curriculum_activity_id,
                    'field_code' => $override->field_code,
                    'value' => $override->value,
                    'created_by' => $actor->getKey(),
                ]);
            }

            foreach ($activeConfig->localActivities as $localActivity) {
                InstitutionActivity::query()->create([
                    'institution_config_revision_id' => $revision->getKey(),
                    'stable_key' => $localActivity->stable_key,
                    'kind' => $localActivity->kind,
                    'position' => $localActivity->position,
                    'title' => $localActivity->title,
                    'content' => $localActivity->content,
                    'created_by' => $localActivity->created_by,
                ]);
            }

            foreach ($changes as $change) {
                $activityId = $activityIdsByKey->get($change['stable_key']);
                $override = $revision->overrides()
                    ->where('curriculum_activity_id', $activityId)
                    ->where('field_code', $change['field']);

                if ($change['value'] === null) {
                    $override->delete();

                    continue;
                }

                $revision->overrides()->updateOrCreate(
                    ['curriculum_activity_id' => $activityId, 'field_code' => $change['field']],
                    ['value' => ['value' => $change['value']], 'created_by' => $actor->getKey()],
                );
            }

            return $revision->load(['overrides.activity', 'adoptionRevision.curriculumVersion']);
        });
    }

    public function activateInstitutionConfigurationRevision(
        User $actor,
        Organization $organization,
        CurriculumAdoption $requestedAdoption,
        InstitutionConfigRevision $requestedRevision,
    ): InstitutionConfigRevision {
        $this->requireManagedInstitution($actor, $organization);

        return DB::transaction(function () use ($actor, $organization, $requestedAdoption, $requestedRevision): InstitutionConfigRevision {
            $adoption = CurriculumAdoption::query()
                ->whereKey($requestedAdoption->getKey())
                ->where('organization_id', $organization->getKey())
                ->where('status', 'active')
                ->lockForUpdate()
                ->first();

            if (! $adoption) {
                throw (new ModelNotFoundException)->setModel(CurriculumAdoption::class, [$requestedAdoption->getKey()]);
            }

            $activeAdoptionRevision = $adoption->revisions()
                ->where('status', CurriculumAdoptionRevisionStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();

            $revision = $activeAdoptionRevision->configRevisions()
                ->whereKey($requestedRevision->getKey())
                ->lockForUpdate()
                ->first();

            if (! $revision || $revision->status !== InstitutionConfigRevisionStatus::Draft) {
                throw (new ModelNotFoundException)->setModel(InstitutionConfigRevision::class, [$requestedRevision->getKey()]);
            }

            $activeConfig = $activeAdoptionRevision->configRevisions()
                ->where('status', InstitutionConfigRevisionStatus::Active->value)
                ->lockForUpdate()
                ->firstOrFail();

            if ($revision->parent_revision_id !== $activeConfig->getKey()) {
                throw new ConflictHttpException('This configuration draft is based on an older active revision. Create a new draft before activating.');
            }

            $activeConfig->forceFill(['status' => InstitutionConfigRevisionStatus::Superseded])->save();
            $revision->forceFill([
                'status' => InstitutionConfigRevisionStatus::Active,
                'activated_by' => $actor->getKey(),
                'activated_at' => now(),
            ])->save();

            return $revision->load(['overrides.activity', 'adoptionRevision.curriculumVersion']);
        });
    }

    /** @param list<array<string, mixed>> $activities */
    private function assertActivityTree(array $activities): void
    {
        $byKey = [];

        foreach ($activities as $index => $activity) {
            $key = $activity['stable_key'];

            if (isset($byKey[$key])) {
                throw ValidationException::withMessages(["activities.$index.stable_key" => 'Activity stable keys must be unique within a curriculum.']);
            }

            $byKey[$key] = $activity;
        }

        foreach ($activities as $index => $activity) {
            $parentKey = $activity['parent_stable_key'] ?? null;

            if ($parentKey !== null && ! isset($byKey[$parentKey])) {
                throw ValidationException::withMessages(["activities.$index.parent_stable_key" => 'The parent must be another activity in this curriculum release.']);
            }

            $visited = [$activity['stable_key'] => true];
            $cursor = $parentKey;

            while ($cursor !== null) {
                if (isset($visited[$cursor])) {
                    throw ValidationException::withMessages(["activities.$index.parent_stable_key" => 'Curriculum activity hierarchy cannot contain cycles.']);
                }

                $visited[$cursor] = true;
                $cursor = $byKey[$cursor]['parent_stable_key'] ?? null;
            }
        }
    }

    private function assertPersistedActivityTree(CurriculumVersion $version): void
    {
        $activityVersions = $version->activityVersions;
        $activityIds = $activityVersions->pluck('curriculum_activity_id')->all();
        $globalCurriculumId = $version->global_curriculum_id;

        foreach ($activityVersions as $activityVersion) {
            if ($activityVersion->activity->global_curriculum_id !== $globalCurriculumId) {
                throw ValidationException::withMessages(['activities' => 'Every activity in a release must belong to its global curriculum.']);
            }

            if ($activityVersion->parent_activity_id !== null && ! in_array($activityVersion->parent_activity_id, $activityIds, true)) {
                throw ValidationException::withMessages(['activities' => 'Every parent activity must be present in the same release.']);
            }

            if ($activityVersion->parent_activity_id === $activityVersion->curriculum_activity_id) {
                throw ValidationException::withMessages(['activities' => 'An activity cannot be its own parent.']);
            }
        }

        $parentByActivity = $activityVersions->mapWithKeys(fn ($item) => [$item->curriculum_activity_id => $item->parent_activity_id]);

        foreach ($activityVersions as $activityVersion) {
            $visited = [$activityVersion->curriculum_activity_id => true];
            $cursor = $activityVersion->parent_activity_id;

            while ($cursor !== null) {
                if (isset($visited[$cursor])) {
                    throw ValidationException::withMessages(['activities' => 'Curriculum activity hierarchy cannot contain cycles.']);
                }

                $visited[$cursor] = true;
                $cursor = $parentByActivity->get($cursor);
            }
        }
    }

    private function validateOverrideValue(string $field, mixed $value, int $index): void
    {
        $valid = match ($field) {
            'title', 'description' => $value === null || is_string($value),
            'position' => $value === null || (is_int($value) && $value >= 0),
            'enabled' => $value === null || is_bool($value),
            default => false,
        };

        if (! $valid) {
            throw ValidationException::withMessages(["overrides.$index.value" => 'The value does not match the selected configurable field.']);
        }
    }
}
