<?php

namespace App\Http\Requests;

use App\Enums\CurriculumActivityKind;
use App\Services\PlatformAuthorizationService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreGlobalCurriculumRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:64', 'regex:/^[a-z0-9][a-z0-9._-]*$/', 'unique:global_curricula,code'],
            'title' => ['required', 'string', 'max:255'],
            'subject' => ['required', 'string', 'max:255'],
            'language' => ['required', 'string', 'max:12'],
            'metadata' => ['sometimes', 'nullable', 'array'],
            'version_label' => ['required', 'string', 'max:64'],
            'change_summary' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'activities' => ['required', 'array', 'min:1', 'max:500'],
            'activities.*.stable_key' => ['required', 'string', 'max:128', 'distinct:strict'],
            'activities.*.parent_stable_key' => ['sometimes', 'nullable', 'string', 'max:128'],
            'activities.*.kind' => ['required', Rule::enum(CurriculumActivityKind::class)],
            'activities.*.position' => ['sometimes', 'integer', 'min:0'],
            'activities.*.title' => ['required', 'string', 'max:255'],
            'activities.*.content' => ['sometimes', 'nullable', 'array'],
        ];
    }
}
