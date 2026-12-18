<?php

namespace App\Listeners;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Support\Facades\File;
use Laravel\Nightwatch\Facades\Nightwatch;
use Throwable;

class RecordUnmatchedRequest
{
    public function handle(RequestHandled $event): void
    {
        $request = $event->request;
        if ($event->response->getStatusCode() !== 404 || $request->route() !== null) {
            return;
        }

        try {
            $now = now('UTC');
            $path = strtolower('/'.ltrim($request->decodedPath(), '/'));
            $probe = match (true) {
                (bool) preg_match('~^/\.env(?:[./]|$)~', $path) => '/.env',
                str_starts_with($path, '/.git/') => '/.git/*',
                (bool) preg_match('~^/(wp-admin|wp-content|wp-includes)(/|$)~', $path, $matches) => '/'.$matches[1].'/*',
                in_array($path, ['/wp-login.php', '/xmlrpc.php'], true) => $path,
                default => null,
            };

            $agent = $request->userAgent() ?? '';
            $record = [
                'at' => $now->timestamp,
                'status' => 404,
                'method' => $request->getRealMethod(),
                'path' => $probe ?? $this->groupPath($path),
                'probe' => $probe !== null,
                'source' => substr(hash_hmac('sha256', $now->toDateString().'|'.$request->ip(), config('app.key')), 0, 12),
                'agent' => match (true) {
                    stripos($agent, 'curl/') !== false => 'curl',
                    stripos($agent, 'python') !== false => 'Python',
                    stripos($agent, 'bot') !== false => 'Bot',
                    stripos($agent, 'mozilla/') !== false => 'Browser',
                    default => 'Other',
                },
            ];
            $line = json_encode($record, JSON_THROW_ON_ERROR)."\n";
            $file = config('unmatched.directory').'/daf-app-'.$now->toDateString().'.jsonl';
            if (File::append($file, $line, true) !== strlen($line)) {
                return;
            }

            Nightwatch::sample(rate: $probe !== null ? 0.0 : min(
                (float) config('nightwatch.sampling.requests'),
                config('unmatched.sample_rate')
            ));
        } catch (Throwable) {
            // Keep the original 404 and normal sampling if the independent log is unavailable.
        }
    }

    private function groupPath(string $path): string
    {
        if (preg_match('~^/(api(?:/v[0-9]{1,2})?|build|assets|images|storage|\.well-known)(?:/|$)~', $path, $matches)) {
            return '/'.$matches[1].'/*';
        }

        return preg_match('~^/[a-z][a-z-]{0,24}(?:\.(?:php|html|ico|txt|xml|js|css))?$~', $path)
            ? $path : '/other/*';
    }
}
