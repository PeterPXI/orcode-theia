<?php

namespace Database\Factories;

use App\Enums\InstitutionConfigRevisionStatus;
use App\Models\CurriculumAdoptionRevision;
use App\Models\InstitutionConfigRevision;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<InstitutionConfigRevision>
 */
class InstitutionConfigRevisionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'curriculum_adoption_revision_id' => CurriculumAdoptionRevision::factory(),
            'parent_revision_id' => null,
            'revision_number' => 1,
            'status' => InstitutionConfigRevisionStatus::Draft,
            'settings' => [],
            'created_by' => null,
            'activated_by' => null,
            'activated_at' => null,
        ];
    }
}
