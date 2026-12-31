<script setup lang="ts">
import { TURNSTILE_SITE_KEY } from '@/lib/env';

import { until, useColorMode, useScriptTag } from '@vueuse/core';
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

const SCRIPT_URL =
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
// Long enough to solve a puzzle, if Cloudflare shows one.
const MAX_WAIT_MS = 60_000;

const container = useTemplateRef<HTMLDivElement>('container');
const { state: theme } = useColorMode();
const { load } = useScriptTag(SCRIPT_URL, undefined, { manual: true });

const token = ref<string | null>(null);
const hasFailed = ref(false);
let widgetId: string | undefined;

onMounted(start);
onBeforeUnmount(() => {
    if (widgetId) {
        window.turnstile?.remove(widgetId);
    }
});

async function start() {
    hasFailed.value = false;
    try {
        await load();
    } catch {
        hasFailed.value = true;
        return;
    }
    if (!container.value || !window.turnstile) {
        hasFailed.value = true;
        return;
    }
    widgetId = window.turnstile.render(container.value, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: theme.value === 'dark' ? 'dark' : 'light',
        size: 'flexible',
        // Stays hidden unless Cloudflare wants the person to do something.
        appearance: 'interaction-only',
        callback: (value) => {
            hasFailed.value = false;
            token.value = value;
        },
        'expired-callback': () => {
            token.value = null;
        },
        'error-callback': () => {
            hasFailed.value = true;
            return true;
        },
    });
}

function restart() {
    token.value = null;
    if (widgetId) {
        hasFailed.value = false;
        window.turnstile?.reset(widgetId);
    } else {
        void start();
    }
}

/** A token for one request, or null when the check fails. */
async function takeToken(): Promise<string | null> {
    if (hasFailed.value) {
        restart();
    }
    await until(() => !!token.value || hasFailed.value).toBe(true, {
        timeout: MAX_WAIT_MS,
    });
    const taken = token.value;
    if (taken) {
        // Each token works once, so get the next one ready.
        restart();
    }
    return taken;
}

defineExpose({ takeToken });
</script>

<template>
    <div ref="container" class="empty:hidden" />
</template>
