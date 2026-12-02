import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createAutomotiveNetworkStatusObserver } from '../../automotive/network-status.js';
import { installNetworkErrorMonitor } from '../../../lib/network-error-monitor.js';

describe('network error monitor', () => {
    test('reports every 4xx and 5xx response without query strings', async () => {
        const originalFetch = globalThis.fetch;
        const reports = [];
        const outcomes = [];
        const responses = [{ status: 200 }, { status: 404 }, { status: 503 }];
        const networkError = new TypeError('Network request failed');
        const abortError = new DOMException('Aborted', 'AbortError');
        const controller = new AbortController();

        globalThis.fetch = async () => {
            const result = responses.shift() ?? networkError;
            if (result instanceof Error) throw result;
            return result;
        };

        try {
            assert.equal(
                installNetworkErrorMonitor({
                    onRequestSettled(outcome) {
                        outcomes.push(outcome);
                    },
                }),
                true,
            );
            assert.equal(
                installNetworkErrorMonitor({
                    onHttpError(report) {
                        reports.push(report);
                    },
                }),
                false,
            );

            const successfulResponse = await globalThis.fetch(
                'https://api.example.test/v1/roads?token=secret',
            );
            await globalThis.fetch(
                'https://api.example.test/v1/roads?token=secret',
            );
            await globalThis.fetch(
                new Request('https://api.example.test/v1/roads?token=secret'),
                { method: 'post' },
            );
            await assert.rejects(
                globalThis.fetch('https://api.example.test/v1/roads'),
                (error) => error === networkError,
            );
            responses.push(abortError);
            await assert.rejects(
                globalThis.fetch('https://api.example.test/v1/roads'),
                (error) => error === abortError,
            );
            controller.abort();
            await assert.rejects(
                globalThis.fetch('https://api.example.test/v1/roads', {
                    signal: controller.signal,
                }),
                (error) => error === networkError,
            );

            assert.equal(successfulResponse.status, 200);
            assert.deepEqual(reports, [
                {
                    method: 'GET',
                    status: 404,
                    url: 'https://api.example.test/v1/roads',
                },
                {
                    method: 'POST',
                    status: 503,
                    url: 'https://api.example.test/v1/roads',
                },
            ]);
            assert.deepEqual(
                outcomes,
                [200, 404, 503, null].map((status, index) => ({
                    requestId: index + 1,
                    status,
                    url: 'https://api.example.test/v1/roads',
                })),
            );
        } finally {
            globalThis.fetch = originalFetch;
        }
    });
});

test('Automotive status reports app connection and service failures and clears on a newer successful request', () => {
    const changes = [];
    const onRequestSettled = createAutomotiveNetworkStatusObserver({
        apiBaseURL: 'https://api.example.test/api',
        onChange: (issue) => changes.push(issue),
    });
    const url = 'https://api.example.test/api/search';
    onRequestSettled({ requestId: 2, status: null, url });
    onRequestSettled({ requestId: 1, status: 200, url });
    onRequestSettled({ requestId: 3, status: null, url });
    onRequestSettled({ requestId: 4, status: 429, url });
    onRequestSettled({ requestId: 5, status: 404, url });
    onRequestSettled({ requestId: 6, status: 200, url });
    assert.deepEqual(changes, ['connection', null]);

    onRequestSettled({ requestId: 7, status: 503, url });
    onRequestSettled({
        requestId: 8,
        status: 200,
        url: url.replace('/api/', '/api-v2/'),
    });
    assert.deepEqual(changes, ['connection', null, 'service']);
    onRequestSettled({ requestId: 9, status: 304, url });
    assert.deepEqual(changes, ['connection', null, 'service', null]);
});
