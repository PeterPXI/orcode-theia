<?php

namespace Database\Factories;

use App\Models\Capability;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Capability>
 */
class CapabilityFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'code' => Str::snake(fake()->unique()->words(2, true)),
            'scope' => 'institution',
            'name' => fake()->sentence(3),
            'description' => fake()->sentence(),
        ];
    }
}
