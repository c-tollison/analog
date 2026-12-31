/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_API_URL: string | undefined;
    // Only set in production, so errors in dev aren't reported.
    readonly VITE_POSTHOG_TOKEN: string | undefined;
    // Only set in production. Dev uses Cloudflare's test key.
    readonly VITE_TURNSTILE_SITE_KEY: string | undefined;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

// The parts of Cloudflare's captcha script we use.
interface Window {
    turnstile?: {
        render: (
            container: HTMLElement,
            options: {
                sitekey: string;
                theme: 'light' | 'dark';
                size: 'flexible';
                appearance: 'interaction-only';
                callback: (token: string) => void;
                'expired-callback': () => void;
                'error-callback': () => boolean;
            }
        ) => string | undefined;
        reset: (widgetId: string) => void;
        remove: (widgetId: string) => void;
    };
}

// Camera flashlight. Supported by mobile Chrome but missing from the DOM types.
interface MediaTrackConstraintSet {
    torch?: boolean;
}
