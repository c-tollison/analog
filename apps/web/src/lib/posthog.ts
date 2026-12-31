import { hideEmails, hidePrivateData } from '@analog/types';

// These three keep the library small and stop it loading outside scripts.
import 'posthog-js/dist/exception-autocapture';
import 'posthog-js/dist/tracing-headers';
import {
    ErrorTrackingExtensions,
    SessionReplayExtensions,
    TracingExtensions,
} from 'posthog-js/dist/extension-bundles';
import posthog, {
    type CaptureResult,
} from 'posthog-js/dist/module.slim.no-external';

const token = import.meta.env.VITE_POSTHOG_TOKEN;

// The API reports its own failures, and a lost connection isn't a bug.
const IGNORED_TYPES = ['ApiError'];
const IGNORED_MESSAGES = [
    'Failed to fetch',
    'Load failed',
    'NetworkError when attempting to fetch resource.',
];

function isIgnored(event: CaptureResult): boolean {
    const errors: unknown = event.properties.$exception_list;
    return (
        Array.isArray(errors) &&
        errors.some(
            ({ type, value }) =>
                IGNORED_TYPES.includes(type) || IGNORED_MESSAGES.includes(value)
        )
    );
}

/** Hides emails, and all text inside an element with the `ph-mask` class. */
function hideScreenText(text: string, element?: HTMLElement): string {
    return element?.closest('.ph-mask')
        ? text.replace(/\S/g, '*')
        : hideEmails(text);
}

function cleanProperties({
    $snapshot_data: recording,
    ...properties
}: CaptureResult['properties']) {
    return {
        ...hidePrivateData(properties),
        // Already cleaned while recording, and compressed by now.
        ...(recording !== undefined && { $snapshot_data: recording }),
    };
}

/**
 * Reports errors. Page views and clicks are off, and recordings only start for
 * people who said yes.
 */
export function startPostHog() {
    if (!token) {
        return;
    }
    posthog.init(token, {
        // nginx passes this path on to PostHog, so ad blockers leave it alone.
        api_host: `${window.location.origin}/relay`,
        ui_host: 'https://us.posthog.com',
        extensionClasses: {
            ...ErrorTrackingExtensions,
            ...SessionReplayExtensions,
            ...TracingExtensions,
        },
        capture_exceptions: true,
        // Sends the session ID to the API, which adds it to its own errors.
        tracing_headers: [window.location.hostname],
        // No cookies, and nothing kept after the tab closes. Every tab gets a new
        // ID, so don't pile them all onto the user.
        persistence: 'sessionStorage',
        reuseAnonymousId: true,
        advanced_disable_feature_flags: true,
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_heatmaps: false,
        capture_dead_clicks: false,
        capture_performance: false,
        rageclick: false,
        disable_session_recording: true,
        session_recording: {
            maskAllInputs: true,
            maskTextSelector: '*',
            maskTextFn: hideScreenText,
            // Also cleans the page URLs in a recording.
            maskCapturedNetworkRequestFn: (request) => ({
                ...request,
                name: request.name?.replace(/[?#].*$/, ''),
            }),
            recordHeaders: false,
            recordBody: false,
        },
        enable_recording_console_log: false,
        disable_surveys: true,
        before_send: (event) => {
            if (!event || isIgnored(event)) {
                return null;
            }
            return {
                ...event,
                properties: cleanProperties(event.properties),
                $set: event.$set && hidePrivateData(event.$set),
                $set_once: event.$set_once && hidePrivateData(event.$set_once),
            };
        },
    });
}

let isRecordingWanted = false;

async function startRecording() {
    if (isRecordingWanted) {
        return;
    }
    isRecordingWanted = true;
    try {
        // Large, so only people who said yes download it.
        await import('posthog-js/dist/posthog-recorder');
    } catch {
        // Offline, or a deploy replaced the file. The next page load tries again.
        isRecordingWanted = false;
        return;
    }
    if (isRecordingWanted) {
        posthog.startSessionRecording();
    }
}

export function stopRecording() {
    if (isRecordingWanted) {
        isRecordingWanted = false;
        posthog.stopSessionRecording();
    }
}

/**
 * Puts the signed-in user's ID on reports, or takes it off with no user.
 * Records them only if they said yes.
 */
export function setPostHogUser(
    user: { id: string; allowRecordings?: boolean | null } | undefined
) {
    if (!posthog.__loaded) {
        return;
    }
    if (!user?.allowRecordings) {
        stopRecording();
    }
    identify(user?.id);
    if (user?.allowRecordings) {
        void startRecording();
    }
}

function identify(userId: string | undefined) {
    const current =
        posthog.get_property('$user_state') === 'identified'
            ? posthog.get_distinct_id()
            : undefined;
    if (userId === current) {
        return;
    }
    if (current) {
        posthog.reset();
    }
    if (userId) {
        posthog.identify(userId);
    }
}
