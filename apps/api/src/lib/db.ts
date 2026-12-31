import { createDb, type Database } from '@analog/db';

import type { Config } from './config.js';
import type { Logger } from './logger.js';

// If the database stops answering, the pool closes the connection after this
// long, so health checks can't use up every connection.
const HEALTH_QUERY = { text: 'select 1', query_timeout: 3_000 };

export function createDbClient(config: Config, logger: Logger): Database {
    const { url, maxConnections, ssl } = config.db;

    const parsed = new URL(url);
    logger.info(
        {
            db: {
                host: parsed.hostname,
                port: parsed.port,
                database: parsed.pathname.slice(1),
                user: parsed.username,
                maxConnections,
                ssl,
            },
        },
        'Creating database client'
    );

    const db = createDb({
        connectionString: url,
        max: maxConnections,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        ssl: ssl ? { rejectUnauthorized: true } : false,
    });

    // Without this, a dropped idle connection crashes the API. The pool
    // replaces it on the next query.
    db.$client.on('error', (error) => {
        logger.error({ err: error }, 'Database connection lost');
    });

    return db;
}

/** Throws if the database can't answer. */
export async function checkDatabase(db: Database): Promise<void> {
    await db.$client.query(HEALTH_QUERY);
}

const UNUSABLE_TEXT_CODES: unknown[] = ['22021', '22P05'];

/** True when Postgres refused text it can't store, like a null byte. */
export function isUnusableText(error: unknown): boolean {
    return (
        error instanceof Error &&
        (('code' in error && UNUSABLE_TEXT_CODES.includes(error.code)) ||
            isUnusableText(error.cause))
    );
}
