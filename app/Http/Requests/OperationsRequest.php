<?php

namespace App\Http\Requests;

use App\Services\Operations\Timeframe;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class OperationsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'timeframe' => ['sometimes', 'integer', Rule::enum(Timeframe::class)],
        ];
    }

    public function timeframe(): Timeframe
    {
        return Timeframe::from($this->validated('timeframe', Timeframe::OneHour->value));
    }
}
