<?php

namespace App\Services\Operations;

use Aws\CloudWatch\CloudWatchClient;
use Aws\Exception\AwsException;
use Aws\S3\S3Client;
use Aws\Ssm\SsmClient;
use Closure;
use Throwable;

class OperationsAws
{
    public function cloudWatch(): CloudWatchClient
    {
        return new CloudWatchClient(['version' => '2010-08-01', ...$this->options()]);
    }

    /** @return array{region: string, retries: int, http: array{connect_timeout: int, timeout: float}} */
    private function options(): array
    {
        return [
            'region' => config('services.cloudwatch.region'),
            'retries' => 0,
            'http' => ['connect_timeout' => 1, 'timeout' => 1.5],
        ];
    }

    public function parameters(): SsmClient
    {
        return new SsmClient(['version' => '2014-11-06', ...$this->options()]);
    }

    public function artifacts(): S3Client
    {
        return new S3Client(['version' => '2006-03-01', ...$this->options(), 'region' => config('filesystems.disks.road-corridors.region')]);
    }

    /** @return array<string, mixed> */
    public function capture(Closure $read): array
    {
        try {
            return $read();
        } catch (AwsException $exception) {
            return ['error' => match ($exception->getAwsErrorCode()) {
                'AccessDenied', 'AccessDeniedException', 'Forbidden' => 'denied',
                'NoSuchKey', 'ParameterNotFound' => 'missing',
                default => 'unavailable',
            }];
        } catch (Throwable) {
            return ['error' => 'unavailable'];
        }
    }
}
