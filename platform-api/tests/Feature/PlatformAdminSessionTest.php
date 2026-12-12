<?php

namespace Tests\Feature;

use App\Models\PlatformSuperAdmin;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PlatformAdminSessionTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_is_sent_to_the_platform_admin_login(): void
    {
        $this->get('/platform-admin/student-codes')
            ->assertRedirect(route('platform-admin.login'));
    }

    public function test_ordinary_user_credentials_cannot_start_a_platform_admin_session(): void
    {
        $user = User::factory()->create(['password' => 'a-valid-password']);

        $this->post('/platform-admin/login', [
            'email' => $user->email,
            'password' => 'a-valid-password',
        ])->assertRedirect(route('platform-admin.login'))
            ->assertSessionHasErrors('email');

        $this->assertGuest('web');
        $this->actingAs($user, 'web')->get('/platform-admin/student-codes')->assertForbidden();
    }

    public function test_active_super_admin_can_sign_in_and_open_the_code_management_screen(): void
    {
        $user = User::factory()->create(['password' => 'a-valid-password']);
        PlatformSuperAdmin::factory()->create(['user_id' => $user->getKey()]);

        $this->post('/platform-admin/login', [
            'email' => $user->email,
            'password' => 'a-valid-password',
        ])->assertRedirect(route('platform-admin.student-codes'));

        $this->assertAuthenticatedAs($user, 'web');
        $this->get('/platform-admin/student-codes')
            ->assertOk()
            ->assertSee('أكواد دخول الطلاب')
            ->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_non_loopback_peers_cannot_access_the_local_application(): void
    {
        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.40'])
            ->get('/platform-admin/login')
            ->assertForbidden();

        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.40'])
            ->postJson('/api/v1/student-access-codes/redeem', ['code' => 'ORC-invalid'])
            ->assertForbidden();

    }
}
