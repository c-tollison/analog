import { limits } from '../lib/init.js';
import { createMiddleware } from 'hono/factory';

const FAILED_STATUS = 401;
const ALERT_AT = 20;
const SIGN_IN_PATHS = [
    '/api/auth/sign-in/email',
    '/api/auth/two-factor/verify-otp',
];

/** Sends an alert when 20 sign-ins fail within an hour, across everyone. */
export const countFailedSignIns = createMiddleware(async (c, next) => {
    await next();
    if (c.res.status === FAILED_STATUS && SIGN_IN_PATHS.includes(c.req.path)) {
        void limits().alertAt(
            ALERT_AT,
            'failed-sign-ins',
            `${ALERT_AT} sign-ins have failed in the last hour. Search the logs for /api/auth/ to see where they came from.`
        );
    }
});
