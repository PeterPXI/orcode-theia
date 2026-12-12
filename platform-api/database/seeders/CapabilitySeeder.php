<?php

namespace Database\Seeders;

use App\Models\Capability;
use Illuminate\Database\Seeder;

class CapabilitySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $capabilities = [
            ['code' => 'curricula.view', 'scope' => 'institution', 'name' => 'View available curricula'],
            ['code' => 'curricula.adopt', 'scope' => 'institution', 'name' => 'Adopt published curricula'],
            ['code' => 'curricula.configure', 'scope' => 'institution', 'name' => 'Configure adopted curricula'],
            ['code' => 'members.manage', 'scope' => 'institution', 'name' => 'Manage institution memberships'],
            ['code' => 'classes.manage', 'scope' => 'institution', 'name' => 'Manage classes and groups'],
            ['code' => 'assignments.manage', 'scope' => 'institution', 'name' => 'Manage assignments'],
            ['code' => 'reports.view', 'scope' => 'institution', 'name' => 'View institution reports'],
            ['code' => 'curricula.publish', 'scope' => 'platform', 'name' => 'Publish global curricula'],
            ['code' => 'institutions.manage', 'scope' => 'platform', 'name' => 'Manage institutions and administrators'],
        ];

        foreach ($capabilities as $capability) {
            Capability::query()->updateOrCreate(
                ['code' => $capability['code']],
                ['scope' => $capability['scope'], 'name' => $capability['name']],
            );
        }
    }
}
