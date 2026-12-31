import { posthog } from '../lib/init.js';
import { sanitizePath } from '../lib/sanitize-path.js';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';

const SessionIdSchema = z.uuid();

/** Adds the request and the web app's PostHog session to any error it hits. */
export const errorContext = createMiddleware((c, next) => {
    const sessionId = SessionIdSchema.safeParse(
        c.req.header('x-posthog-session-id')
    );
    return posthog().withContext(
        {
            sessionId: sessionId.data,
            properties: {
                requestId: c.get('requestId'),
                method: c.req.method,
                path: sanitizePath(c.req.path),
            },
        },
        next
    );
});
