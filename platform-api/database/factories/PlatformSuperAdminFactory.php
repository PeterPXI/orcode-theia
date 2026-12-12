<?php

namespace Database\Factories;

use App\Models\PlatformSuperAdmin;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PlatformSuperAdmin>
 */
class PlatformSuperAdminFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'appointed_by' => null,
            'revoked_by' => null,
            'appointed_at' => now(),
            'revoked_at' => null,
        ];
    }
}
