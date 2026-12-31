import { hidePrivateData } from '@analog/types';

// These three keep the library small and stop it loading outside scripts.
import 'posthog-js/dist/exception-autocapture';
import 'posthog-js/dist/tracing-headers';
import {
    ErrorTrackingExtensions,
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

/** Reports errors only. Page views, clicks and recordings are all off. */
export function startErrorReports() {
    if (!token) {
        return;
    }
    posthog.init(token, {
        // nginx passes this path on to PostHog, so ad blockers leave it alone.
        api_host: `${window.location.origin}/relay`,
        ui_host: 'https://us.posthog.com',
        extensionClasses: { ...ErrorTrackingExtensions, ...TracingExtensions },
        capture_exceptions: true,
        // Sends the session ID to the API, which adds it to its own errors.
        tracing_headers: [window.location.hostname],
        // No cookies, and nothing kept after the tab closes. Every tab gets a new
        // ID, so don't pile them all onto the user.
        persistence: 'sessionStorage',
        reuseAnonymousId: true,
        advanced_disable_flags: true,
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_heatmaps: false,
        capture_dead_clicks: false,
        capture_performance: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        before_send: (event) => {
            if (!event || isIgnored(event)) {
                return null;
            }
            return {
                ...event,
                properties: hidePrivateData(event.properties),
                $set: event.$set && hidePrivateData(event.$set),
                $set_once: event.$set_once && hidePrivateData(event.$set_once),
            };
        },
    });
}

/** Puts the signed-in user's ID on reports, or takes it off with no ID. */
export function setErrorReportUser(userId: string | undefined) {
    if (!posthog.__loaded) {
        return;
    }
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
