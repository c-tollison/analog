import { posthog } from '../lib/init.js';
import { sendAlert } from '../lib/posthog.js';
import { createMiddleware } from 'hono/factory';

const FAILED_STATUS = 401;
const ALERT_AT = 20;
const HOUR_MS = 60 * 60_000;
const SIGN_IN_PATHS = [
    '/api/auth/sign-in/email',
    '/api/auth/two-factor/verify-otp',
];

/** When the last 20 failures happened, oldest first. */
let failures: number[] = [];
let lastAlert = 0;

/**
 * Sends an alert when 20 sign-ins fail within an hour, across everyone. Sends
 * at most one an hour.
 */
export const countFailedSignIns = createMiddleware(async (c, next) => {
    await next();
    if (c.res.status !== FAILED_STATUS || !SIGN_IN_PATHS.includes(c.req.path)) {
        return;
    }

    const now = Date.now();
    failures = [...failures, now].slice(-ALERT_AT);
    const hourAgo = now - HOUR_MS;
    const isBurst =
        failures.length === ALERT_AT &&
        failures.every((failedAt) => failedAt > hourAgo);

    if (isBurst && lastAlert <= hourAgo) {
        lastAlert = now;
        sendAlert(
            posthog(),
            `${ALERT_AT} sign-ins have failed in the last hour. Search the logs for /api/auth/ to see where they came from.`
        );
    }
});
