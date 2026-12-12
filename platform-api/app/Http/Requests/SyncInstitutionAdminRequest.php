<?php

namespace App\Http\Requests;

use App\Services\PlatformAuthorizationService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SyncInstitutionAdminRequest extends FormRequest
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
            'capabilities' => ['required', 'array', 'max:100'],
            'capabilities.*' => ['required', 'string', 'distinct:strict', Rule::exists('capabilities', 'code')],
        ];
    }
}
