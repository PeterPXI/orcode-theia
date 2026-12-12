<?php

namespace App\Http\Requests;

use App\Services\CurriculumAdministrationService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ReviseInstitutionCurriculumRequest extends FormRequest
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
            'overrides' => ['sometimes', 'array', 'max:500'],
            'overrides.*.stable_key' => ['required', 'string', 'max:128'],
            'overrides.*.field' => ['required', Rule::in(['title', 'description', 'position', 'enabled'])],
            'overrides.*.value' => ['present', 'nullable'],
        ];
    }

    /** @return array<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $seen = [];

            foreach ($this->input('overrides', []) as $index => $override) {
                if (! isset($override['stable_key'], $override['field'])) {
                    continue;
                }

                $key = $override['stable_key'].'|'.$override['field'];

                if (isset($seen[$key])) {
                    $validator->errors()->add("overrides.$index.field", 'Each activity field may be changed only once per request.');
                }

                $seen[$key] = true;
            }
        }];
    }
}
