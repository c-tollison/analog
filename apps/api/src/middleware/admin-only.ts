import { schema } from '@analog/db';
import { hasAdminAccess, hasRole, UserRole } from '@analog/types';

import type { AppEnv } from '../lib/app-env.js';
import { auth, db, logger } from '../lib/init.js';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';

async function recordAction(c: Context<AppEnv>) {
    const values = {
        userId: c.get('user').id,
        action: `${c.req.method} ${c.req.path}`,
    };
    const isJson = c.req.header('content-type')?.includes('application/json');
    const body: unknown = isJson ? await c.req.json().catch(() => null) : null;
    try {
        await db()
            .insert(schema.adminAction)
            .values({ ...values, body });
    } catch (error) {
        logger().error({ err: error }, 'Could not record what was sent');
        // Postgres can refuse the body. Who and when still matter.
        await db().insert(schema.adminAction).values(values);
    }
}

/**
 * Every route only admins can use needs this. It checks their role and that
 * they used a passkey recently, then records each change that worked.
 */
export const adminOnly = createMiddleware<AppEnv>(async (c, next) => {
    // Past the cookie cache, so removed access ends right away.
    const current = await auth().api.getSession({
        headers: c.req.raw.headers,
        query: { disableCookieCache: true, disableRefresh: true },
    });
    if (!hasRole(current?.user, UserRole.Admin)) {
        throw new HTTPException(403, { message: 'Forbidden' });
    }
    if (!hasAdminAccess(current?.session)) {
        throw new HTTPException(403, {
            message:
                'Open the admin dashboard in a new tab to use your passkey, then try again here.',
        });
    }

    await next();

    if (c.req.method !== 'GET' && c.res.ok) {
        try {
            await recordAction(c);
        } catch (error) {
            // The change is already saved, so the request still worked.
            logger().error({ err: error }, 'Could not record an admin action');
        }
    }
});
