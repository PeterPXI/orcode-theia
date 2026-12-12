<?php

namespace Database\Factories;

use App\Enums\CurriculumActivityKind;
use App\Models\CurriculumActivity;
use App\Models\CurriculumActivityVersion;
use App\Models\CurriculumVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CurriculumActivityVersion>
 */
class CurriculumActivityVersionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'curriculum_version_id' => CurriculumVersion::factory(),
            'curriculum_activity_id' => CurriculumActivity::factory(),
            'parent_activity_id' => null,
            'kind' => CurriculumActivityKind::Lesson,
            'position' => 0,
            'title' => fake()->sentence(4),
            'content' => [],
        ];
    }
}
