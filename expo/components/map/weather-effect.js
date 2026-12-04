import { createWeatherEffect } from '../../packages/map-ui/weather/weather-effect';
import { useWeatherSurface, weatherStore } from './weather-runtime';

export const WeatherEffect = createWeatherEffect({
    useWeatherSurface,
    weatherStore,
});
