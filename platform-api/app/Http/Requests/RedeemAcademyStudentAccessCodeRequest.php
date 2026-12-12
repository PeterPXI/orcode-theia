<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RedeemAcademyStudentAccessCodeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'size:28', 'regex:/^ORC-[A-HJ-NP-Z2-9]{24}$/i'],
        ];
    }
}
