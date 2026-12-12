<?php

namespace App\Console\Commands;

use App\Enums\CurriculumActivityKind;
use App\Models\GlobalCurriculum;
use App\Models\User;
use App\Services\CurriculumAdministrationService;
use Illuminate\Console\Command;
use JsonException;
use Symfony\Component\Process\Process;
use Throwable;

class ImportGlobalCurriculum extends Command
{
    protected $signature = 'orcode:curriculum:import {source} {--actor=} {--english=} {--without-english} {--dry-run}';

    protected $description = 'Import a legacy curriculum JSON file as an unpublished ORCODE draft';

    public function handle(CurriculumAdministrationService $curricula): int
    {
        $sourcePath = realpath((string) $this->argument('source'));

        if (! $sourcePath || ! is_file($sourcePath) || ! is_readable($sourcePath)) {
            $this->error('The source file does not exist or cannot be read.');

            return self::FAILURE;
        }

        $source = file_get_contents($sourcePath);

        if ($source === false) {
            $this->error('The source file could not be read.');

            return self::FAILURE;
        }

        try {
            $legacy = json_decode($source, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            $this->error('The source is not valid JSON: '.$exception->getMessage());

            return self::FAILURE;
        }

        if (! is_array($legacy) || ! is_string($legacy['id'] ?? null) || ! is_string($legacy['title'] ?? null) || ! is_array($legacy['workshops'] ?? null)) {
            $this->error('The source is missing the required curriculum identity, title, or workshop list.');

            return self::FAILURE;
        }

        if ($this->option('english') && $this->option('without-english')) {
            $this->error('Choose either --english or --without-english, not both.');

            return self::FAILURE;
        }

        try {
            $englishPath = $this->englishSourcePath($sourcePath);
            $english = $englishPath ? $this->readEnglishTranslation($englishPath) : null;
        } catch (Throwable $exception) {
            $this->error('The English translation could not be read safely: '.$exception->getMessage());

            return self::FAILURE;
        }

        $sourceChecksums = ['ar' => hash('sha256', $source)];

        if ($englishPath) {
            $englishSource = file_get_contents($englishPath);

            if ($englishSource === false) {
                $this->error('The English translation source could not be read.');

                return self::FAILURE;
            }

            $sourceChecksums['en'] = hash('sha256', $englishSource);
        }

        $sourceChecksum = hash('sha256', json_encode($sourceChecksums, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

        try {
            $payload = $this->mapCurriculum($legacy, $sourceChecksum, $sourceChecksums, $english);
        } catch (Throwable $exception) {
            $this->error('The source could not be mapped safely: '.$exception->getMessage());

            return self::FAILURE;
        }

        $this->info('Curriculum: '.$payload['title']);
        $this->line('Workshops: '.count($legacy['workshops']));
        $this->line('Tasks: '.count(array_filter($payload['activities'], fn ($activity) => $activity['kind'] === CurriculumActivityKind::Task->value)));
        $this->line('Activities: '.count($payload['activities']));
        $this->line('Languages: '.implode(', ', $payload['metadata']['import_languages']));
        $this->line('Source SHA-256: '.$payload['source_checksum']);

        if ($this->option('dry-run')) {
            $this->comment('Dry run complete. No database changes were made.');

            return self::SUCCESS;
        }

        $actorEmail = strtolower(trim((string) $this->option('actor')));

        if ($actorEmail === '') {
            $this->error('Provide --actor with the email address of an active ORCODE Super Admin.');

            return self::FAILURE;
        }

        $actor = User::query()->where('email', $actorEmail)->first();

        if (! $actor || ! $actor->platformSuperAdminAppointments()->whereNull('revoked_at')->exists()) {
            $this->error('The actor must be an existing active ORCODE Super Admin.');

            return self::FAILURE;
        }

        $curricula->requirePlatformSuperAdmin($actor);

        $existingCurriculum = GlobalCurriculum::query()->where('code', $payload['code'])->first();

        if ($existingCurriculum?->versions()->where('source_checksum', $payload['source_checksum'])->exists()) {
            $this->info('This exact source revision is already imported; no changes were made.');

            return self::SUCCESS;
        }

        try {
            $draft = $existingCurriculum
                ? $curricula->createGlobalVersionDraft($actor, $existingCurriculum, $payload)
                : $curricula->createGlobalDraft($actor, $payload);
        } catch (Throwable $exception) {
            $this->error('Import failed; its database transaction was rolled back: '.$exception->getMessage());

            return self::FAILURE;
        }

        $this->info('Imported as unpublished draft version '.$draft->version_label.'. Review and reconcile it before publishing.');

        return self::SUCCESS;
    }

    /** @param array<string, mixed> $legacy
     * @return array<string, mixed>
     */
    private function mapCurriculum(array $legacy, string $checksum, array $sourceChecksums, ?array $english): array
    {
        $code = strtolower(trim(preg_replace('/[^a-zA-Z0-9._-]+/', '-', $legacy['id']) ?? ''));

        if ($code === '') {
            throw new \InvalidArgumentException('The curriculum id cannot produce a stable code.');
        }

        $number = is_scalar($legacy['number'] ?? null) ? (string) $legacy['number'] : '1';
        $versionLabel = 'legacy-'.$number.'-'.substr($checksum, 0, 16);
        $english = $english ? $this->validateEnglishTranslation($legacy, $english) : null;
        $activities = [[
            'stable_key' => 'program-'.$code,
            'kind' => CurriculumActivityKind::Program->value,
            'title' => $legacy['title'],
            'position' => 0,
            'content' => [
                'description' => $legacy['description'] ?? null,
                'source_language' => 'ar',
                'source_technology_label' => $legacy['language'] ?? null,
                'safety_notes' => $legacy['safetyNotes'] ?? [],
                'source_file' => basename((string) $this->argument('source')),
                'source_checksum' => $checksum,
                ...($english ? ['translations' => ['en' => [
                    'description' => $english['description'],
                    'safety_notes' => $english['safetyNotes'],
                    'translation_review_status' => 'unreviewed',
                ]]] : []),
            ],
        ]];

        foreach (array_values($legacy['workshops']) as $workshopIndex => $workshop) {
            if (! is_array($workshop) || ! is_scalar($workshop['id'] ?? null) || ! is_string($workshop['title'] ?? null)) {
                throw new \InvalidArgumentException('Every workshop needs an id and title.');
            }

            $workshopKey = 'workshop-'.$this->stablePart((string) $workshop['id']);
            $englishWorkshop = $english['workshops'][(string) $workshop['id']] ?? null;
            $activities[] = [
                'stable_key' => $workshopKey,
                'parent_stable_key' => 'program-'.$code,
                'kind' => CurriculumActivityKind::Workshop->value,
                'position' => $workshopIndex,
                'title' => $workshop['title'],
                'content' => [
                    'session_title' => $workshop['sessionTitle'] ?? null,
                    'duration' => $workshop['duration'] ?? null,
                    'skills' => $workshop['skills'] ?? [],
                    ...($englishWorkshop ? ['translations' => ['en' => [
                        'session_title' => $englishWorkshop['sessionTitle'],
                        'duration' => $englishWorkshop['duration'],
                        'skills' => $englishWorkshop['skills'],
                        'translation_review_status' => 'unreviewed',
                    ]]] : []),
                ],
            ];

            foreach (array_values($workshop['tasks'] ?? []) as $taskIndex => $task) {
                if (! is_array($task) || ! is_scalar($task['id'] ?? null) || ! is_string($task['title'] ?? null)) {
                    throw new \InvalidArgumentException('Every task needs an id and title.');
                }

                $snippets = $task['snippets'] ?? [];
                $englishTask = $englishWorkshop['tasks'][(string) $task['id']] ?? null;

                if (! is_array($snippets)) {
                    throw new \InvalidArgumentException('Task snippets must be a list.');
                }

                $activities[] = [
                    'stable_key' => $workshopKey.'-task-'.$this->stablePart((string) $task['id']),
                    'parent_stable_key' => $workshopKey,
                    'kind' => CurriculumActivityKind::Task->value,
                    'position' => $taskIndex,
                    'title' => $task['title'],
                    'content' => [
                        'required' => $task['required'] ?? null,
                        'explanation' => $task['explanation'] ?? null,
                        'snippets' => array_values($snippets),
                        'source_review_status' => 'unreviewed',
                        ...($englishTask ? ['translations' => ['en' => [
                            'required' => $englishTask['required'],
                            'explanation' => $englishTask['explanation'],
                            'translation_review_status' => 'unreviewed',
                        ]]] : []),
                    ],
                ];
            }
        }

        if (count($activities) > 500) {
            throw new \InvalidArgumentException('The source exceeds the 500-activity draft import limit.');
        }

        return [
            'code' => $code,
            'title' => $legacy['title'],
            'subject' => $legacy['language'] ?? 'Programming',
            'language' => 'ar',
            'metadata' => [
                'import_source' => basename((string) $this->argument('source')),
                'source_language' => 'ar',
                'source_checksum' => $checksum,
                'source_checksums' => $sourceChecksums,
                'import_languages' => $english ? ['ar', 'en'] : ['ar'],
            ],
            'version_label' => $versionLabel,
            'source_checksum' => $checksum,
            'change_summary' => 'Imported as an unpublished draft from '.basename((string) $this->argument('source')).'. Reconcile content and safety before publication.',
            'activities' => $activities,
        ];
    }

    private function englishSourcePath(string $sourcePath): ?string
    {
        if ($this->option('without-english')) {
            return null;
        }

        $requestedPath = trim((string) $this->option('english'));

        if ($requestedPath !== '') {
            $englishPath = realpath($requestedPath);

            if (! $englishPath || ! is_file($englishPath) || ! is_readable($englishPath)) {
                throw new \InvalidArgumentException('The supplied English translation file does not exist or cannot be read.');
            }

            return $englishPath;
        }

        $automaticPath = preg_replace('/\.json$/i', '.en.ts', $sourcePath);

        return $automaticPath && is_file($automaticPath) && is_readable($automaticPath) ? $automaticPath : null;
    }

    /** @return array<string, mixed> */
    private function readEnglishTranslation(string $path): array
    {
        $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));

        if ($extension === 'json') {
            $decoded = json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        } elseif ($extension === 'ts') {
            $helperPath = realpath(base_path('../scripts/parse-legacy-curriculum-translation.mjs'));

            if (! $helperPath) {
                throw new \RuntimeException('The static TypeScript translation parser is missing.');
            }

            $process = new Process(['node', $helperPath, $path], base_path('..'));
            $process->setTimeout(30);
            $process->run();

            if (! $process->isSuccessful()) {
                throw new \RuntimeException(trim($process->getErrorOutput()) ?: 'The TypeScript translation parser failed.');
            }

            $decoded = json_decode($process->getOutput(), true, 512, JSON_THROW_ON_ERROR);
        } else {
            throw new \InvalidArgumentException('The English translation file must use .json or .ts format.');
        }

        if (! is_array($decoded)) {
            throw new \InvalidArgumentException('The English translation must contain a static object.');
        }

        return $decoded;
    }

    /** @param array<string, mixed> $legacy
     * @param  array<string, mixed>  $english
     * @return array<string, mixed>
     */
    private function validateEnglishTranslation(array $legacy, array $english): array
    {
        if (! is_string($english['description'] ?? null)
            || ! is_array($english['safetyNotes'] ?? null)
            || ! is_array($english['workshops'] ?? null)
            || count($english['workshops']) !== count($legacy['workshops'])) {
            throw new \InvalidArgumentException('The English translation must include a description, safety notes, and every source workshop.');
        }

        foreach ($english['safetyNotes'] as $note) {
            if (! is_string($note) || trim($note) === '') {
                throw new \InvalidArgumentException('Every English safety note must be non-empty text.');
            }
        }

        foreach ($legacy['workshops'] as $workshop) {
            $workshopId = (string) ($workshop['id'] ?? '');
            $englishWorkshop = $english['workshops'][$workshopId] ?? null;

            if (! is_array($englishWorkshop)
                || ! is_string($englishWorkshop['sessionTitle'] ?? null)
                || ! is_string($englishWorkshop['duration'] ?? null)
                || ! is_array($englishWorkshop['skills'] ?? null)
                || ! is_array($englishWorkshop['tasks'] ?? null)
                || count($englishWorkshop['tasks']) !== count($workshop['tasks'] ?? [])) {
                throw new \InvalidArgumentException("The English translation does not match workshop {$workshopId}.");
            }

            foreach ($englishWorkshop['skills'] as $skill) {
                if (! is_string($skill) || trim($skill) === '') {
                    throw new \InvalidArgumentException("Workshop {$workshopId} has an invalid English skill.");
                }
            }

            foreach ($workshop['tasks'] ?? [] as $task) {
                $taskId = (string) ($task['id'] ?? '');
                $englishTask = $englishWorkshop['tasks'][$taskId] ?? null;

                if (! is_array($englishTask)
                    || ! is_string($englishTask['required'] ?? null)
                    || trim($englishTask['required']) === ''
                    || ! is_string($englishTask['explanation'] ?? null)
                    || trim($englishTask['explanation']) === '') {
                    throw new \InvalidArgumentException("The English translation does not match task {$workshopId}/{$taskId}.");
                }
            }
        }

        return $english;
    }

    private function stablePart(string $value): string
    {
        $stable = strtolower(trim(preg_replace('/[^a-zA-Z0-9_-]+/', '-', $value) ?? ''));

        if ($stable === '') {
            throw new \InvalidArgumentException('A source activity id cannot produce a stable key.');
        }

        return $stable;
    }
}
