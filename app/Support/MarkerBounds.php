<?php

namespace App\Support;

final readonly class MarkerBounds
{
    private const MILES_PER_DEGREE = 6371008.8 * M_PI / 180 / 1609.344;

    public function __construct(
        public float $west,
        public float $south,
        public float $east,
        public float $north,
    ) {}

    public function limitedTo(float $miles): self
    {
        $latitudeSpan = $miles / self::MILES_PER_DEGREE;
        $longitudeSpan = $latitudeSpan / cos(deg2rad(($this->south + $this->north) / 2));

        return $this->inset(
            max(0, $this->width() - $longitudeSpan) / 2,
            max(0, $this->north - $this->south - $latitudeSpan) / 2,
        );
    }

    private function inset(float $x, float $y): self
    {
        // Ignore sub-millimetre roundoff when comparing client and server calculations.
        if ($x < 1e-9 && $y < 1e-9) {
            return $this;
        }

        $west = $this->west + $x;
        $east = $this->east - $x;

        return new self(
            $west > 180 ? $west - 360 : $west, $this->south + $y,
            $east < -180 ? $east + 360 : $east, $this->north - $y,
        );
    }

    private function width(): float
    {
        return $this->east - $this->west + ($this->west > $this->east ? 360 : 0);
    }

    public function halfSize(): self
    {
        return $this->inset($this->width() / 4, ($this->north - $this->south) / 4);
    }

    public function grid(): self
    {
        return new self(
            floor($this->west * 100) / 100, floor($this->south * 100) / 100,
            ceil($this->east * 100) / 100, ceil($this->north * 100) / 100,
        );
    }

    public function contains(float $longitude, float $latitude): bool
    {
        return $latitude >= $this->south && $latitude <= $this->north
            && ($this->west <= $this->east
                ? $longitude >= $this->west && $longitude <= $this->east
                : $longitude >= $this->west || $longitude <= $this->east);
    }

    /** @return array{sw_lng: float, sw_lat: float, ne_lng: float, ne_lat: float} */
    public function coordinates(): array
    {
        return ['sw_lng' => $this->west, 'sw_lat' => $this->south, 'ne_lng' => $this->east, 'ne_lat' => $this->north];
    }
}
