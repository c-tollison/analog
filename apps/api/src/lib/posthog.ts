import { hidePrivateData } from '@analog/types';

import type { Config } from './config.js';
import { getRequestInfo } from './request-info.js';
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

export function reportError(
    posthog: PostHog,
    error: Error,
    logMessage?: string
) {
    const { userId, sessionId, ...request } = getRequestInfo();
    posthog.captureException(error, {
        distinctId: userId,
        properties: { ...request, $session_id: sessionId, logMessage },
    });
}

/** PostHog posts every `alert` event to the `alerts` channel on Discord. */
export function sendAlert(posthog: PostHog, message: string) {
    posthog.capture({
        distinctId: 'analog-api',
        event: 'alert',
        properties: { message, $process_person_profile: false },
    });
}
