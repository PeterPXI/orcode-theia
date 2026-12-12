<?php

namespace App\Http\Requests;

use App\Services\CurriculumAdministrationService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AdoptCurriculumVersionRequest extends FormRequest
{
    public function authorize(): bool
    {
        if (! $this->user() || ! $this->route('organization')) {
            return false;
        }

        app(CurriculumAdministrationService::class)->requireManagedInstitution(
            $this->user(),
            $this->route('organization'),
        );

        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'curriculum_version_id' => ['required', 'integer', Rule::exists('curriculum_versions', 'id')],
            'label' => [
                'required', 'string', 'max:255',
                Rule::unique('curriculum_adoptions', 'label')->where('organization_id', $this->route('organization')?->getKey()),
            ],
        ];
    }
}
