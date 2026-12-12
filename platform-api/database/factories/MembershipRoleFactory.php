<?php

namespace Database\Factories;

use App\Enums\MembershipRoleCode;
use App\Models\MembershipRole;
use App\Models\OrganizationMembership;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<MembershipRole>
 */
class MembershipRoleFactory extends Factory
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
            'role_code' => MembershipRoleCode::Student,
            'assigned_by' => null,
            'revoked_by' => null,
            'assigned_at' => now(),
            'revoked_at' => null,
        ];
    }
}
