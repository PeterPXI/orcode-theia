<?php

namespace App\Http\Requests;

use App\Services\PlatformAuthorizationService;
use Illuminate\Foundation\Http\FormRequest;

class StoreOrganizationRequest extends FormRequest
{
    public function authorize(): bool
    {
        if (! $this->user()) {
            return false;
        }

        app(PlatformAuthorizationService::class)->requireSuperAdmin($this->user());

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:120', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', 'unique:organizations,slug'],
            'settings' => ['sometimes', 'nullable', 'array'],
        ];
    }
}
