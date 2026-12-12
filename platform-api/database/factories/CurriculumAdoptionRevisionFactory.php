<?php

namespace Database\Factories;

use App\Enums\CurriculumAdoptionRevisionStatus;
use App\Models\CurriculumAdoption;
use App\Models\CurriculumAdoptionRevision;
use App\Models\CurriculumVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CurriculumAdoptionRevision>
 */
class CurriculumAdoptionRevisionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'curriculum_adoption_id' => CurriculumAdoption::factory(),
            'curriculum_version_id' => CurriculumVersion::factory(),
            'revision_number' => 1,
            'status' => CurriculumAdoptionRevisionStatus::Draft,
            'created_by' => null,
            'activated_by' => null,
            'activated_at' => null,
        ];
    }
}
