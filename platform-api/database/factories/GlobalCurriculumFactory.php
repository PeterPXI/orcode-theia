<?php

namespace Database\Factories;

use App\Enums\GlobalCurriculumStatus;
use App\Models\GlobalCurriculum;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<GlobalCurriculum>
 */
class GlobalCurriculumFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'code' => Str::upper(Str::random(5)),
            'title' => fake()->sentence(4),
            'subject' => fake()->word(),
            'language' => 'en',
            'status' => GlobalCurriculumStatus::Draft,
            'metadata' => [],
            'created_by' => null,
        ];
    }
}
