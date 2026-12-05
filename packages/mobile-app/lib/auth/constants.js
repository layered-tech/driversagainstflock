import product from '@shared/mobile-app/product';
import Constants from 'expo-constants';

export { AUTH_REQUEST_TIMEOUT_MS } from './request-constants';

export const AUTH_OAUTH_REQUEST_STORAGE_KEY =
    'driversagainstflock.openStreetMapOAuthRequest.v1';
export const AUTH_LEGACY_BACKEND_TOKEN_STORAGE_KEY =
    'driversagainstflock.authToken.v1';
export const AUTH_TOKEN_STORAGE_KEY =
    'driversagainstflock.openStreetMapAccessToken.v1';
export const AUTH_SESSION_STORAGE_KEY =
    'driversagainstflock.openStreetMapAuth.v2';
export const AUTH_CALLBACK_URL = `${product.scheme}://oauth`;
export const AUTH_STORAGE_TIMEOUT_MS = 5000;
export const APP_ENVIRONMENT =
    Constants.expoConfig?.extra?.environment ?? 'production';
