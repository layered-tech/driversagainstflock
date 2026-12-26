<?php

namespace App\Repositories;

use App\Models\OsmNode;
use App\Support\Bearing;
use Illuminate\Database\Eloquent\Builder;

class MapRepository
{
    private const MAX_POINTS = 5000;

    private const MAX_PAYLOAD_BYTES = 6 * 1024 * 1024;

    private array $defaultStyle = [
        'circle_color' => '#59FF89',
        'stroke_color' => '#032E32',
        'cluster_circle_color' => '#59FF89',
        'cluster_stroke_color' => '#032E32',
    ];

    public function lazyMarkerFilePoints(): iterable
    {
        foreach ($this->osmNodeQuery()->lazyById(5000) as $node) {
            yield $this->transformOsmNode($node);
        }
    }

    public function transformOsmNode(OsmNode $node): array
    {
        $tags = $node->tags ?? [];
        $direction = $node->direction
            ?? $node->camera_direction
            ?? $tags['direction']
            ?? $tags['camera:direction']
            ?? null;
        $heading = Bearing::normalize($direction);

        return [
            'location' => [
                (float) $node->longitude,
                (float) $node->latitude,
            ],
            'properties' => [
                'id' => 'osm-node-'.$node->id,
                'osm_id' => $node->osm_id,
                'osm_version' => $node->osm_version,
                'bearing' => $heading,
                'direction' => $direction,
                'icon' => 'falcon-sr',
                'type' => 'OpenStreetMap ALPR',
                'heading' => $heading,
                'style' => $this->defaultStyle,
                'created_at' => $node->created_at?->toJSON(),
                'updated_at' => $node->updated_at?->toJSON(),
                'osm_nodes' => [[
                    'id' => $node->id,
                    'node_id' => $node->osm_id,
                    'tags' => $tags,
                ]],
            ],
        ];
    }

    /**
     * A null result means that the caller must request a smaller area.
     *
     * @return array{points: list<array>}|null
     */
    public function getPoints(float $swLng, float $swLat, float $neLng, float $neLat): ?array
    {
        $query = $this->osmNodeQuery()->withinSpatialBounds([
            'west' => $swLng,
            'south' => $swLat,
            'east' => $neLng,
            'north' => $neLat,
        ]);

        $candidates = (clone $query)->toBase()
            ->select('id')
            ->selectRaw('octet_length(tags::text) as tag_bytes')
            ->limit(self::MAX_POINTS + 1)
            ->get();

        if ($candidates->count() > self::MAX_POINTS || $candidates->sum('tag_bytes') > self::MAX_PAYLOAD_BYTES) {
            return null;
        }

        $points = [];
        $bytes = 0;
        if ($candidates->isNotEmpty()) {
            $nodes = $query->whereIntegerInRaw('id', $candidates->pluck('id')->all())->orderBy('id')->cursor();
            foreach ($nodes as $node) {
                $point = $this->transformOsmNode($node);
                $bytes += strlen(json_encode($point, JSON_THROW_ON_ERROR)) + 1;
                if ($bytes > self::MAX_PAYLOAD_BYTES) {
                    return null;
                }
                $points[] = $point;
            }
        }

        return ['points' => $points];
    }

    private function osmNodeQuery(): Builder
    {
        return OsmNode::query()
            ->select([
                'id',
                'osm_id',
                'osm_version',
                'latitude',
                'longitude',
                'direction',
                'camera_direction',
                'tags',
                'created_at',
                'updated_at',
            ]);
    }
}
