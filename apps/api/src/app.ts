import type { Config } from './lib/config.js';
import { getCorsConfig } from './lib/cors.js';
import { checkDatabase } from './lib/db.js';
import { auth, db, logger } from './lib/init.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { countFailedSignIns } from './middleware/failed-sign-ins.js';
import { noStore } from './middleware/no-store.js';
import {
    countRefusedRequests,
    limitRequests,
} from './middleware/refused-requests.js';
import { createRequestLoggerMiddleware } from './middleware/request-logger.js';
import { requireAuth } from './middleware/require-auth.js';
import account from './routes/account.js';
import admin from './routes/admin.js';
import catalog from './routes/catalog.js';
import collections from './routes/collections.js';
import friends from './routes/friends.js';
import genres from './routes/genres.js';
import invites from './routes/invites.js';
import items from './routes/items.js';
import notifications from './routes/notifications.js';
import series from './routes/series.js';
import users from './routes/users.js';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { contextStorage } from 'hono/context-storage';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';

const MAX_BODY_BYTES = 1024 * 1024;
// Cover uploads can be photos straight off a phone.
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const COVER_UPLOAD_PATH = /^\/api\/admin\/items\/[^/]+\/isbns\/[^/]+\/cover$/;

export function createApp(config: Config) {
    const app = new Hono();

    app.use('*', noStore);

    app.get('/api/health', async (c) => {
        try {
            await checkDatabase(db());
            return c.json({ status: 'ok' });
        } catch (error) {
            // Not an error, or it would be reported every few seconds. The
            // server's own alerts cover it.
            logger().warn({ err: error }, 'Health check failed');
            return c.json({ error: 'The database is unavailable' }, 503);
        }
    });

    app.use('*', contextStorage());
    app.use('*', cors(getCorsConfig(config.cors)));
    const limitBody = bodyLimit({ maxSize: MAX_BODY_BYTES });
    const limitUpload = bodyLimit({
        maxSize: MAX_UPLOAD_BYTES,
        onError: () => {
            throw new HTTPException(413, {
                message: 'That image is too big. The limit is 10 MB.',
            });
        },
    });
    app.use('*', (c, next) =>
        COVER_UPLOAD_PATH.test(c.req.path)
            ? limitUpload(c, next)
            : limitBody(c, next)
    );
    app.use('*', secureHeaders());
    app.use('*', requestId());
    app.use('*', createRequestLoggerMiddleware(logger()));

    app.notFound(() => {
        throw new HTTPException(404, { message: 'Route not found' });
    });
    app.onError(createErrorHandler(logger()));

    const api = app.basePath('/api');
    api.use(countRefusedRequests);
    api.use('/auth/*', countFailedSignIns);
    api.on(['POST', 'GET'], '/auth/*', (c) => auth().handler(c.req.raw));
    return api
        .use(requireAuth)
        .use(limitRequests)
        .route('/account', account)
        .route('/catalog', catalog)
        .route('/items', items)
        .route('/collections', collections)
        .route('/series', series)
        .route('/genres', genres)
        .route('/friends', friends)
        .route('/users', users)
        .route('/invites', invites)
        .route('/notifications', notifications)
        .route('/admin', admin);
}

export type ApiRoutes = ReturnType<typeof createApp>;
