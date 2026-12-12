<?php

namespace Tests\Feature;

use App\Enums\CurriculumVersionStatus;
use App\Models\CurriculumActivityVersion;
use App\Models\CurriculumVersion;
use App\Models\GlobalCurriculum;
use App\Models\InstitutionConfigRevision;
use App\Models\Organization;
use App\Models\PlatformSuperAdmin;
use App\Models\User;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CurriculumAdministrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_super_admin_can_publish_an_immutable_global_curriculum_version(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $draft = $this->authenticateAs($superAdmin)->postJson('/api/v1/platform/curricula', $this->curriculumPayload());

        $draft->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.version.status', 'draft')
            ->assertJsonPath('data.version.activities.1.parent_id', $draft->json('data.version.activities.0.id'));

        $curriculumId = $draft->json('data.id');
        $versionId = $draft->json('data.version.id');

        $this->postJson("/api/v1/platform/curriculum-versions/$versionId/publish")
            ->assertOk()
            ->assertJsonPath('data.status', 'published');

        $this->assertDatabaseHas('global_curricula', ['id' => $curriculumId, 'status' => 'active']);

        $activityVersion = CurriculumActivityVersion::query()->where('curriculum_version_id', $versionId)->firstOrFail();
        $activityVersion->title = 'Tampered after publish';

        $this->expectException(DomainException::class);
        $activityVersion->save();
    }

    public function test_super_admin_manages_institution_curriculum_with_pinned_configuration_revisions(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $publishedVersionId = $this->createPublishedCurriculum($superAdmin);
        $organization = Organization::factory()->create();

        $this->authenticateAs($superAdmin)
            ->getJson("/api/v1/platform/institutions/$organization->id/curricula")
            ->assertOk()
            ->assertJsonPath('data.0.versions.0.id', $publishedVersionId);

        $adoptionResponse = $this->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions", [
            'curriculum_version_id' => $publishedVersionId,
            'label' => 'Workshop delivery 2026',
        ]);

        $adoptionResponse->assertCreated()
            ->assertJsonPath('data.adoption_revision.curriculum_version.id', $publishedVersionId)
            ->assertJsonPath('data.configuration_revision.status', 'active');

        $adoptionId = $adoptionResponse->json('data.id');
        $activeConfigId = $adoptionResponse->json('data.configuration_revision.id');

        $draftResponse = $this->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions/$adoptionId/configuration-revisions", [
            'overrides' => [
                ['stable_key' => 'lesson-introduction', 'field' => 'title', 'value' => 'Introduction at this academy'],
                ['stable_key' => 'lesson-introduction', 'field' => 'enabled', 'value' => false],
            ],
        ]);

        $draftResponse->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.curriculum_version_id', $publishedVersionId)
            ->assertJsonFragment(['field' => 'title', 'value' => 'Introduction at this academy'])
            ->assertJsonFragment(['field' => 'enabled', 'value' => false]);

        $draftConfigId = $draftResponse->json('data.id');
        $this->assertSame('active', InstitutionConfigRevision::query()->findOrFail($activeConfigId)->status->value);

        $staleDraftResponse = $this->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions/$adoptionId/configuration-revisions", [
            'overrides' => [],
        ])->assertCreated();
        $staleDraftId = $staleDraftResponse->json('data.id');

        $this->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions/$adoptionId/configuration-revisions/$draftConfigId/activate")
            ->assertOk()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.curriculum_version_id', $publishedVersionId);

        $this->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions/$adoptionId/configuration-revisions/$staleDraftId/activate")
            ->assertConflict();

        $this->assertSame('superseded', InstitutionConfigRevision::query()->findOrFail($activeConfigId)->status->value);
        $this->assertSame(CurriculumVersionStatus::Published, CurriculumVersion::query()->findOrFail($publishedVersionId)->status);
        $this->assertDatabaseHas('institution_curriculum_overrides', [
            'institution_config_revision_id' => $draftConfigId,
            'field_code' => 'enabled',
        ]);
    }

    public function test_only_super_admin_can_manage_institution_curricula_and_old_institution_routes_are_disabled(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $publishedVersionId = $this->createPublishedCurriculum($superAdmin);
        $organization = Organization::factory()->create();
        $ordinaryUser = User::factory()->create();

        $this->authenticateAs($ordinaryUser)
            ->getJson("/api/v1/platform/institutions/$organization->id/curricula")
            ->assertForbidden();
        $this->authenticateAs($ordinaryUser)
            ->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions", [
                'curriculum_version_id' => $publishedVersionId,
                'label' => 'Unauthorized',
            ])
            ->assertForbidden();
        $this->authenticateAs($superAdmin)
            ->postJson("/api/v1/institutions/$organization->id/curriculum-adoptions", [
                'curriculum_version_id' => $publishedVersionId,
                'label' => 'Old institution route',
            ])
            ->assertNotFound();

        $adoptionResponse = $this->authenticateAs($superAdmin)->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions", [
            'curriculum_version_id' => $publishedVersionId,
            'label' => 'Default',
        ])->assertCreated();

        $this->assertSame($organization->getKey(), $adoptionResponse->json('data.organization_id'));
    }

    public function test_publishing_a_later_global_release_does_not_change_an_existing_institution_adoption(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $firstVersionId = $this->createPublishedCurriculum($superAdmin);
        $firstVersion = CurriculumVersion::query()->findOrFail($firstVersionId);
        $lessonId = $firstVersion->activityVersions()->whereHas('activity', fn ($query) => $query->where('stable_key', 'lesson-introduction'))->value('curriculum_activity_id');
        $organization = Organization::factory()->create();

        $adoption = $this->authenticateAs($superAdmin)->postJson("/api/v1/platform/institutions/$organization->id/curriculum-adoptions", [
            'curriculum_version_id' => $firstVersionId,
            'label' => 'Original program release',
        ])->assertCreated();
        $adoptionRevisionId = $adoption->json('data.adoption_revision.id');

        $payload = $this->curriculumPayload();
        $payload['title'] = 'WE Introduction to Programming Revised';
        $payload['version_label'] = '2026.2';
        $payload['change_summary'] = 'Clarified the first lesson.';
        $payload['activities'][1]['title'] = 'Revised Introduction to Programming';

        $secondDraft = $this->authenticateAs($superAdmin)
            ->postJson('/api/v1/platform/curricula/'.$firstVersion->global_curriculum_id.'/versions', $payload)
            ->assertCreated();
        $secondVersionId = $secondDraft->json('data.id');

        $this->assertSame($lessonId, $secondDraft->json('data.activities.1.id'));
        $this->postJson("/api/v1/platform/curriculum-versions/$secondVersionId/publish")->assertOk();

        $this->assertDatabaseHas('curriculum_adoption_revisions', [
            'id' => $adoptionRevisionId,
            'curriculum_version_id' => $firstVersionId,
            'status' => 'active',
        ]);
        $this->assertSame('Introduction to Programming', $firstVersion->activityVersions()->where('curriculum_activity_id', $lessonId)->value('title'));
        $this->assertSame('Revised Introduction to Programming', CurriculumVersion::query()->findOrFail($secondVersionId)->activityVersions()->where('curriculum_activity_id', $lessonId)->value('title'));
    }

    public function test_non_super_admin_cannot_create_global_curricula_even_with_invalid_input(): void
    {
        $this->authenticateAs(User::factory()->create())
            ->postJson('/api/v1/platform/curricula', [])
            ->assertForbidden();

        $this->assertDatabaseCount('global_curricula', 0);
    }

    public function test_desktop_user_can_issue_use_and_revoke_a_limited_lifetime_token(): void
    {
        $user = User::factory()->create(['password' => 'safe-test-password']);

        $tokenResponse = $this->postJson('/api/v1/auth/tokens', [
            'email' => $user->email,
            'password' => 'safe-test-password',
            'device_name' => 'ORCODE Desktop',
        ])->assertCreated()
            ->assertJsonPath('data.user.id', $user->getKey());

        $this->assertStringContainsString('no-store', $tokenResponse->headers->get('Cache-Control'));
        $this->assertTrue(Str::isUuid($tokenResponse->headers->get('X-Request-Id')));

        $token = $tokenResponse->json('data.token');
        $this->assertNotEmpty($token);
        $this->assertNotNull($tokenResponse->json('data.expires_at'));

        $this->withToken($token)->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.email', $user->email);

        $this->withToken($token)->deleteJson('/api/v1/auth/tokens/current')->assertNoContent();
        Auth::forgetGuards();
        $this->withToken($token)->getJson('/api/v1/me')->assertUnauthorized();
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_invalid_credentials_do_not_issue_a_token_or_reveal_account_existence(): void
    {
        $user = User::factory()->create(['password' => 'correct-password']);

        $this->postJson('/api/v1/auth/tokens', [
            'email' => $user->email,
            'password' => 'incorrect-password',
            'device_name' => 'ORCODE Desktop',
        ])->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated')
            ->assertJsonPath('error.message', 'The provided credentials are invalid.');

        $this->postJson('/api/v1/auth/tokens', [
            'email' => 'missing@example.test',
            'password' => 'incorrect-password',
            'device_name' => 'ORCODE Desktop',
        ])->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated')
            ->assertJsonPath('error.message', 'The provided credentials are invalid.');

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_api_errors_use_a_stable_envelope_and_server_generated_request_id(): void
    {
        $unauthenticated = $this->getJson('/api/v1/me', ['X-Request-Id' => 'client-supplied-value'])
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated')
            ->assertJsonPath('meta.request_id', fn ($value) => is_string($value) && Str::isUuid($value));

        $requestId = $unauthenticated->headers->get('X-Request-Id');
        $this->assertTrue(Str::isUuid($requestId));
        $this->assertNotSame('client-supplied-value', $requestId);
        $this->assertSame($requestId, $unauthenticated->json('meta.request_id'));

        $validation = $this->postJson('/api/v1/auth/tokens', [])->assertUnprocessable()
            ->assertJsonPath('error.code', 'validation_failed')
            ->assertJsonPath('meta.request_id', fn ($value) => is_string($value) && Str::isUuid($value));
        $this->assertArrayHasKey('email', $validation->json('error.details.fields'));
        $this->assertNotSame($requestId, $validation->headers->get('X-Request-Id'));
    }

    public function test_institution_admin_and_invitation_routes_are_not_part_of_the_local_product(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $organization = Organization::factory()->create();
        $base = "/api/v1/platform/institutions/$organization->id";

        $this->authenticateAs($superAdmin)->getJson("$base/administrators")->assertNotFound();
        $this->postJson("$base/administrator-invitations", [
            'email' => 'admin@example.test',
            'capabilities' => ['curricula.view'],
        ])->assertNotFound();
        $this->postJson('/api/v1/auth/invitations/accept', [])->assertNotFound();
        $this->get('/accept-invitation')->assertNotFound();
        $this->assertDatabaseCount('institution_admin_invitations', 0);
    }

    public function test_initial_super_admin_can_only_be_bootstrapped_once_and_uses_hidden_password_prompts(): void
    {
        $this->artisan('orcode:bootstrap-super-admin', [
            'name' => 'First ORCODE Admin',
            'email' => 'first-admin@example.test',
        ])->expectsQuestion('Set a password (minimum 12 characters)', 'a-secure-bootstrap-password')
            ->expectsQuestion('Confirm password', 'a-secure-bootstrap-password')
            ->assertExitCode(0);

        $user = User::query()->where('email', 'first-admin@example.test')->firstOrFail();
        $this->assertTrue($user->platformSuperAdminAppointments()->whereNull('revoked_at')->exists());
        $this->assertNotSame('a-secure-bootstrap-password', $user->password);

        $this->artisan('orcode:bootstrap-super-admin', [
            'name' => 'Second Admin',
            'email' => 'second-admin@example.test',
        ])->assertExitCode(1);

        $this->assertDatabaseCount('platform_super_admins', 1);
    }

    public function test_non_super_admin_cannot_create_an_institution(): void
    {
        $this->authenticateAs(User::factory()->create())
            ->postJson('/api/v1/platform/institutions', ['name' => 'Unauthorized', 'slug' => 'unauthorized'])
            ->assertForbidden();

        $this->assertDatabaseCount('organizations', 0);
    }

    public function test_legacy_curriculum_import_is_dry_runnable_idempotent_and_stays_unpublished(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $sourcePath = base_path('../orcode-learning/src/content/php-unit-1.json');
        $englishPath = str_replace('.json', '.en.ts', $sourcePath);
        $sourceChecksums = [
            'ar' => hash_file('sha256', $sourcePath),
            'en' => hash_file('sha256', $englishPath),
        ];
        $sourceChecksum = hash('sha256', json_encode($sourceChecksums, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

        $this->artisan('orcode:curriculum:import', [
            'source' => $sourcePath,
            '--dry-run' => true,
        ])->expectsOutputToContain('Languages: ar, en')->assertExitCode(0);

        $this->assertDatabaseCount('global_curricula', 0);

        $parameters = [
            'source' => $sourcePath,
            '--actor' => $superAdmin->email,
        ];

        $this->artisan('orcode:curriculum:import', $parameters)->assertExitCode(0);

        $curriculum = GlobalCurriculum::query()->where('code', 'php-unit-1')->firstOrFail();
        $version = CurriculumVersion::query()->where('global_curriculum_id', $curriculum->getKey())->firstOrFail();
        $this->assertSame('draft', $version->status->value);
        $this->assertNull($version->published_at);
        $this->assertSame($sourceChecksum, $version->source_checksum);
        $this->assertSame(['ar', 'en'], $curriculum->metadata['import_languages']);
        $this->assertSame($sourceChecksums, $curriculum->metadata['source_checksums']);
        $this->assertSame(29, $version->activityVersions()->count());

        $program = $version->activityVersions()->whereHas('activity', fn ($query) => $query->where('stable_key', 'program-php-unit-1'))->firstOrFail();
        $this->assertNotEmpty($program->content['safety_notes']);
        $this->assertSame('Learn PHP fundamentals, handle web forms, and connect to a MySQL database with MySQLi.', $program->content['translations']['en']['description']);
        $this->assertSame('unreviewed', $program->content['translations']['en']['translation_review_status']);

        $workshop = $version->activityVersions()->whereHas('activity', fn ($query) => $query->where('stable_key', 'workshop-1'))->firstOrFail();
        $this->assertSame('Environment Setup & PHP Basics', $workshop->content['translations']['en']['session_title']);

        $task = $version->activityVersions()->whereHas('activity', fn ($query) => $query->where('stable_key', 'workshop-1-task-1'))->firstOrFail();
        $this->assertSame('unreviewed', $task->content['source_review_status']);
        $this->assertSame('unreviewed', $task->content['translations']['en']['translation_review_status']);
        $this->assertSame('Prepare a local environment for running PHP and databases.', $task->content['translations']['en']['required']);
        $this->assertStringContainsString('ALTER USER', $task->content['snippets'][0]['content']);

        $this->artisan('orcode:curriculum:import', $parameters)->assertExitCode(0);
        $this->assertDatabaseCount('global_curricula', 1);
        $this->assertDatabaseCount('curriculum_versions', 1);
        $this->assertSame($sourceChecksums['ar'], hash_file('sha256', $sourcePath));
        $this->assertSame($sourceChecksums['en'], hash_file('sha256', $englishPath));
    }

    public function test_legacy_curriculum_import_rejects_an_english_translation_that_does_not_match_source_activities(): void
    {
        $sourcePath = base_path('../orcode-learning/src/content/php-unit-1.json');
        $invalidTranslationPath = sys_get_temp_dir().DIRECTORY_SEPARATOR.'orcode-en-'.bin2hex(random_bytes(8)).'.json';
        file_put_contents($invalidTranslationPath, json_encode([
            'description' => 'Incomplete translation',
            'safetyNotes' => [],
            'workshops' => [],
        ], JSON_THROW_ON_ERROR));

        try {
            $this->artisan('orcode:curriculum:import', [
                'source' => $sourcePath,
                '--english' => $invalidTranslationPath,
                '--dry-run' => true,
            ])->expectsOutputToContain('The source could not be mapped safely: The English translation must include a description, safety notes, and every source workshop.')
                ->assertExitCode(1);
        } finally {
            if (is_file($invalidTranslationPath)) {
                unlink($invalidTranslationPath);
            }
        }

        $this->assertDatabaseCount('global_curricula', 0);
    }

    public function test_invalid_activity_hierarchy_is_rejected_without_partial_curriculum_data(): void
    {
        $superAdmin = $this->makeSuperAdmin();
        $payload = $this->curriculumPayload();
        $payload['activities'][0]['parent_stable_key'] = 'lesson-introduction';
        $payload['activities'][1]['parent_stable_key'] = 'module-foundations';

        $this->authenticateAs($superAdmin)
            ->postJson('/api/v1/platform/curricula', $payload)
            ->assertUnprocessable();

        $this->assertDatabaseCount('global_curricula', 0);
        $this->assertDatabaseCount('curriculum_versions', 0);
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

    private function createPublishedCurriculum(User $superAdmin): int
    {
        $draft = $this->authenticateAs($superAdmin)->postJson('/api/v1/platform/curricula', $this->curriculumPayload())->assertCreated();
        $versionId = (int) $draft->json('data.version.id');

        $this->postJson("/api/v1/platform/curriculum-versions/$versionId/publish")->assertOk();

        return $versionId;
    }

    /** @return array<string, mixed> */
    private function curriculumPayload(): array
    {
        return [
            'code' => 'we-intro-programming',
            'title' => 'WE Introduction to Programming',
            'subject' => 'Programming',
            'language' => 'en',
            'version_label' => '2026.1',
            'change_summary' => 'Initial institutional release.',
            'activities' => [
                [
                    'stable_key' => 'module-foundations',
                    'kind' => 'module',
                    'title' => 'Programming Foundations',
                    'position' => 0,
                ],
                [
                    'stable_key' => 'lesson-introduction',
                    'parent_stable_key' => 'module-foundations',
                    'kind' => 'lesson',
                    'title' => 'Introduction to Programming',
                    'position' => 0,
                    'content' => ['objectives' => ['Understand sequence and instructions']],
                ],
            ],
        ];
    }
}
