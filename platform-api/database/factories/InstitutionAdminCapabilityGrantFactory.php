<?php

namespace Database\Factories;

use App\Models\Capability;
use App\Models\InstitutionAdminCapabilityGrant;
use App\Models\OrganizationMembership;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<InstitutionAdminCapabilityGrant>
 */
class InstitutionAdminCapabilityGrantFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'organization_membership_id' => OrganizationMembership::factory(),
            'capability_id' => Capability::factory(),
            'granted_by' => User::factory(),
            'revoked_by' => null,
            'granted_at' => now(),
            'revoked_at' => null,
        ];
    }
}
