<?php

namespace Database\Factories;

use App\Enums\CurriculumVersionStatus;
use App\Models\CurriculumVersion;
use App\Models\GlobalCurriculum;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CurriculumVersion>
 */
class CurriculumVersionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'global_curriculum_id' => GlobalCurriculum::factory(),
            'version_label' => '1.0.0',
            'title' => fake()->sentence(3),
            'subject' => 'Programming',
            'language' => 'en',
            'status' => CurriculumVersionStatus::Draft,
            'source_checksum' => null,
            'change_summary' => null,
            'created_by' => null,
            'reviewed_by' => null,
            'published_by' => null,
            'published_at' => null,
        ];
    }
}
