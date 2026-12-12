<?php

namespace Tests\Feature;

use App\Enums\CurriculumActivityKind;
use App\Enums\CurriculumAdoptionRevisionStatus;
use App\Enums\CurriculumVersionStatus;
use App\Enums\InstitutionConfigRevisionStatus;
use App\Models\AcademyStudentAccessCode;
use App\Models\CurriculumActivity;
use App\Models\CurriculumActivityVersion;
use App\Models\CurriculumAdoption;
use App\Models\CurriculumAdoptionRevision;
use App\Models\CurriculumVersion;
use App\Models\GlobalCurriculum;
use App\Models\InstitutionConfigRevision;
use App\Models\InstitutionCurriculumOverride;
use App\Models\Organization;
use App\Models\PlatformSuperAdmin;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AcademyStudentAccessCodeTest extends TestCase
{
    use RefreshDatabase;

    public function test_super_admin_issues_a_hashed_code_bound_to_exact_versions_and_student_can_redeem_it(): void
    {
        [$organization, $adoption, $configuration, $version, $taskActivity] = $this->academyContext();
        $superAdmin = $this->makeSuperAdmin();
        InstitutionCurriculumOverride::query()->create([
            'institution_config_revision_id' => $configuration->getKey(),
            'curriculum_activity_id' => $taskActivity->getKey(),
            'field_code' => 'title',
            'value' => ['value' => 'Academy-specific task title'],
        ]);

        $issued = $this->authenticateAs($superAdmin)
            ->postJson("/api/v1/platform/institutions/{$organization->id}/curriculum-adoptions/{$adoption->id}/student-access-codes")
            ->assertCreated()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.organization_id', $organization->getKey())
            ->assertJsonPath('data.curriculum_version_id', $version->getKey())
            ->assertJsonMissingPath('data.code_hash');

        $plainCode = $issued->json('data.code');
        $code = AcademyStudentAccessCode::query()->findOrFail($issued->json('data.id'));
        $this->assertMatchesRegularExpression('/^ORC-[A-HJ-NP-Z2-9]{24}$/', $plainCode);
        $this->assertSame(hash('sha256', $plainCode), $code->code_hash);
        $this->assertNotSame($plainCode, $code->code_hash);
        $this->assertSame((int) $configuration->getKey(), (int) $code->institution_config_revision_id);
        $this->assertDatabaseCount('organization_memberships', 0);
        $this->getJson("/api/v1/platform/institutions/{$organization->id}/curriculum-adoptions/{$adoption->id}/student-access-codes")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonMissingPath('data.0.code')
            ->assertJsonPath('data.0.student_code_id', $code->public_id);

        Auth::forgetGuards();
        $redeemed = $this->postJson('/api/v1/student-access-codes/redeem', ['code' => strtolower($plainCode)])
            ->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.student_code_id', $code->public_id)
            ->assertJsonPath('data.global_curriculum_id', $version->global_curriculum_id)
            ->assertJsonPath('data.curriculum_version_id', $version->getKey())
            ->assertJsonPath('data.configuration_revision_id', $configuration->getKey())
            ->assertJsonPath('data.curriculum.title', 'Academy Foundations')
            ->assertJsonPath('data.curriculum.description', 'Learn programming from verified academy content.')
            ->assertJsonPath('data.curriculum.workshops.0.sessionTitle', 'Start with the basics')
            ->assertJsonPath('data.curriculum.workshops.0.tasks.0.title', 'Academy-specific task title')
            ->assertJsonPath('data.curriculum.workshops.0.tasks.0.explanation', 'Work through the first verified lesson.')
            ->assertJsonMissing(['stable_key' => 'workshop-1-task-2']);

        $this->assertSame($adoption->getKey(), $redeemed->json('data.curriculum_adoption_id'));
        $this->assertSame('workshop-1-task-1', $redeemed->json('data.curriculum.workshops.0.tasks.0.stable_key'));
        $this->assertDatabaseCount('academy_student_access_codes', 1);
        $this->assertDatabaseMissing('academy_student_access_codes', ['code_hash' => $plainCode]);
    }

    public function test_only_super_admin_can_issue_or_revoke_and_a_revoked_code_cannot_be_redeemed(): void
    {
        [$organization, $adoption] = $this->academyContext();
        $nonAdmin = User::factory()->create();
        $base = "/api/v1/platform/institutions/{$organization->id}/curriculum-adoptions/{$adoption->id}/student-access-codes";

        $this->authenticateAs($nonAdmin)->postJson($base)->assertForbidden();
        $this->assertDatabaseCount('academy_student_access_codes', 0);

        $superAdmin = $this->makeSuperAdmin();
        $issued = $this->authenticateAs($superAdmin)->postJson($base)->assertCreated();
        $code = $issued->json('data.code');
        $studentCodeId = $issued->json('data.id');

        $this->deleteJson($base.'/'.$studentCodeId)
            ->assertNoContent();

        $this->assertDatabaseHas('academy_student_access_codes', [
            'id' => $studentCodeId,
            'revoked_by' => $superAdmin->getKey(),
        ]);
        Auth::forgetGuards();
        $this->postJson('/api/v1/student-access-codes/redeem', ['code' => $code])->assertNotFound();
        $this->assertDatabaseCount('academy_student_access_codes', 1);
    }

    public function test_institution_admin_cannot_issue_a_student_code_even_for_its_own_institution(): void
    {
        [$organization, $adoption] = $this->academyContext();
        $institutionAdmin = User::factory()->create();
        $this->authenticateAs($institutionAdmin)
            ->postJson("/api/v1/platform/institutions/{$organization->id}/curriculum-adoptions/{$adoption->id}/student-access-codes")
            ->assertForbidden();

        $this->assertDatabaseCount('academy_student_access_codes', 0);
    }

    public function test_super_admin_web_portal_uses_the_same_code_service_and_never_lists_the_plain_code(): void
    {
        [$organization, $adoption] = $this->academyContext();
        $superAdmin = $this->makeSuperAdmin();
        $base = "/platform-admin/institutions/{$organization->id}/curriculum-adoptions/{$adoption->id}/student-access-codes";

        $this->actingAs($superAdmin, 'web')
            ->get('/platform-admin/student-codes?adoption='.$adoption->id)
            ->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertSee('أكواد دخول الطلاب')
            ->assertSee('WE Basics');

        $issued = $this->postJson($base)->assertCreated()->assertHeader('Cache-Control', 'no-store, private');
        $plainCode = $issued->json('data.code');
        $codeId = $issued->json('data.id');

        $this->get('/platform-admin/student-codes?adoption='.$adoption->id)
            ->assertOk()
            ->assertSee('نشط')
            ->assertDontSee($plainCode);

        $this->deleteJson($base.'/'.$codeId)->assertNoContent();
        $this->get('/platform-admin/student-codes?adoption='.$adoption->id)
            ->assertOk()
            ->assertSee('ملغي');
    }

    public function test_redeem_rejects_malformed_codes_without_creating_accounts_or_progress_records(): void
    {
        $this->postJson('/api/v1/student-access-codes/redeem', ['code' => 'short-code'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'validation_failed');

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('organization_memberships', 0);
        $this->assertDatabaseCount('academy_student_access_codes', 0);
    }

    public function test_student_code_redemption_is_rate_limited(): void
    {
        $unknownCode = 'ORC-'.str_repeat('A', 24);
        for ($attempt = 0; $attempt < 6; $attempt++) {
            $this->postJson('/api/v1/student-access-codes/redeem', ['code' => $unknownCode])->assertNotFound();
        }

        $this->postJson('/api/v1/student-access-codes/redeem', ['code' => $unknownCode])->assertTooManyRequests();
        $this->assertDatabaseCount('academy_student_access_codes', 0);
    }

    /** @return array{Organization, CurriculumAdoption, InstitutionConfigRevision, CurriculumVersion, CurriculumActivity} */
    private function academyContext(): array
    {
        $organization = Organization::factory()->create();
        $global = GlobalCurriculum::factory()->create([
            'code' => 'we-basics',
            'title' => 'WE Basics',
            'status' => 'active',
        ]);
        $version = CurriculumVersion::factory()->create([
            'global_curriculum_id' => $global->getKey(),
            'version_label' => '2026.1',
            'title' => 'WE Basics',
            'status' => CurriculumVersionStatus::Draft,
        ]);

        $program = CurriculumActivity::factory()->create([
            'global_curriculum_id' => $global->getKey(),
            'stable_key' => 'program-we-basics',
        ]);
        CurriculumActivityVersion::factory()->create([
            'curriculum_version_id' => $version->getKey(),
            'curriculum_activity_id' => $program->getKey(),
            'parent_activity_id' => null,
            'kind' => CurriculumActivityKind::Program,
            'position' => 0,
            'title' => 'Academy Foundations',
            'content' => ['translations' => ['en' => [
                'description' => 'Learn programming from verified academy content.',
                'safety_notes' => ['Use a safe training environment.'],
            ]]],
        ]);

        $workshop = CurriculumActivity::factory()->create([
            'global_curriculum_id' => $global->getKey(),
            'stable_key' => 'workshop-1',
        ]);
        CurriculumActivityVersion::factory()->create([
            'curriculum_version_id' => $version->getKey(),
            'curriculum_activity_id' => $workshop->getKey(),
            'parent_activity_id' => $program->getKey(),
            'kind' => CurriculumActivityKind::Workshop,
            'position' => 0,
            'title' => 'Foundations',
            'content' => ['translations' => ['en' => ['session_title' => 'Start with the basics', 'duration' => '45 minutes', 'skills' => ['Reason about code.']]]],
        ]);

        $task = CurriculumActivity::factory()->create([
            'global_curriculum_id' => $global->getKey(),
            'stable_key' => 'workshop-1-task-1',
        ]);
        CurriculumActivityVersion::factory()->create([
            'curriculum_version_id' => $version->getKey(),
            'curriculum_activity_id' => $task->getKey(),
            'parent_activity_id' => $workshop->getKey(),
            'kind' => CurriculumActivityKind::Task,
            'position' => 0,
            'title' => 'First task',
            'content' => ['translations' => ['en' => ['required' => 'Read the lesson.', 'explanation' => 'Work through the first verified lesson.']], 'snippets' => []],
        ]);

        $hiddenTask = CurriculumActivity::factory()->create([
            'global_curriculum_id' => $global->getKey(),
            'stable_key' => 'workshop-1-task-2',
        ]);
        CurriculumActivityVersion::factory()->create([
            'curriculum_version_id' => $version->getKey(),
            'curriculum_activity_id' => $hiddenTask->getKey(),
            'parent_activity_id' => $workshop->getKey(),
            'kind' => CurriculumActivityKind::Task,
            'position' => 1,
            'title' => 'Disabled task',
            'content' => [],
        ]);

        $version->forceFill(['status' => CurriculumVersionStatus::Published, 'published_at' => now()])->save();
        $adoption = CurriculumAdoption::factory()->create([
            'organization_id' => $organization->getKey(),
            'global_curriculum_id' => $global->getKey(),
        ]);
        $adoptionRevision = CurriculumAdoptionRevision::factory()->create([
            'curriculum_adoption_id' => $adoption->getKey(),
            'curriculum_version_id' => $version->getKey(),
            'status' => CurriculumAdoptionRevisionStatus::Active,
            'revision_number' => 1,
        ]);
        $configuration = InstitutionConfigRevision::factory()->create([
            'curriculum_adoption_revision_id' => $adoptionRevision->getKey(),
            'status' => InstitutionConfigRevisionStatus::Active,
            'revision_number' => 1,
        ]);
        InstitutionCurriculumOverride::query()->create([
            'institution_config_revision_id' => $configuration->getKey(),
            'curriculum_activity_id' => $hiddenTask->getKey(),
            'field_code' => 'enabled',
            'value' => ['value' => false],
        ]);

        return [$organization, $adoption, $configuration, $version, $task];
    }

    private function makeSuperAdmin(): User
    {
        $user = User::factory()->create();
        PlatformSuperAdmin::factory()->create(['user_id' => $user->getKey()]);

        return $user;
    }

    private function authenticateAs(User $user): self
    {
        Sanctum::actingAs($user, ['desktop']);

        return $this;
    }
}
