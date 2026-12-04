import { createNwsWeatherClient as createClient } from '../../packages/map-ui/weather/weather-nws-client.js';

export function createNwsWeatherClient(options) {
    return createClient({
        ...options,
        userAgent: 'DriversAgainstFlock (https://driversagainstflock.com)',
    });
}
