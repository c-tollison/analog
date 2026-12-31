import type { AppEnv } from '../lib/app-env.js';
import { CAPTCHA_PATHS } from '../lib/auth.js';
import { limits, logger } from '../lib/init.js';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';

const ALERT_AT = 50;

function isRefused(c: Context): boolean {
    if (c.res.status === 429) {
        return true;
    }
    const needsCaptcha = CAPTCHA_PATHS.some(
        (path) => c.req.path === `/api/auth${path}`
    );
    return (
        needsCaptcha &&
        (c.res.status === 403 ||
            (c.res.status === 400 && !c.req.header('x-captcha-response')))
    );
}

/**
 * Logs requests refused by a limit or the captcha, and sends an alert when 50
 * are refused within an hour.
 */
export const countRefusedRequests = createMiddleware(async (c, next) => {
    await next();
    if (isRefused(c)) {
        logger().warn({ status: c.res.status }, 'Request refused');
        void limits().alertAt(
            ALERT_AT,
            'refused-requests',
            `${ALERT_AT} requests have been refused in the last hour. Search the logs for "Request refused" to see where they came from.`
        );
    }
});

/** A generous limit on everything a signed-in person does. */
export const limitRequests = createMiddleware<AppEnv>(async (c, next) => {
    await limits().check('requests', c.get('user').id);
    await next();
});
