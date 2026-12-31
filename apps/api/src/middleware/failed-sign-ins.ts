import { posthog } from '../lib/init.js';
import { sendAlert } from '../lib/posthog.js';
import { createMiddleware } from 'hono/factory';

const FAILED_STATUS = 401;
const ALERT_AT = 20;
const WINDOW_MS = 60 * 60_000;
const SIGN_IN_PATHS = [
    '/api/auth/sign-in/email',
    '/api/auth/two-factor/verify-otp',
];

let windowStart = 0;
let failed = 0;

/** Sends one alert if sign-ins fail 20 times in an hour, across everyone. */
export const countFailedSignIns = createMiddleware(async (c, next) => {
    await next();
    if (c.res.status !== FAILED_STATUS || !SIGN_IN_PATHS.includes(c.req.path)) {
        return;
    }
    if (Date.now() - windowStart > WINDOW_MS) {
        windowStart = Date.now();
        failed = 0;
    }
    failed++;
    if (failed === ALERT_AT) {
        sendAlert(
            posthog(),
            `${ALERT_AT} sign-ins have failed in the last hour. Search the logs for /api/auth/ to see where they came from.`
        );
    }
});
