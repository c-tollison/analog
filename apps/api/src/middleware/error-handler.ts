import { isDatabaseTimeout, isUnusableText } from '../lib/db.js';
import type { Logger } from '../lib/logger.js';
import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';

export function createErrorHandler(logger: Logger): ErrorHandler {
    return (err, c) => {
        if (err instanceof HTTPException) {
            const { status } = err;
            if (status >= 500) {
                logger.error({ status, err }, 'HTTP error');
            } else {
                logger.warn({ status, error: err.message }, 'HTTP error');
            }
            return c.json({ error: err.message }, status);
        }

        if (isUnusableText(err)) {
            logger.warn('Text the database cannot store');
            return c.json({ error: 'That has a character we can’t use' }, 400);
        }

        if (isDatabaseTimeout(err)) {
            logger.error({ err }, 'The database took too long');
            return c.json({ error: 'That took too long. Try again.' }, 503);
        }

        logger.error({ err }, 'Unhandled error');
        return c.json({ error: 'Internal server error' }, 500);
    };
}
