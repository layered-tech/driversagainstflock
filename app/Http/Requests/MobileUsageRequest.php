<?php

namespace App\Http\Requests;

use App\Services\Operations\MobileUsage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class MobileUsageRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'date' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:'.MobileUsage::earliestDay(), 'before_or_equal:'.now('UTC')->toDateString()],
            'app' => ['sometimes', 'string', 'in:driversagainstflock,navigator'],
            'user_id' => ['sometimes', 'integer', 'min:1'],
            'service' => ['sometimes', 'string', Rule::in(MobileUsage::SERVICES)],
            'page' => ['sometimes', 'integer', 'min:1'],
        ];
    }
}
