<?php

namespace Database\Factories;

use App\Models\CurriculumActivity;
use App\Models\GlobalCurriculum;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<CurriculumActivity>
 */
class CurriculumActivityFactory extends Factory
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
            'stable_key' => (string) Str::uuid(),
            'created_by' => null,
        ];
    }
}
