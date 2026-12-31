import { hidePrivateData } from '@analog/types';

import type { Config } from './config.js';
import { PostHog } from 'posthog-node';

export function createPostHog({ posthog }: Config): PostHog {
    return new PostHog(posthog.token, {
        host: posthog.host,
        disabled: !posthog.enabled,
        enableExceptionAutocapture: true,
        beforeSend: (event) => ({
            ...event,
            properties: hidePrivateData(event.properties ?? {}),
        }),
    });
}
