<?php

namespace App\Services\Operations;

use Carbon\CarbonInterval;

enum Timeframe: int
{
    case FifteenMinutes = 15;
    case ThirtyMinutes = 30;
    case OneHour = 60;
    case SixHours = 360;
    case TwelveHours = 720;
    case OneDay = 1440;

    /** Pulse stores 60 points per supported interval. Use the smallest covering interval. */
    public function pulseInterval(): CarbonInterval
    {
        return CarbonInterval::minutes($this->bucketMinutes() * 60);
    }

    public function bucketMinutes(): int
    {
        return match ($this) {
            self::FifteenMinutes, self::ThirtyMinutes, self::OneHour => 1,
            self::SixHours => 6,
            self::TwelveHours, self::OneDay => 24,
        };
    }

    public function buckets(): int
    {
        return intdiv($this->value, $this->bucketMinutes());
    }
}
