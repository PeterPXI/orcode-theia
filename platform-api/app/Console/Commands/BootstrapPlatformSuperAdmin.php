<?php

namespace App\Console\Commands;

use App\Models\PlatformSuperAdmin;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class BootstrapPlatformSuperAdmin extends Command
{
    protected $signature = 'orcode:bootstrap-super-admin {name} {email}';

    protected $description = 'Create the first ORCODE Super Admin through the local console';

    public function handle(): int
    {
        if (PlatformSuperAdmin::query()->whereNull('revoked_at')->exists()) {
            $this->error('An active ORCODE Super Admin already exists.');

            return self::FAILURE;
        }

        $email = strtolower(trim((string) $this->argument('email')));

        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Enter a valid email address.');

            return self::FAILURE;
        }

        if (User::query()->where('email', $email)->exists()) {
            $this->error('This email already belongs to an account. The bootstrap command only creates the initial account.');

            return self::FAILURE;
        }

        $password = $this->secret('Set a password (minimum 12 characters)');

        if (! is_string($password) || mb_strlen($password) < 12) {
            $this->error('The password must contain at least 12 characters.');

            return self::FAILURE;
        }

        if (! hash_equals($password, (string) $this->secret('Confirm password'))) {
            $this->error('The password confirmation does not match.');

            return self::FAILURE;
        }

        DB::transaction(function () use ($email, $password): void {
            $user = User::query()->create([
                'name' => trim((string) $this->argument('name')),
                'email' => $email,
                'password' => $password,
            ]);

            $user->forceFill(['email_verified_at' => now()])->save();

            $user->platformSuperAdminAppointments()->create(['appointed_at' => now()]);
        });

        $this->info('The first ORCODE Super Admin account has been created.');

        return self::SUCCESS;
    }
}
