const apiUrl = import.meta.env.VITE_API_URL;

if (!apiUrl) {
    throw new Error('VITE_API_URL is not set');
}

export const API_URL: string = apiUrl;

// Cloudflare's public test key, which always passes. Only used in dev.
const TEST_SITE_KEY = '1x00000000000000000000AA';

export const TURNSTILE_SITE_KEY: string =
    import.meta.env.VITE_TURNSTILE_SITE_KEY || TEST_SITE_KEY;
