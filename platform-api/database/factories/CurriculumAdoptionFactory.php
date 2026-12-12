<?php

namespace Database\Factories;

use App\Models\CurriculumAdoption;
use App\Models\GlobalCurriculum;
use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CurriculumAdoption>
 */
class CurriculumAdoptionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'organization_id' => Organization::factory(),
            'global_curriculum_id' => GlobalCurriculum::factory(),
            'label' => fake()->words(2, true),
            'status' => 'active',
            'created_by' => null,
        ];
    }
}
