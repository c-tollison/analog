import { fileURLToPath, URL } from 'node:url';

import posthog from '@posthog/rollup-plugin';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const sourceMapKey = process.env.POSTHOG_SOURCE_MAP_KEY;

export default defineConfig({
    plugins: [
        vue(),
        tailwindcss(),
        // Lets PostHog show our own code in errors, not the built files. The
        // key is only there when a deploy builds the app.
        sourceMapKey &&
            posthog({
                personalApiKey: sourceMapKey,
                projectId: '857433',
                host: 'https://us.posthog.com',
                sourcemaps: {
                    releaseName: 'analog-web',
                    releaseVersion: process.env.RELEASE,
                    // PostHog being down shouldn't stop a deploy.
                    failOnError: false,
                },
            }),
    ],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
    server: {
        proxy: { '/api': 'http://localhost:3001' },
    },
});
