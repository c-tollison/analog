import type { Config } from './config.js';
import type { Logger } from './logger.js';
import { createClient } from 'redis';

const TIMEOUT_MS = 500;
const MAX_RETRY_DELAY_MS = 5_000;
const CHECK_MS = 30_000;
const ALERT_AFTER_CHECKS = 2;

export type Redis = ReturnType<typeof createRedis>;

/** Call `startRedis` to connect. */
export function createRedis(config: Config, logger: Logger) {
    const client = createClient({
        url: config.redis.url,
        // Other apps share this server.
        keyPrefix: 'analog:',
        // Fail right away when disconnected, so requests don't wait for it.
        disableOfflineQueue: true,
        // Notices when Redis hangs, and disconnects.
        pingInterval: 2_000,
        socket: {
            socketTimeout: 5_000,
            connectTimeout: TIMEOUT_MS * 4,
            reconnectStrategy: (retries) =>
                Math.min(retries * 200, MAX_RETRY_DELAY_MS),
        },
    });
    client.on('error', (err) => logger.warn({ err }, 'Redis error'));
    return client;
}

/** Gives up on a slow answer. The client only times out unsent commands. */
export async function answerInTime<T>(answer: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
            () => reject(new Error('Redis took too long')),
            TIMEOUT_MS
        );
    });
    try {
        return await Promise.race([answer, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Connects in the background, so the API starts even when Redis is down. Then
 * checks it every 30 seconds, and alerts after two failed checks in a row.
 * Returns a function that disconnects.
 */
export function startRedis(
    redis: Redis,
    logger: Logger,
    alert: (message: string) => void
): () => void {
    redis.connect().catch((err: unknown) => {
        logger.error({ err }, 'Could not connect to Redis');
    });

    let failedChecks = 0;
    async function check() {
        try {
            // Writes, as a full Redis still answers a ping.
            await answerInTime(
                redis.set('check', 1, {
                    expiration: { type: 'EX', value: 60 },
                })
            );
        } catch {
            failedChecks += 1;
            if (failedChecks === ALERT_AFTER_CHECKS) {
                alert(
                    "Analog can't use Redis. The site still works, but request limits are off until it's back."
                );
            }
            return;
        }
        if (failedChecks >= ALERT_AFTER_CHECKS) {
            alert('Redis is back, and so are the request limits.');
        }
        failedChecks = 0;
    }
    const timer = setInterval(() => void check(), CHECK_MS);
    timer.unref();

    return () => {
        clearInterval(timer);
        redis.destroy();
    };
}
