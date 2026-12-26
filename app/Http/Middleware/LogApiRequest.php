<?php

namespace App\Http\Middleware;

use App\Models\ApiLog;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class LogApiRequest
{
    private const MAX_BODY_BYTES = 64 * 1024;

    private const SENSITIVE_HEADER_FRAGMENTS = [
        'authorization',
        'client-ip',
        'connecting-ip',
        'cookie',
        'forwarded',
        'real-ip',
        'secret',
        'token',
        'api-key',
        'api_key',
        'apikey',
    ];

    private const COORDINATE_PAIR_PATTERN = '/(?<![\d.-])-?(?:\d{1,3}\.\d+)[,\s]+-?(?:\d{1,3}\.\d+)(?![\d.-])/';

    private const SENSITIVE_PAYLOAD_FIELD_FRAGMENTS = [
        'authorization',
        'password',
        'secret',
        'token',
        'api-key',
        'api_key',
        'apikey',
    ];

    private const PRIVATE_PAYLOAD_FIELD_FRAGMENTS = [
        'address',
        'bbox',
        'bound',
        'coordinate',
        'destination',
        'end',
        'input',
        'location',
        'origin',
        'position',
        'query',
        'route',
        'search',
        'start',
        'waypoint',
    ];

    private const PRIVATE_PAYLOAD_FIELD_SUFFIXES = [
        'lat',
        'latitude',
        'lng',
        'longitude',
        'lon',
    ];

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $mobile = str_starts_with($request->bearerToken() ?? '', 'mobile_');
        $privatePayload = $mobile || $request->is('api/markers', 'api/v1/areas', 'api/v1/areas/*', 'api/v1/area-devices', 'api/v1/mobile-users', 'api/sanctum/token', 'api/user');
        $startedAt = hrtime(true);
        $response = $next($request);

        ApiLog::query()->create([
            'method' => $request->method(),
            'request_path' => $mobile ? $request->route()->uri() : $request->path(),
            'status' => $response->getStatusCode(),
            'elapsed_ms' => (int) round((hrtime(true) - $startedAt) / 1_000_000),
            'request_headers' => $this->redactHeaders($request->headers->all()),
            'request_payload' => $privatePayload ? ['redacted' => true] : $this->requestPayload($request),
            'response_headers' => $this->redactHeaders($response->headers->all()),
            'response_payload' => $privatePayload ? ['redacted' => true] : $this->responsePayload($response),
        ]);

        return $response;
    }

    /**
     * @param  array<string, array<int, string>>  $headers
     * @return array<string, array<int, string>>
     */
    private function redactHeaders(array $headers): array
    {
        foreach ($headers as $name => $values) {
            if (Str::contains(Str::lower($name), self::SENSITIVE_HEADER_FRAGMENTS)) {
                $headers[$name] = ['[REDACTED]'];
            }
        }

        return $headers;
    }

    private function redactPayload(array $payload): array
    {
        foreach ($payload as $key => $value) {
            if ($this->isPrivatePayloadField((string) $key)) {
                $payload[$key] = '[REDACTED]';

                continue;
            }

            if (is_array($value)) {
                $payload[$key] = $this->redactPayload($value);

                continue;
            }

            if (is_string($value)) {
                $payload[$key] = $this->redactCoordinatePairs($value);
            }
        }

        return $payload;
    }

    private function isPrivatePayloadField(string $key): bool
    {
        $normalizedKey = Str::lower($key);

        return Str::contains($normalizedKey, [
            ...self::SENSITIVE_PAYLOAD_FIELD_FRAGMENTS,
            ...self::PRIVATE_PAYLOAD_FIELD_FRAGMENTS,
        ]) || Str::endsWith($normalizedKey, self::PRIVATE_PAYLOAD_FIELD_SUFFIXES);
    }

    private function redactCoordinatePairs(string $value): string
    {
        return preg_replace(self::COORDINATE_PAIR_PATTERN, '[REDACTED]', $value) ?? $value;
    }

    private function requestPayload(Request $request): array
    {
        $remaining = self::MAX_BODY_BYTES - strlen($request->server('QUERY_STRING', ''));
        if ((int) $request->header('Content-Length') > $remaining || strlen($request->getContent()) > $remaining) {
            return ['redacted' => true];
        }

        return $this->redactPayload($request->all());
    }

    private function responsePayload(Response $response): mixed
    {
        $content = $response->getContent();

        if ($content === false) {
            return null;
        }

        if (strlen($content) > self::MAX_BODY_BYTES) {
            return ['redacted' => true];
        }

        try {
            $payload = json_decode($content, associative: true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $content;
        }

        return is_array($payload) ? $this->redactPayload($payload) : $payload;
    }
}
