import type { AppEnv } from './app-env.js';
import { sanitizePath } from './sanitize-path.js';
import { tryGetContext } from 'hono/context-storage';
import type { RequestIdVariables } from 'hono/request-id';
import { z } from 'zod';

const SessionIdSchema = z.uuid();

/** Who sent the current request and what it is. Empty outside a request. */
export function getRequestInfo() {
    const c = tryGetContext<{
        Variables: Partial<AppEnv['Variables'] & RequestIdVariables>;
    }>();
    if (!c) {
        return {};
    }
    return {
        requestId: c.get('requestId'),
        userId: c.get('user')?.id,
        // Set by the web app, so its errors and ours share a session.
        sessionId: SessionIdSchema.safeParse(
            c.req.header('x-posthog-session-id')
        ).data,
        ip: c.req.header('x-forwarded-for'),
        method: c.req.method,
        path: sanitizePath(c.req.path),
    };
}
