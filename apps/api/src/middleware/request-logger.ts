import type { Logger } from '../lib/logger.js';
import { createMiddleware } from 'hono/factory';

export function createRequestLoggerMiddleware(logger: Logger) {
    return createMiddleware(async (c, next) => {
        const start = Date.now();
        await next();
        logger.info(
            { status: c.res.status, duration: Date.now() - start },
            'Request completed'
        );
    });
}
