import type { Logger } from '../lib/logger.js';
import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';

export function createErrorHandler(logger: Logger): ErrorHandler {
    return (err, c) => {
        const requestId = c.get('requestId');

        if (err instanceof HTTPException) {
            const { status } = err;
            if (status >= 500) {
                logger.error({ requestId, status, err }, 'HTTP error');
            } else {
                logger.warn(
                    { requestId, status, error: err.message },
                    'HTTP error'
                );
            }
            return c.json({ error: err.message }, err.status);
        }

        logger.error({ requestId, err }, 'Unhandled error');
        return c.json({ error: 'Internal server error' }, 500);
    };
}
