import type { Database } from '@analog/db';

import { type Auth, CreateAuthInstance } from './auth.js';
import type { Config } from './config.js';
import { createDbClient } from './db.js';
import { createLimits, type Limits } from './limits.js';
import { createLogExport } from './log-export.js';
import { createLogger, type Logger } from './logger.js';
import { createPostHog, reportError, sendAlert } from './posthog.js';
import { createRedis, startRedis } from './redis.js';
import type { PostHog } from 'posthog-node';

const REPORT_TIMEOUT_MS = 3_000;

export interface Container {
    logger: Logger;
    config: Config;
    posthog: PostHog;
    db: Database;
    limits: Limits;
    auth: Auth;
    /** Closes the database and Redis, and sends any reports still waiting. */
    close: () => Promise<void>;
}

export async function createContainer(cfg: Config): Promise<Container> {
    const posthog = createPostHog(cfg);
    const logExport = cfg.posthog.enabled ? createLogExport(cfg) : undefined;
    const logger = createLogger({
        stage: cfg.stage,
        onError: (error, logMessage) => reportError(posthog, error, logMessage),
        logExport,
    });
    const db = createDbClient(cfg, logger);
    const alert = (message: string) => {
        // PostHog is off locally, so this is the only place it shows.
        logger.warn(`Alert: ${message}`);
        sendAlert(posthog, message);
    };
    const redis = createRedis(cfg, logger);
    const stopRedis = startRedis(redis, logger, alert);
    const limits = createLimits(redis, logger, alert);
    const auth = CreateAuthInstance(cfg, logger, db, limits, alert);

    return {
        logger,
        config: cfg,
        posthog,
        db,
        limits,
        auth,
        close: async () => {
            stopRedis();
            await db.$client.end();
            await Promise.all([
                posthog.shutdown(REPORT_TIMEOUT_MS),
                logExport?.shutdown(),
            ]);
        },
    };
}

let _container: Container | undefined;

export function setContainer(container: Container): void {
    _container = container;
}

function assertInit<T>(value: T | undefined, name: string): T {
    if (!value) {
        throw new Error(
            `Container not initialized: '${name}'. Call init() first.`
        );
    }
    return value;
}

export const logger = (): Logger => assertInit(_container, 'logger').logger;
export const config = (): Config => assertInit(_container, 'config').config;
export const posthog = (): PostHog => assertInit(_container, 'posthog').posthog;
export const db = (): Database => assertInit(_container, 'db').db;
export const limits = (): Limits => assertInit(_container, 'limits').limits;
export const auth = (): Auth => assertInit(_container, 'auth').auth;
export const close = (): Promise<void> =>
    assertInit(_container, 'close').close();

export async function init(cfg: Config): Promise<void> {
    setContainer(await createContainer(cfg));
}
