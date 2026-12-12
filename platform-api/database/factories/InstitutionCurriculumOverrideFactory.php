<?php

namespace Database\Factories;

use App\Models\CurriculumActivity;
use App\Models\InstitutionConfigRevision;
use App\Models\InstitutionCurriculumOverride;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<InstitutionCurriculumOverride>
 */
class InstitutionCurriculumOverrideFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'institution_config_revision_id' => InstitutionConfigRevision::factory(),
            'curriculum_activity_id' => CurriculumActivity::factory(),
            'field_code' => 'description',
            'value' => ['value' => fake()->sentence()],
            'created_by' => null,
        ];
    }
}
