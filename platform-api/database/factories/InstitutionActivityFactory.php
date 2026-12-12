<?php

namespace Database\Factories;

use App\Models\InstitutionActivity;
use App\Models\InstitutionConfigRevision;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<InstitutionActivity>
 */
class InstitutionActivityFactory extends Factory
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
            'stable_key' => (string) Str::uuid(),
            'kind' => 'workshop',
            'position' => 0,
            'title' => fake()->sentence(4),
            'content' => [],
            'created_by' => null,
        ];
    }
}
