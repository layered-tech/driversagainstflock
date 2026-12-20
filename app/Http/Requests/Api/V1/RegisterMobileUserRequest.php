<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class RegisterMobileUserRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'app' => ['required', 'string', 'in:driversagainstflock,navigator'],
            'platform' => ['required', 'string', 'in:ios,android'],
            'token' => ['required', 'string', 'regex:/\Amobile_[a-f0-9]{64}\z/'],
        ];
    }

    /** @return array<string, mixed> */
    public function validationData(): array
    {
        return [...$this->only('app', 'platform'), 'token' => $this->bearerToken()];
    }
}
